"""SQLite persistence for Chat Clash: users, points ledger, bets, rounds.

Stdlib only. All money movement goes through adjust_points() inside a
transaction and is mirrored into the ledger so every balance is auditable.
"""
import sqlite3
import threading
import time
import os

DB_PATH = os.environ.get("CHATCLASH_DB", "chatclash.db")
_lock = threading.RLock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    twitch_id     TEXT UNIQUE,
    username      TEXT UNIQUE NOT NULL,
    display_name  TEXT,
    avatar_url    TEXT,
    points        INTEGER NOT NULL DEFAULT 1000,
    wins          INTEGER NOT NULL DEFAULT 0,
    losses        INTEGER NOT NULL DEFAULT 0,
    total_wagered INTEGER NOT NULL DEFAULT 0,
    total_won     INTEGER NOT NULL DEFAULT 0,
    is_demo       INTEGER NOT NULL DEFAULT 0,
    last_daily_at REAL NOT NULL DEFAULT 0,
    created_at    REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS rounds (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    status       TEXT NOT NULL,               -- betting | battling | settled | canceled
    red_name     TEXT, blue_name TEXT,
    red_pool     INTEGER NOT NULL DEFAULT 0,
    blue_pool    INTEGER NOT NULL DEFAULT 0,
    winner_side  TEXT,
    rake         INTEGER NOT NULL DEFAULT 0,
    seed         INTEGER,
    created_at   REAL NOT NULL,
    settled_at   REAL
);
CREATE TABLE IF NOT EXISTS bets (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id   INTEGER NOT NULL REFERENCES rounds(id),
    user_id    INTEGER NOT NULL REFERENCES users(id),
    side       TEXT NOT NULL,                 -- red | blue
    amount     INTEGER NOT NULL,
    payout     INTEGER,
    created_at REAL NOT NULL,
    UNIQUE(round_id, user_id)
);
CREATE TABLE IF NOT EXISTS ledger (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL REFERENCES users(id),
    delta         INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    reason        TEXT NOT NULL,
    ref_id        INTEGER,
    created_at    REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS clicker_profiles (
    user_id         INTEGER PRIMARY KEY REFERENCES users(id),
    hearts          REAL NOT NULL DEFAULT 0,
    total_hearts    REAL NOT NULL DEFAULT 0,
    clicks          INTEGER NOT NULL DEFAULT 0,
    power_level     INTEGER NOT NULL DEFAULT 0,
    combo           INTEGER NOT NULL DEFAULT 0,
    combo_until     REAL NOT NULL DEFAULT 0,
    current_heroine TEXT NOT NULL DEFAULT 'sakura',
    last_tick       REAL NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS clicker_upgrades (
    user_id    INTEGER NOT NULL REFERENCES users(id),
    upgrade_id TEXT NOT NULL,
    count      INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(user_id, upgrade_id)
);
CREATE TABLE IF NOT EXISTS clicker_unlocks (
    user_id   INTEGER NOT NULL REFERENCES users(id),
    heroine_id TEXT NOT NULL,
    affection INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY(user_id, heroine_id)
);
CREATE INDEX IF NOT EXISTS idx_bets_round ON bets(round_id);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger(user_id);
"""


def connect():
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL")
    con.execute("PRAGMA foreign_keys=ON")
    return con


def init_db():
    with _lock, connect() as con:
        con.executescript(SCHEMA)
        con.commit()


def row_to_user(r):
    if r is None:
        return None
    return {
        "id": r["id"], "twitch_id": r["twitch_id"], "username": r["username"],
        "display_name": r["display_name"] or r["username"],
        "avatar_url": r["avatar_url"], "points": r["points"],
        "wins": r["wins"], "losses": r["losses"],
        "total_wagered": r["total_wagered"], "total_won": r["total_won"],
        "is_demo": bool(r["is_demo"]),
    }


def upsert_user(username, display_name=None, twitch_id=None, avatar_url=None,
                is_demo=0, starting_points=1000):
    """Create or fetch a user. New users receive the starting balance."""
    username = username.lower().strip()
    with _lock, connect() as con:
        r = con.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
        if r:
            if twitch_id and not r["twitch_id"]:
                con.execute(
                    "UPDATE users SET twitch_id=?, display_name=COALESCE(?,display_name),"
                    " avatar_url=COALESCE(?,avatar_url) WHERE id=?",
                    (twitch_id, display_name, avatar_url, r["id"]))
                con.commit()
                r = con.execute("SELECT * FROM users WHERE id=?", (r["id"],)).fetchone()
            return row_to_user(r)
        cur = con.execute(
            "INSERT INTO users(twitch_id,username,display_name,avatar_url,points,is_demo,created_at)"
            " VALUES(?,?,?,?,?,?,?)",
            (twitch_id, username, display_name or username, avatar_url,
             starting_points, is_demo, time.time()))
        uid = cur.lastrowid
        con.execute(
            "INSERT INTO ledger(user_id,delta,balance_after,reason,created_at) VALUES(?,?,?,?,?)",
            (uid, starting_points, starting_points, "welcome_bonus", time.time()))
        con.commit()
        return row_to_user(con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone())


def get_user_by_id(uid):
    with _lock, connect() as con:
        return row_to_user(con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone())


def get_user_by_name(username):
    with _lock, connect() as con:
        return row_to_user(con.execute(
            "SELECT * FROM users WHERE username=?", (username.lower(),)).fetchone())


def adjust_points(user_id, delta, reason, ref_id=None):
    """Atomically move points. Returns new balance; raises ValueError if insufficient."""
    with _lock, connect() as con:
        r = con.execute("SELECT points, username FROM users WHERE id=?", (user_id,)).fetchone()
        if r is None:
            raise ValueError("user not found")
        new_balance = r["points"] + delta
        if new_balance < 0:
            raise ValueError("insufficient points")
        con.execute("UPDATE users SET points=? WHERE id=?", (new_balance, user_id))
        con.execute(
            "INSERT INTO ledger(user_id,delta,balance_after,reason,ref_id,created_at)"
            " VALUES(?,?,?,?,?,?)",
            (user_id, delta, new_balance, reason, ref_id, time.time()))
        con.commit()
        return new_balance


def create_round(red_name, blue_name):
    with _lock, connect() as con:
        cur = con.execute(
            "INSERT INTO rounds(status,red_name,blue_name,created_at) VALUES('betting',?,?,?)",
            (red_name, blue_name, time.time()))
        con.commit()
        return cur.lastrowid


def set_round_status(round_id, status, winner_side=None, rake=0, seed=None):
    with _lock, connect() as con:
        con.execute(
            "UPDATE rounds SET status=?, winner_side=COALESCE(?,winner_side),"
            " rake=?, seed=COALESCE(?,seed), settled_at=CASE WHEN ? IN ('settled','canceled')"
            " THEN ? ELSE settled_at END WHERE id=?",
            (status, winner_side, rake, seed, status,
             time.time() if status in ("settled", "canceled") else 0, round_id))
        con.commit()


def get_round(round_id):
    with _lock, connect() as con:
        r = con.execute("SELECT * FROM rounds WHERE id=?", (round_id,)).fetchone()
        return dict(r) if r else None


def place_bet(round_id, user_id, side, amount):
    """Place or replace a user's bet. Stake is escrowed immediately.

    Replacing a bet refunds the old stake first, so a user can switch sides
    or resize while betting is open. Returns (bet_row, balance).
    """
    if side not in ("red", "blue"):
        raise ValueError("side must be red or blue")
    if amount <= 0:
        raise ValueError("amount must be positive")
    with _lock, connect() as con:
        rnd = con.execute("SELECT status FROM rounds WHERE id=?", (round_id,)).fetchone()
        if rnd is None or rnd["status"] != "betting":
            raise ValueError("betting is closed")
        u = con.execute("SELECT points FROM users WHERE id=?", (user_id,)).fetchone()
        if u is None:
            raise ValueError("user not found")
        old = con.execute(
            "SELECT * FROM bets WHERE round_id=? AND user_id=?", (round_id, user_id)).fetchone()
        refund = old["amount"] if old else 0
        available = u["points"] + refund
        if amount > available:
            raise ValueError("insufficient points")
        balance = available - amount
        con.execute("UPDATE users SET points=?, total_wagered=total_wagered+? WHERE id=?",
                    (balance, amount - refund if amount > refund else 0, user_id))
        con.execute(
            "INSERT INTO ledger(user_id,delta,balance_after,reason,ref_id,created_at) VALUES(?,?,?,?,?,?)",
            (user_id, refund - amount, balance, "bet", round_id, time.time()))
        if old:
            con.execute("UPDATE bets SET side=?, amount=?, created_at=? WHERE id=?",
                        (side, amount, time.time(), old["id"]))
            bet_id = old["id"]
        else:
            cur = con.execute(
                "INSERT INTO bets(round_id,user_id,side,amount,created_at) VALUES(?,?,?,?,?)",
                (round_id, user_id, side, amount, time.time()))
            bet_id = cur.lastrowid
        con.execute(
            "UPDATE rounds SET red_pool=(SELECT COALESCE(SUM(amount),0) FROM bets WHERE round_id=? AND side='red'),"
            " blue_pool=(SELECT COALESCE(SUM(amount),0) FROM bets WHERE round_id=? AND side='blue') WHERE id=?",
            (round_id, round_id, round_id))
        con.commit()
        bet = dict(con.execute("SELECT * FROM bets WHERE id=?", (bet_id,)).fetchone())
        return bet, balance


def get_bets(round_id):
    with _lock, connect() as con:
        rows = con.execute(
            "SELECT b.*, u.username, u.display_name FROM bets b JOIN users u ON u.id=b.user_id"
            " WHERE b.round_id=? ORDER BY b.amount DESC", (round_id,)).fetchall()
        return [dict(r) for r in rows]


def my_bet(round_id, user_id):
    with _lock, connect() as con:
        r = con.execute("SELECT * FROM bets WHERE round_id=? AND user_id=?",
                        (round_id, user_id)).fetchone()
        return dict(r) if r else None


def settle_bets(round_id, winner_side, rake_pct):
    """Pay winners parimutuel-style, refund if winner side is empty.

    Returns dict with payouts {user_id: amount}, pools, and rake taken.
    """
    with _lock, connect() as con:
        rnd = con.execute("SELECT * FROM rounds WHERE id=?", (round_id,)).fetchone()
        bets = [dict(r) for r in con.execute(
            "SELECT * FROM bets WHERE round_id=?", (round_id,)).fetchall()]
        red_pool = sum(b["amount"] for b in bets if b["side"] == "red")
        blue_pool = sum(b["amount"] for b in bets if b["side"] == "blue")
        total = red_pool + blue_pool
        winner_pool = red_pool if winner_side == "red" else blue_pool
        payouts = {}
        rake = 0
        if bets and winner_pool > 0 and winner_side:
            rake = int(total * rake_pct)
            distributable = total - rake
            for b in bets:
                if b["side"] == winner_side:
                    payouts[b["user_id"]] = int(b["amount"] * distributable / winner_pool)
        elif bets:  # nobody backed the winner (or canceled): refund everyone
            for b in bets:
                payouts[b["user_id"]] = b["amount"]
        refund_all = (not winner_side) or winner_pool == 0
        for b in bets:
            if refund_all:
                pay = b["amount"]
            else:
                pay = payouts.get(b["user_id"], 0) if b["side"] == winner_side else 0
            con.execute("UPDATE bets SET payout=? WHERE id=?", (pay, b["id"]))
            if pay:
                cur = con.execute("SELECT points FROM users WHERE id=?", (b["user_id"],)).fetchone()
                new_bal = cur["points"] + pay
                con.execute("UPDATE users SET points=? WHERE id=?", (new_bal, b["user_id"]))
                con.execute(
                    "INSERT INTO ledger(user_id,delta,balance_after,reason,ref_id,created_at)"
                    " VALUES(?,?,?,?,?,?)",
                    (b["user_id"], pay, new_bal,
                     "payout" if winner_side else "refund", round_id, time.time()))
            outcome = None if refund_all else (
                "win" if b["side"] == winner_side else "loss")
            if outcome == "win":
                con.execute("UPDATE users SET wins=wins+1, total_won=total_won+? WHERE id=?",
                            (pay - b["amount"], b["user_id"]))
            elif outcome == "loss":
                con.execute("UPDATE users SET losses=losses+1 WHERE id=?", (b["user_id"],))
        con.execute(
            "UPDATE rounds SET status='settled', winner_side=?, rake=?, red_pool=?, blue_pool=?"
            " WHERE id=?",
            (winner_side, rake, red_pool, blue_pool, round_id))
        con.commit()
        return {"payouts": payouts, "red_pool": red_pool, "blue_pool": blue_pool,
                "total_pool": total, "rake": rake, "winner_pool": winner_pool}


def cancel_round_refund(round_id):
    with _lock, connect() as con:
        bets = [dict(r) for r in con.execute(
            "SELECT * FROM bets WHERE round_id=?", (round_id,)).fetchall()]
        for b in bets:
            con.execute("UPDATE bets SET payout=amount WHERE id=?", (b["id"],))
            cur = con.execute("SELECT points FROM users WHERE id=?", (b["user_id"],)).fetchone()
            new_bal = cur["points"] + b["amount"]
            con.execute("UPDATE users SET points=? WHERE id=?", (new_bal, b["user_id"]))
            con.execute(
                "INSERT INTO ledger(user_id,delta,balance_after,reason,ref_id,created_at)"
                " VALUES(?,?,?,?,?,?)",
                (b["user_id"], b["amount"], new_bal, "refund", round_id, time.time()))
        con.execute("UPDATE rounds SET status='canceled' WHERE id=?", (round_id,))
        con.commit()


def leaderboard(limit=10):
    with _lock, connect() as con:
        rows = con.execute(
            "SELECT username, display_name, points, wins, losses, total_won FROM users"
            " ORDER BY points DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows]


def claim_daily(user_id, cooldown=20 * 3600, amount=500):
    """Daily bonus with server-side cooldown. Returns (ok, balance_or_seconds_left)."""
    with _lock, connect() as con:
        r = con.execute("SELECT points, last_daily_at FROM users WHERE id=?", (user_id,)).fetchone()
        if r is None:
            raise ValueError("user not found")
        now = time.time()
        remaining = cooldown - (now - r["last_daily_at"])
        if remaining > 0 and r["last_daily_at"] > 0:
            return False, int(remaining)
        new_bal = r["points"] + amount
        con.execute("UPDATE users SET points=?, last_daily_at=? WHERE id=?",
                    (new_bal, now, user_id))
        con.execute(
            "INSERT INTO ledger(user_id,delta,balance_after,reason,created_at) VALUES(?,?,?,?,?)",
            (user_id, amount, new_bal, "daily_bonus", now))
        con.commit()
        return True, new_bal


def recent_rounds(limit=8):
    with _lock, connect() as con:
        rows = con.execute(
            "SELECT * FROM rounds WHERE status IN ('settled','canceled')"
            " ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [dict(r) for r in rows]
