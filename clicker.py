"""Sakura Harem Clicker — spicy anime clicker for Twitch streams.

Stream-safe by design: heroines are adults (23+), progression is affection /
outfits / café & fan-club businesses — flirty and cheeky, but no explicit
content, so it won't get a channel banned under Twitch's sexual-content rules.

Mechanics: click heroine -> hearts + affection. Rapid clicking builds a COMBO
multiplier. Spend hearts on click power and auto-income helpers. Unlock new
heroines; each has 6 affection stages (Stranger -> Soulmate) with new outfits.
"""
import time

import db

# ------------------------------------------------------------------- catalog
# All heroines are adults (23+). "avatar" is an adult-woman emoji persona.
HEROINES = [
    {"id": "sakura", "name": "Sakura", "age": 23, "role": "Café Sweetheart",
     "emoji": "👩‍🍳", "color": "#ffb3d1", "unlock_cost": 0,
     "bio": "Sunshine in human form. Runs the café, remembers your order AND your birthday.",
     "outfits": ["Casual Tee", "Café Uniform", "Summer Dress", "Beach Day", "Evening Gown", "Sweetheart Apron"]},
    {"id": "yuki", "name": "Yuki", "age": 24, "role": "Cool Librarian",
     "emoji": "👩‍🏫", "color": "#a8d8ff", "unlock_cost": 2500,
     "bio": "Quiet, sharp, secretly soft. The book she keeps 'recommending' is always a love story.",
     "outfits": ["Cardigan", "Librarian Chic", "Winter Coat", "Reading Glasses Look", "Formal Night", "Cozy Sweater Date"]},
    {"id": "luna", "name": "Luna", "age": 24, "role": "Idol Singer",
     "emoji": "👩‍🎤", "color": "#d3b3ff", "unlock_cost": 15000,
     "bio": "Chart-topping idol who dedicates her encore song to one fan in chat. It's you.",
     "outfits": ["Street Style", "Stage Costume", "Backstage Hoodie", "Music Video Look", "Award Night", "Fan-Meet Dress"]},
    {"id": "mia", "name": "Mia", "age": 25, "role": "Chaos Streamer",
     "emoji": "👩‍🎮", "color": "#9fe8c0", "unlock_cost": 60000,
     "bio": "Profanity, ranked griefing and flirty trash-talk. Duo-queue with her and never play anything else.",
     "outfits": ["Hoodie & Headset", "Cat Hoodie", "Cosplay Mini", "Jersey", "After-Party Fit", "Champion Jacket"]},
    {"id": "aiko", "name": "Aiko", "age": 26, "role": "Artist Muse",
     "emoji": "👩‍🎨", "color": "#ffd3a8", "unlock_cost": 250000,
     "bio": "Paint-splattered romantic who says you inspire her best work. Her gallery has one portrait of you.",
     "outfits": ["Paint Splatter Tee", "Studio Apron", "Beret Look", "Gallery Night", "Vintage Dress", "Muse in Bloom"]},
    {"id": "venus", "name": "Venus", "age": 28, "role": "Club Owner",
     "emoji": "💃", "color": "#ffe9a8", "unlock_cost": 1000000,
     "bio": "Owns the city's hottest lounge and a smile that could end arguments. Boss of the whole operation.",
     "outfits": ["Boss Blazer", "Cocktail Dress", "Red Carpet", "Lounge Queen", "Golden Gown", "Empress"]},
]
HEROINES_BY_ID = {h["id"]: h for h in HEROINES}

STAGES = ["Stranger", "Acquaintance", "Friend", "Crush", "Sweetheart", "Soulmate"]
AFFECTION_PER_STAGE = 200  # clicks on that heroine per stage

# Flirty-but-stream-safe lines, indexed by stage (0..5). Rotated on click.
LINES = [
    ["Oh! A new face~ Welcome in!", "Hi there! Sit anywhere you like~", "Mmm, you look nice today."],
    ["You again~ I won't tell the others I noticed.", "You remembered my coffee order? I'm touched.", "This is my favorite part of the day now."],
    ["I saved you the window seat. Don't tell anyone.", "Your messages make me smile like an idiot.", "Walk me home after my shift? ...kidding. Maybe."],
    ["Okay wow, my heart does NOT do cardio like this around other people~", "I'm thinking about you a normal amount. A totally normal amount.", "You have no idea what you do to me. ...well, maybe you do."],
    ["Everyone knows we're a Thing. I made sure of it~", "You're my favorite notification. Don't fight it.", "Come here often? I do now. Because of you."],
    ["Soulmates, remember? No take-backs.", "Every version of the future has you in it.", "Mine. Obviously. Forever~"],
]

UPGRADES = [
    {"id": "power", "name": "Faster Fingers", "emoji": "👆", "desc": "+1 heart per click",
     "base_cost": 50, "growth": 1.75, "auto": 0, "kind": "power"},
    {"id": "mascot", "name": "Chibi Mascots", "emoji": "🧸", "desc": "+1 ❤️/sec",
     "base_cost": 100, "growth": 1.55, "auto": 1, "kind": "auto"},
    {"id": "maid", "name": "Maid Café Staff", "emoji": "👩‍🍳", "desc": "+5 ❤️/sec",
     "base_cost": 600, "growth": 1.55, "auto": 5, "kind": "auto"},
    {"id": "fanclub", "name": "Fan Club", "emoji": "💌", "desc": "+25 ❤️/sec",
     "base_cost": 3500, "growth": 1.55, "auto": 25, "kind": "auto"},
    {"id": "manager", "name": "Share-House Manager", "emoji": "🗂️", "desc": "+120 ❤️/sec",
     "base_cost": 18000, "growth": 1.55, "auto": 120, "kind": "auto"},
    {"id": "studio", "name": "Idol Studio Empire", "emoji": "🎤", "desc": "+600 ❤️/sec",
     "base_cost": 95000, "growth": 1.55, "auto": 600, "kind": "auto"},
]
UPGRADES_BY_ID = {u["id"]: u for u in UPGRADES}
MAX_ACCRUAL_SECONDS = 8 * 3600  # offline progress cap


def upgrade_cost(u):
    return int(u["base_cost"] * (u["growth"] ** u["count"]))


def stage_for(affection):
    return min(len(STAGES) - 1, affection // AFFECTION_PER_STAGE)


# ------------------------------------------------------------------ profiles
def _profile(con, user_id):
    r = con.execute("SELECT * FROM clicker_profiles WHERE user_id=?", (user_id,)).fetchone()
    if r is None:
        con.execute(
            "INSERT INTO clicker_profiles(user_id,current_heroine,last_tick) VALUES(?,?,?)",
            (user_id, "sakura", time.time()))
        con.execute("INSERT INTO clicker_unlocks(user_id,heroine_id,affection) VALUES(?,'sakura',0)",
                    (user_id,))
        con.commit()
        r = con.execute("SELECT * FROM clicker_profiles WHERE user_id=?", (user_id,)).fetchone()
    return r


def _counts(con, user_id):
    rows = con.execute("SELECT upgrade_id,count FROM clicker_upgrades WHERE user_id=?",
                       (user_id,)).fetchall()
    return {r["upgrade_id"]: r["count"] for r in rows}


def _auto_rate(counts):
    return sum(UPGRADES_BY_ID[k]["auto"] * v for k, v in counts.items()
               if k in UPGRADES_BY_ID and UPGRADES_BY_ID[k]["kind"] == "auto")


def _accrue(con, user_id, prof):
    """Grant lazy auto-income for elapsed time (capped). Mutates prof dict."""
    now = time.time()
    counts = _counts(con, user_id)
    rate = _auto_rate(counts)
    elapsed = min(max(0.0, now - prof["last_tick"]), MAX_ACCRUAL_SECONDS)
    gain = elapsed * rate
    if gain > 0:
        con.execute("UPDATE clicker_profiles SET hearts=hearts+?, total_hearts=total_hearts+?,"
                    " last_tick=? WHERE user_id=?", (gain, gain, now, user_id))
        prof = dict(prof)
        prof["hearts"] += gain
        prof["total_hearts"] += gain
        prof["last_tick"] = now
    return prof, counts, rate


def get_state(user_id):
    """Full clicker state payload for one user (creates profile on first use)."""
    with db._lock, db.connect() as con:
        prof = dict(_profile(con, user_id))
        prof, counts, rate = _accrue(con, user_id, prof)
        unlocks = {r["heroine_id"]: r["affection"] for r in con.execute(
            "SELECT heroine_id,affection FROM clicker_unlocks WHERE user_id=?",
            (user_id,)).fetchall()}
        con.commit()
    now = time.time()
    combo = prof["combo"] if now < prof["combo_until"] else 0
    multiplier = 1 + min(4, combo // 20)
    heroines = []
    for h in HEROINES:
        aff = unlocks.get(h["id"])
        stage = stage_for(aff) if aff is not None else 0
        heroines.append({**h, "unlocked": aff is not None, "affection": aff or 0,
                         "stage": stage, "stage_name": STAGES[stage],
                         "outfit": h["outfits"][stage]})
    upgrades = []
    for u in UPGRADES:
        uu = dict(u)
        uu["count"] = counts.get(u["id"], 0)
        uu.pop("growth", None)
        uu["cost"] = upgrade_cost({**u, "count": uu["count"]})
        upgrades.append(uu)
    with db._lock, db.connect() as con:
        rows = con.execute(
            "SELECT u.display_name, p.hearts, p.total_hearts, p.clicks FROM clicker_profiles p"
            " JOIN users u ON u.id=p.user_id ORDER BY p.total_hearts DESC LIMIT 10").fetchall()
        leaderboard = [dict(r) for r in rows]
    return {
        "hearts": int(prof["hearts"]), "total_hearts": int(prof["total_hearts"]),
        "clicks": prof["clicks"], "power_level": prof["power_level"],
        "per_click": (1 + prof["power_level"]) * multiplier,
        "auto_rate": rate, "combo": combo, "multiplier": multiplier,
        "current_heroine": prof["current_heroine"],
        "heroines": heroines, "upgrades": upgrades, "leaderboard": leaderboard,
        "stage_names": STAGES, "lines": LINES,
    }


def do_click(user_id):
    """One click: combo window 3s, multiplier x1-x5, +affection to current heroine."""
    now = time.time()
    with db._lock, db.connect() as con:
        prof = dict(_profile(con, user_id))
        prof, counts, rate = _accrue(con, user_id, prof)
        combo = prof["combo"] + 1 if now < prof["combo_until"] else 1
        mult = 1 + min(4, combo // 20)
        gained = (1 + prof["power_level"]) * mult
        con.execute(
            "UPDATE clicker_profiles SET hearts=hearts+?, total_hearts=total_hearts+?,"
            " clicks=clicks+1, combo=?, combo_until=?, last_tick=? WHERE user_id=?",
            (gained, gained, combo, now + 3, now, user_id))
        con.execute(
            "UPDATE clicker_unlocks SET affection=affection+1 WHERE user_id=? AND heroine_id=?",
            (user_id, prof["current_heroine"]))
        con.commit()
    return {"gained": gained, "combo": combo, "multiplier": mult}


def buy_upgrade(user_id, upgrade_id):
    u = UPGRADES_BY_ID.get(upgrade_id)
    if not u:
        return {"error": "unknown upgrade"}
    with db._lock, db.connect() as con:
        prof = dict(_profile(con, user_id))
        prof, counts, rate = _accrue(con, user_id, prof)
        owned = counts.get(upgrade_id, 0)
        cost = upgrade_cost({**u, "count": owned})
        if prof["hearts"] < cost:
            return {"error": f"need {cost:,} hearts (have {int(prof['hearts']):,})"}
        con.execute("UPDATE clicker_profiles SET hearts=hearts-?, last_tick=? WHERE user_id=?",
                    (cost, time.time(), user_id))
        if u["kind"] == "power":
            con.execute("UPDATE clicker_profiles SET power_level=power_level+1 WHERE user_id=?",
                        (user_id,))
        else:
            con.execute(
                "INSERT INTO clicker_upgrades(user_id,upgrade_id,count) VALUES(?,?,1)"
                " ON CONFLICT(user_id,upgrade_id) DO UPDATE SET count=count+1",
                (user_id, upgrade_id))
        con.commit()
    return {"ok": True, "cost": cost}


def unlock_heroine(user_id, heroine_id):
    h = HEROINES_BY_ID.get(heroine_id)
    if not h:
        return {"error": "unknown heroine"}
    with db._lock, db.connect() as con:
        prof = dict(_profile(con, user_id))
        prof, counts, rate = _accrue(con, user_id, prof)
        owned = con.execute("SELECT 1 FROM clicker_unlocks WHERE user_id=? AND heroine_id=?",
                            (user_id, heroine_id)).fetchone()
        if owned:
            return {"error": "already unlocked"}
        if prof["hearts"] < h["unlock_cost"]:
            return {"error": f"need {h['unlock_cost']:,} hearts to meet {h['name']}"}
        con.execute("UPDATE clicker_profiles SET hearts=hearts-?, current_heroine=?, last_tick=?"
                    " WHERE user_id=?",
                    (h["unlock_cost"], heroine_id, time.time(), user_id))
        con.execute("INSERT INTO clicker_unlocks(user_id,heroine_id,affection) VALUES(?,?,0)",
                    (user_id, heroine_id))
        con.commit()
    return {"ok": True, "heroine": heroine_id}


def select_heroine(user_id, heroine_id):
    with db._lock, db.connect() as con:
        prof = dict(_profile(con, user_id))
        prof, counts, rate = _accrue(con, user_id, prof)
        owned = con.execute("SELECT 1 FROM clicker_unlocks WHERE user_id=? AND heroine_id=?",
                            (user_id, heroine_id)).fetchone()
        if not owned:
            return {"error": "not unlocked yet"}
        con.execute("UPDATE clicker_profiles SET current_heroine=?, last_tick=? WHERE user_id=?",
                    (heroine_id, time.time(), user_id))
        con.commit()
    return {"ok": True}
