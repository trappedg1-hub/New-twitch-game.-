"""Chat Clash game engine: champions, battle simulation, betting rounds.

Pure functions (battle generation, odds math) are fully deterministic given a
seed, which makes them unit-testable. The Engine class owns the live state
machine and broadcasts events to SSE subscribers:

    idle -> betting -> battling -> settled -> (idle | betting again)
"""
import random
import threading
import time

import db

RAKE_PCT = 0.05          # 5% house rake on settled pools
BETTING_SECONDS = 30
PASSIVE_POINTS = 10      # per heartbeat while watching
PASSIVE_EVERY = 55       # seconds between passive grants (server-enforced)


# ---------------------------------------------------------------- champions
# atk/def/spd are tuned so fights last ~18-30 decisive turns.
CHAMPIONS = {
    "red": [
        {"key": "vermillion", "name": "VERMILLION", "title": "Dragon of Embers",
         "emoji": "🐉", "element": "fire", "hp": 120, "atk": 16, "def": 6, "spd": 12,
         "crit": 0.18, "skill": "Inferno Breath", "skill_icon": "🔥"},
        {"key": "oni", "name": "AKUMA THE ONI", "title": "Raging Demon",
         "emoji": "👺", "element": "fire", "hp": 135, "atk": 18, "def": 5, "spd": 10,
         "crit": 0.12, "skill": "Hellfire Slam", "skill_icon": "💥"},
        {"key": "fenrir", "name": "FENRIR", "title": "Chain-Breaker Wolf",
         "emoji": "🐺", "element": "storm", "hp": 110, "atk": 15, "def": 5, "spd": 17,
         "crit": 0.25, "skill": "Thunder Fang", "skill_icon": "⚡"},
        {"key": "rampage", "name": "RAMPAGE", "title": "Unstoppable Rex",
         "emoji": "🦖", "element": "earth", "hp": 150, "atk": 17, "def": 8, "spd": 8,
         "crit": 0.10, "skill": "Seismic Stomp", "skill_icon": "🌋"},
    ],
    "blue": [
        {"key": "leviathan", "name": "LEVIATHAN", "title": "Abyss Serpent",
         "emoji": "🐋", "element": "frost", "hp": 125, "atk": 16, "def": 7, "spd": 11,
         "crit": 0.15, "skill": "Glacial Lance", "skill_icon": "❄️"},
        {"key": "aegis", "name": "AEGIS", "title": "Knight of the Wall",
         "emoji": "🛡️", "element": "earth", "hp": 145, "atk": 14, "def": 11, "spd": 9,
         "crit": 0.10, "skill": "Radiant Aegis", "skill_icon": "✨"},
        {"key": "kraken", "name": "THE KRAKEN", "title": "Terror of the Deep",
         "emoji": "🐙", "element": "frost", "hp": 115, "atk": 18, "def": 5, "spd": 13,
         "crit": 0.20, "skill": "Void Tentacles", "skill_icon": "🌀"},
        {"key": "voidmage", "name": "VOIDMAGE", "title": "Herald of Nothing",
         "emoji": "🔮", "element": "storm", "hp": 165, "atk": 21, "def": 4, "spd": 14,
         "crit": 0.22, "skill": "Nova Burst", "skill_icon": "💜"},
    ],
}

KIND_LINES = ["Champion", "Crowd Favorite", "Undefeated", "Chaos Incarnate"]


def pick_matchup(rng=None):
    rng = rng or random
    return rng.choice(CHAMPIONS["red"]), rng.choice(CHAMPIONS["blue"])


# ---------------------------------------------------------------- battle sim
def simulate_battle(red, blue, seed):
    """Precompute a full battle log. Returns (events, winner_side).

    Events: {n, side, target, kind: hit|crit|skill|heal|block|miss,
             dmg, hp:{red,blue}, max:{red,blue}, hype:{red,blue}, text}
    Hype builds as a fighter deals/takes damage; at 100 the next action is
    that fighter's signature skill. ~5% of attacks are dodged entirely.
    """
    rng = random.Random(seed)
    fighters = {
        "red": dict(red, hp=red["hp"], max_hp=red["hp"], hype=0, shield=0),
        "blue": dict(blue, hp=blue["hp"], max_hp=blue["hp"], hype=0, shield=0),
    }
    events = []
    # Initiative: faster fighter strikes first, then strict alternation with
    # occasional double-strikes for speedsters.
    turn = "red" if rng.random() < red["spd"] / (red["spd"] + blue["spd"]) else "blue"
    other = {"red": "blue", "blue": "red"}
    guard = 0
    while fighters["red"]["hp"] > 0 and fighters["blue"]["hp"] > 0 and guard < 300:
        guard += 1
        atk_f = fighters[turn]
        def_f = fighters[other[turn]]
        atk_f["hype"] = min(100, atk_f["hype"] + rng.randint(14, 26))
        def_f["hype"] = min(100, def_f["hype"] + rng.randint(6, 12))

        if atk_f["hype"] >= 100:
            atk_f["hype"] = 0
            kind = "skill"
            dmg = int((atk_f["atk"] * 2.1) * rng.uniform(0.9, 1.2) - def_f["def"] * 0.4)
            text = f"{atk_f['skill_icon']} {atk_f['name']} unleashes {atk_f['skill']}!"
        elif rng.random() < 0.05:
            kind, dmg = "miss", 0
            text = f"{def_f['name']} dodges the strike!"
        else:
            crit = rng.random() < atk_f["crit"]
            kind = "crit" if crit else "hit"
            dmg = int(atk_f["atk"] * rng.uniform(0.8, 1.25) - def_f["def"] * 0.5)
            text = (f"CRITICAL! {atk_f['name']} lands a crushing blow!"
                    if crit else f"{atk_f['name']} strikes {def_f['name']}.")
        # shields absorb damage (AEGIS skill also grants one, rolled below)
        if def_f["shield"] > 0 and dmg > 0:
            absorbed = min(def_f["shield"], dmg)
            def_f["shield"] -= absorbed
            dmg -= absorbed
            if absorbed:
                kind = "block" if kind == "hit" else kind
                text += f" Shield absorbs {absorbed}!"
        dmg = max(1, dmg) if kind in ("hit", "crit", "skill") else dmg
        def_f["hp"] = max(0, def_f["hp"] - dmg)
        # defender occasionally raises a guard shield for the next hit
        if kind == "skill" and def_f["key"] == "aegis":
            def_f["shield"] += 25

        events.append({
            "n": len(events) + 1, "side": turn, "target": other[turn], "kind": kind,
            "dmg": dmg, "skill": atk_f["skill"] if kind == "skill" else None,
            "text": text,
            "hp": {"red": fighters["red"]["hp"], "blue": fighters["blue"]["hp"]},
            "max": {"red": fighters["red"]["max_hp"], "blue": fighters["blue"]["max_hp"]},
            "hype": {"red": fighters["red"]["hype"], "blue": fighters["blue"]["hype"]},
        })
        # speed demon double-strike
        if rng.random() < max(0, (atk_f["spd"] - 10)) * 0.02 and def_f["hp"] > 0:
            turn = turn
        else:
            turn = other[turn]
    winner = "red" if fighters["blue"]["hp"] <= 0 else "blue"
    return events, winner


def payout_preview(stake, side, red_pool, blue_pool, rake=RAKE_PCT):
    """What a stake returns if `side` wins, given current pools (incl. stake)."""
    total = red_pool + blue_pool
    winner_pool = red_pool if side == "red" else blue_pool
    if total <= 0 or winner_pool <= 0:
        return stake
    return int(stake * (total * (1 - rake)) / winner_pool)


def implied_odds(side, red_pool, blue_pool):
    total = red_pool + blue_pool
    if total <= 0:
        return 1.0
    pool = red_pool if side == "red" else blue_pool
    return total / pool if pool > 0 else float(total)  # long shot: pays huge


# ------------------------------------------------------------------- engine
class Engine:
    """Live round state machine. All public methods are thread-safe."""

    def __init__(self, on_event=None, helix=None):
        self.on_event = on_event or (lambda evt: None)
        self.helix = helix          # optional twitch.HelixClient
        self.lock = threading.RLock()
        self.phase = "idle"         # idle|betting|battling|settled
        self.round_id = None
        self.red = None
        self.blue = None
        self.battle_events = []
        self.battle_idx = 0
        self.winner = None
        self.betting_ends = 0
        self.payouts = {}
        self.recent = []
        self.auto_next = True
        self.sim_enabled = True
        self._battle_timer = None
        self._phase_timer = None
        self._last_passive = {}     # user_id -> ts

    # -- broadcasting -------------------------------------------------------
    def emit(self, evt):
        try:
            self.on_event(evt)
        except Exception:
            pass

    def snapshot(self, viewer_id=None):
        with self.lock:
            red_pool = blue_pool = 0
            my_bet = None
            bets = []
            if self.round_id:
                bets = db.get_bets(self.round_id)
                red_pool = sum(b["amount"] for b in bets if b["side"] == "red")
                blue_pool = sum(b["amount"] for b in bets if b["side"] == "blue")
                if viewer_id:
                    my_bet = db.my_bet(self.round_id, viewer_id)
            current_hp = None
            if self.battle_events and self.battle_idx > 0:
                last = self.battle_events[min(self.battle_idx, len(self.battle_events)) - 1]
                current_hp = {"red": last["hp"]["red"], "blue": last["hp"]["blue"],
                              "max_red": last["max"]["red"], "max_blue": last["max"]["blue"],
                              "hype_red": last["hype"]["red"], "hype_blue": last["hype"]["blue"]}
            return {
                "phase": self.phase,
                "current_hp": current_hp,
                "round_id": self.round_id,
                "red": self.red, "blue": self.blue,
                "red_pool": red_pool, "blue_pool": blue_pool,
                "total_pool": red_pool + blue_pool,
                "betting_ends_at": self.betting_ends or None,
                "betting_ms_left": max(0, int((self.betting_ends - time.time()) * 1000)) if self.betting_ends else 0,
                "odds": {"red": round(implied_odds("red", red_pool, blue_pool), 2),
                         "blue": round(implied_odds("blue", red_pool, blue_pool), 2)},
                "my_bet": my_bet,
                "bets": bets[:12],
                "bet_count": len(bets),
                "winner": self.winner,
                "payouts": self.payouts,
                "battle_idx": self.battle_idx,
                "battle_total": len(self.battle_events),
                "auto_next": self.auto_next,
                "sim_enabled": self.sim_enabled,
                "recent": db.recent_rounds(6),
                "leaderboard": db.leaderboard(10),
            }

    # -- phase transitions --------------------------------------------------
    def open_round(self, red=None, blue=None, seconds=BETTING_SECONDS):
        with self.lock:
            if self.phase in ("betting", "battling"):
                return {"error": f"round already {self.phase}"}
            if self._phase_timer:
                self._phase_timer.cancel()
            rng = random.Random()
            self.red, self.blue = (red, blue) if (red and blue) else pick_matchup(rng)
            self.round_id = db.create_round(
                f"{self.red['emoji']} {self.red['name']}", f"{self.blue['emoji']} {self.blue['name']}")
            self.phase = "betting"
            self.winner = None
            self.payouts = {}
            self.battle_events = []
            self.battle_idx = 0
            self.betting_ends = time.time() + seconds
            self._phase_timer = threading.Timer(seconds, self._betting_expired)
            self._phase_timer.daemon = True
            self._phase_timer.start()
            if self.helix:
                self.helix.create_prediction(self.round_id, self.red, self.blue)
        self.emit({"type": "announce", "text":
                   f"⚔️ NEW PREDICTION: {self.red['emoji']} {self.red['name']} vs "
                   f"{self.blue['emoji']} {self.blue['name']} — !bet red/blue <amount>"})
        self.emit({"type": "snapshot"})
        return {"ok": True, "round_id": self.round_id}

    def _betting_expired(self):
        with self.lock:
            if self.phase != "betting":
                return
        self.start_battle()

    def start_battle(self):
        with self.lock:
            if self.phase != "betting":
                return {"error": "no open betting round"}
            if self._phase_timer:
                self._phase_timer.cancel()
            self.phase = "battling"
            self.betting_ends = 0
            seed = random.SystemRandom().randint(1, 2 ** 31 - 1)
            db.set_round_status(self.round_id, "battling", seed=seed)
            self.battle_events, self.winner = simulate_battle(self.red, self.blue, seed)
            self.battle_idx = 0
            if self.helix:
                self.helix.lock_prediction(self.round_id)
        self.emit({"type": "announce", "text": "🔒 BETS LOCKED — FIGHT!"})
        self.emit({"type": "snapshot"})
        self._schedule_next_tick()
        return {"ok": True, "winner": self.winner, "events": len(self.battle_events)}

    def _schedule_next_tick(self):
        with self.lock:
            if self.phase != "battling":
                return
            evt = self.battle_events[self.battle_idx] if self.battle_idx < len(self.battle_events) else None
            delay = 1.5 if (evt and evt["kind"] == "skill") else 0.9
            self._battle_timer = threading.Timer(delay, self._battle_tick)
            self._battle_timer.daemon = True
            self._battle_timer.start()

    def _battle_tick(self):
        finished = False
        evt = None
        with self.lock:
            if self.phase != "battling":
                return
            if self.battle_idx < len(self.battle_events):
                evt = dict(self.battle_events[self.battle_idx])
                self.battle_idx += 1
                finished = self.battle_idx >= len(self.battle_events)
            else:
                finished = True
        if evt:
            self.emit({"type": "battle", "event": evt})
        if finished:
            self._finish_battle()
        else:
            self._schedule_next_tick()

    def _finish_battle(self):
        with self.lock:
            if self.phase != "battling":
                return
            self.phase = "settled"
            result = db.settle_bets(self.round_id, self.winner, RAKE_PCT)
            self.payouts = {str(k): v for k, v in result["payouts"].items()}
            if self.helix:
                self.helix.resolve_prediction(self.round_id, self.winner)
        wname = self.red["name"] if self.winner == "red" else self.blue["name"]
        self.emit({"type": "announce", "text":
                   f"🏆 {wname} WINS! Pool {result['total_pool']:,} pts paid out "
                   f"(rake {result['rake']:,}). GG!"})
        self.emit({"type": "snapshot"})
        if self.auto_next:
            self._phase_timer = threading.Timer(7, self.open_round)
            self._phase_timer.daemon = True
            self._phase_timer.start()
        else:
            with self.lock:
                self.phase = "idle"

    def cancel_round(self):
        with self.lock:
            if self.phase not in ("betting", "battling"):
                return {"error": "nothing to cancel"}
            if self._phase_timer:
                self._phase_timer.cancel()
            if self._battle_timer:
                self._battle_timer.cancel()
            db.cancel_round_refund(self.round_id)
            if self.helix:
                self.helix.cancel_prediction(self.round_id)
            self.phase = "idle"
            self.round_id = None
        self.emit({"type": "announce", "text": "🚫 Round canceled — all bets refunded."})
        self.emit({"type": "snapshot"})
        return {"ok": True}

    # -- economy actions ------------------------------------------------------
    def place_bet(self, user_id, side, amount):
        with self.lock:
            if self.phase != "betting":
                return {"error": "betting is closed"}
            try:
                bet, balance = db.place_bet(self.round_id, user_id, side, amount)
            except ValueError as e:
                return {"error": str(e)}
        preview = payout_preview(amount, side,
                                 sum(b["amount"] for b in db.get_bets(self.round_id) if b["side"] == "red"),
                                 sum(b["amount"] for b in db.get_bets(self.round_id) if b["side"] == "blue"))
        self.emit({"type": "snapshot"})
        return {"ok": True, "bet": bet, "balance": balance, "preview_payout": preview}

    def grant_passive(self, user_id):
        """+points for watching. Server-enforced cooldown."""
        with self.lock:
            now = time.time()
            last = self._last_passive.get(user_id, 0)
            if now - last < PASSIVE_EVERY:
                return None
            self._last_passive[user_id] = now
            try:
                return db.adjust_points(user_id, PASSIVE_POINTS, "watching_bonus")
            except ValueError:
                return None

    def claim_daily(self, user_id):
        ok, value = db.claim_daily(user_id)
        if ok:
            self.emit({"type": "snapshot"})
        return ok, value
