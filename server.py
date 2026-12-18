"""Chat Clash server — stdlib only.

Run:  python3 server.py        (PORT env, default 5000)

Serves the arena frontend, a JSON API, and an SSE event stream. Real Twitch
login / Helix predictions / IRC chat activate when TWITCH_* env vars are set
(see .env.example); otherwise the game runs in demo mode with a simulated
crowd so a streamer can rehearse the whole loop instantly.
"""
import json
import os
import queue
import re
import secrets
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).parent


def _load_env():
    p = ROOT / ".env"
    if not p.exists():
        return
    for line in p.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"'))


_load_env()

import clicker       # noqa: E402
import db            # noqa: E402
import game          # noqa: E402
import twitch        # noqa: E402

PORT = int(os.environ.get("PORT", "5000"))
HOST = os.environ.get("HOST", "0.0.0.0")

db.init_db()

# ------------------------------------------------------------------ sessions
_sessions = {}            # token -> user_id
_lock = threading.Lock()


def new_session(user_id):
    token = secrets.token_urlsafe(32)
    with _lock:
        _sessions[token] = user_id
    return token


def user_from_cookie(cookie_hdr):
    if not cookie_hdr:
        return None
    for part in cookie_hdr.split(";"):
        part = part.strip()
        if part.startswith("cc_session="):
            token = part.split("=", 1)[1]
            with _lock:
                uid = _sessions.get(token)
            return db.get_user_by_id(uid) if uid else None
    return None


def is_streamer(user):
    """Streamer controls: the broadcaster when Twitch is configured,
    or anyone in pure demo mode (no Twitch keys) for rehearsals."""
    if not twitch.twitch_configured():
        return True
    return bool(user and twitch.BROADCASTER and user["username"] == twitch.BROADCASTER)


# ---------------------------------------------------------------- SSE bus
_subscribers = []


def broadcast(evt):
    dead = []
    for q in list(_subscribers):
        try:
            q.put_nowait(evt)
        except queue.Full:
            dead.append(q)
    for q in dead:
        _subscribers.remove(q)
    # mirror announcements into real Twitch chat when the bot is live
    if evt.get("type") == "announce" and bot:
        bot.send_chat(evt["text"])


engine = game.Engine(on_event=broadcast, helix=twitch.HelixClient())
bot = None  # set after chat handler exists (IRCBot)


def system_chat(text):
    broadcast({"type": "chat", "user": "chatclash_bot", "display": "🤖 ChatClash",
               "text": text, "system": True, "ts": time.time()})


# -------------------------------------------------------------- chat handling
USERNAME_RE = re.compile(r"^[a-zA-Z0-9_]{2,25}$")


def ensure_user(username, display=None, is_demo=1, twitch_id=None, avatar=None):
    return db.upsert_user(username, display_name=display, twitch_id=twitch_id,
                          avatar_url=avatar, is_demo=is_demo)


def handle_chat(username, display, text, source="web"):
    """Entry point for web UI chat, simulated crowd, and real Twitch IRC."""
    username = (username or "").lower()
    if not USERNAME_RE.match(username):
        return
    user = ensure_user(username, display or username,
                       is_demo=0 if source == "irc" else 1)
    broadcast({"type": "chat", "user": username, "display": user["display_name"],
               "text": text[:300], "color": hash(username) % 360, "ts": time.time()})
    if text.startswith("!"):
        result = run_command(user, text)
        if result:
            system_chat(result)
            if source == "irc" and bot:
                bot.send_chat(result)
    else:
        engine.grant_passive(user["id"])  # talking earns watching bonus too


def run_command(user, text):
    parts = text[1:].split()
    if not parts:
        return None
    cmd, args = parts[0].lower(), parts[1:]
    uname = user["username"]

    # ---- Sakura Harem Clicker ----
    if cmd in ("click", "tap", "poke"):
        r = clicker.do_click(user["id"])
        if r["combo"] % 20 == 0 and r["combo"] > 0:  # combo milestone only (avoid chat spam)
            return (f"🔥 @{uname} hit a x{r['multiplier']} COMBO ({r['combo']} clicks)! "
                    f"Open /clicker to play 💗")
        return None
    if cmd == "harem":
        st = clicker.get_state(user["id"])
        cur = next((h for h in st["heroines"] if h["id"] == st["current_heroine"]), None)
        return (f"💗 @{uname}: {st['hearts']:,} hearts · {cur['emoji']} {cur['name']} "
                f"({cur['stage_name']}, {cur['outfit']}) · {st['auto_rate']}/s · "
                f"{sum(1 for h in st['heroines'] if h['unlocked'])}/{len(st['heroines'])} heroines — play at /clicker")

    if cmd in ("bet", "predict"):
        if len(args) < 1:
            return f"@{uname} usage: !bet red|blue <amount|all>"
        side = args[0].lower()
        if side not in ("red", "blue"):
            return f"@{uname} pick a side: !bet red 100 or !bet blue 100"
        amount_raw = args[1].lower() if len(args) > 1 else "100"
        if amount_raw == "all":
            my = db.my_bet(engine.round_id, user["id"]) if engine.round_id else None
            amount = user["points"] + (my["amount"] if my else 0)
        else:
            try:
                amount = int(amount_raw.replace(",", ""))
            except ValueError:
                return f"@{uname} amount must be a number, e.g. !bet red 100"
        if amount <= 0:
            return f"@{uname} minimum bet is 1 point."
        r = engine.place_bet(user["id"], side, amount)
        if "error" in r:
            return f"@{uname} {r['error']}"
        return (f"@{uname} bet {amount:,} pts on {side.upper()} — "
                f"potential payout {r['preview_payout']:,}! 🔥")

    if cmd in ("points", "bal", "balance"):
        return f"@{uname} you have {user['points']:,} points 💰"

    if cmd == "daily":
        ok, val = engine.claim_daily(user["id"])
        if ok:
            return f"@{uname} claimed the daily bonus: +500 pts! Balance {val:,} 🎁"
        return f"@{uname} daily bonus ready again in {val // 3600}h {(val % 3600) // 60}m ⏳"

    if cmd in ("leaderboard", "top"):
        lb = db.leaderboard(5)
        lines = " | ".join(f"{i+1}. {u['display_name']} {u['points']:,}"
                           for i, u in enumerate(lb))
        return f"🏆 Top chatters: {lines}"

    if cmd == "help":
        return ("Commands: !bet red/blue <amount|all> • !points • !daily • "
                "!click 💗 !harem • !top • !help — earn +10 pts/min just for watching!")

    # ---- streamer controls (usable in chat too) ----
    if cmd in ("fight", "start", "open"):
        if not is_streamer(user):
            return f"@{uname} only the streamer can start predictions!"
        r = engine.open_round()
        return "Prediction opened! Place your bets!" if r.get("ok") else r.get("error")
    if cmd in ("close", "lock"):
        if not is_streamer(user):
            return f"@{uname} only the streamer can lock bets!"
        r = engine.start_battle()
        return "Bets locked — FIGHT! ⚔️" if r.get("ok") else r.get("error")
    if cmd == "cancel":
        if not is_streamer(user):
            return f"@{uname} only the streamer can cancel rounds!"
        r = engine.cancel_round()
        return "Round canceled, bets refunded." if r.get("ok") else r.get("error")
    return None


# ------------------------------------------------------------ simulated crowd
SIM_NAMES = [
    ("xXShadowFoxXx", "ShadowFox"), ("NovaPrime", "Nova"), ("clip_it_clara", "Clara"),
    ("mod_mike", "ModMike"), ("SniperWolf99", "Wolf"), ("pixelpanda", "Panda"),
    ("ragequit_ron", "Ron"), ("lofi_lena", "Lena"), ("gg_no_re", "GGNoRe"),
    ("turbo_tim", "Tim"), ("meme_machine", "MemeLord"), ("quiet_quinn", "Quinn"),
    ("hype_harriet", "Harriet"), ("brave_ben", "Ben"), ("sneaky_sam", "Sam"),
    ("vibe_check_vic", "Vic"), ("omega_olga", "Olga"), ("dank_derek", "Derek"),
    ("cheerful_chi", "Chi"), ("final_fiona", "Fiona"), ("bolt_bob", "Bolt"),
    ("astro_anya", "Anya"), ("glitch_greg", "Greg"), ("lucky_lou", "Lou"),
]
SIM_IDLE = [
    "LETS GOOO 🔥", "this is insane", "clip it!!", "my points are READY",
    "chat believes 🙏", "that last round was criminal 😭", "big bets big wins",
    "who's feeling brave today", "I can feel it, this is THE round",
    "pogging so hard right now", "streamer diff honestly", "just chilling earning points",
    "the hype is REAL", "never doubted for a second", "easy money incoming 💰",
]
SIM_BATTLE = [
    "OHHHH THAT HIT 💥", "CRIT CRIT CRIT", "my champion my champion!!",
    "HE'S NOT DONE", "the comeback is on!!", "one more hit!! ONE MORE",
    "that skill was DISGUSTING", "I'm sweating rn 😅", "FINISH HIM 🔥",
    "this battle is art", "chat W if we win", "defense diff honestly",
]
_sim_rng = __import__("random").Random()

# Pre-seed the regulars so the leaderboard feels alive on first load.
for _uname, _disp in SIM_NAMES:
    ensure_user(_uname, _disp, is_demo=1)


def crowd_loop():
    import random as _r
    rng = _r.Random()
    while True:
        time.sleep(rng.uniform(1.2, 3.2))
        if not engine.sim_enabled:
            continue
        uname, disp = rng.choice(SIM_NAMES)
        user = db.get_user_by_name(uname)
        if not user:
            continue
        engine.grant_passive(user["id"])
        if rng.random() < 0.12:  # crowd member quietly playing the clicker
            for _ in range(rng.randint(1, 4)):
                clicker.do_click(user["id"])
            continue
        snap_phase = engine.phase
        if snap_phase == "betting" and rng.random() < 0.55:
            side = rng.choice(["red", "blue", "red", "blue"])
            balance = user["points"]
            if balance < 25:
                # top a broke regular back up with a mysterious benefactor grant
                try:
                    db.adjust_points(user["id"], 500, "crowd_topup")
                    balance += 500
                except ValueError:
                    pass
            tier = rng.choice([10, 25, 50, 50, 100, 100, 200, 500])
            amount = max(5, min(tier, balance))
            handle_chat(uname, disp, f"!bet {side} {amount}", source="sim")
        elif snap_phase == "battling" and rng.random() < 0.6:
            handle_chat(uname, disp, rng.choice(SIM_BATTLE), source="sim")
        elif rng.random() < 0.45:
            handle_chat(uname, disp, rng.choice(SIM_IDLE), source="sim")


threading.Thread(target=crowd_loop, daemon=True, name="crowd").start()

bot = twitch.IRCBot(on_message=lambda u, d, t: handle_chat(u, d, t, source="irc"))
bot.start()


# ---------------------------------------------------------------- HTTP layer
STATIC_TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css",
                ".js": "text/javascript", ".png": "image/png", ".svg": "image/svg+xml"}


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):  # quieter logs
        if os.environ.get("CHATCLASH_QUIET") != "1":
            super().log_message(fmt, *args)

    # -- helpers --
    def send_json(self, obj, status=200):
        body = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        try:
            return json.loads(self.rfile.read(length).decode() or "{}")
        except Exception:
            return {}

    def me(self):
        return user_from_cookie(self.headers.get("Cookie", ""))

    def set_session_cookie(self, user):
        token = new_session(user["id"])
        self.send_response(302)
        self.send_header("Location", "/")
        self.send_header("Set-Cookie",
                         f"cc_session={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000")
        self.end_headers()

    def require_user(self):
        user = self.me()
        if not user:
            self.send_json({"error": "login required"}, 401)
        return user

    def require_streamer(self):
        user = self.me()
        if not user:
            self.send_json({"error": "login required"}, 401)
            return None
        if not is_streamer(user):
            self.send_json({"error": "streamer controls only"}, 403)
            return None
        return user

    # -- routing --
    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == "/":
            return self.serve_file(ROOT / "static" / "index.html")
        if path == "/clicker":
            return self.serve_file(ROOT / "static" / "clicker.html")
        if path.startswith("/static/"):
            rel = path[len("/static/"):]
            return self.serve_file(ROOT / "static" / rel)
        if path in ("/healthz", "/api/health"):
            return self.send_json({"ok": True, "twitch_configured": twitch.twitch_configured()})
        if path == "/api/state":
            user = self.me()
            return self.send_json(engine.snapshot(user["id"] if user else None))
        if path == "/api/me":
            user = self.me()
            if not user:
                return self.send_json({"user": None, "twitch_configured": twitch.twitch_configured()})
            my_bet = db.my_bet(engine.round_id, user["id"]) if engine.round_id else None
            return self.send_json({
                "user": user, "my_bet": my_bet,
                "is_streamer": is_streamer(user),
                "twitch_configured": twitch.twitch_configured(),
                "broadcaster": twitch.BROADCASTER,
            })
        if path == "/api/leaderboard":
            return self.send_json(db.leaderboard(25))
        if path == "/api/clicker/state":
            user = self.me()
            if not user:
                return self.send_json({"error": "login required"}, 401)
            return self.send_json(clicker.get_state(user["id"]))
        if path == "/api/events":
            return self.sse_stream()
        if path == "/auth/twitch":
            if not twitch.twitch_configured():
                return self.send_json({"error": "Twitch keys not configured — use demo login"}, 501)
            url, state = twitch.authorize_url()
            self.send_response(302)
            self.send_header("Location", url)
            self.send_header("Set-Cookie", f"cc_state={state}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600")
            self.end_headers()
            return
        if path == "/auth/callback":
            return self.oauth_callback()
        self.send_json({"error": "not found"}, 404)

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        data = self.read_json()
        if path == "/api/demo-login":
            name = (data.get("name") or "").strip()
            if not USERNAME_RE.match(name):
                return self.send_json({"error": "name: 2-25 chars, letters/numbers/underscore"}, 400)
            user = ensure_user(name, data.get("display") or name, is_demo=1)
            token = new_session(user["id"])
            body = json.dumps({"ok": True, "user": user}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Set-Cookie",
                             f"cc_session={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/api/logout":
            self.send_response(200)
            self.send_header("Set-Cookie", "cc_session=; Path=/; Max-Age=0")
            self.send_header("Content-Length", "2")
            self.end_headers()
            self.wfile.write(b"{}")
            return
        if path == "/api/chat":
            user = self.require_user()
            if not user:
                return
            text = (data.get("text") or "").strip()
            if text:
                handle_chat(user["username"], user["display_name"], text, source="web")
            return self.send_json({"ok": True})
        if path == "/api/bet":
            user = self.require_user()
            if not user:
                return
            side = (data.get("side") or "").lower()
            amount = data.get("amount")
            if amount == "all":
                my = db.my_bet(engine.round_id, user["id"]) if engine.round_id else None
                amount = user["points"] + (my["amount"] if my else 0)
            try:
                amount = int(amount)
            except (TypeError, ValueError):
                return self.send_json({"error": "amount must be a number"}, 400)
            r = engine.place_bet(user["id"], side, amount)
            if "error" in r:
                return self.send_json(r, 400)
            # also echo the bet into chat like a real viewer typed it
            system_chat(f"@{user['display_name']} bet {amount:,} pts on {side.upper()} "
                        f"— potential payout {r['preview_payout']:,}! 🔥")
            return self.send_json(r)
        if path == "/api/daily":
            user = self.require_user()
            if not user:
                return
            ok, val = engine.claim_daily(user["id"])
            if ok:
                system_chat(f"🎁 @{user['display_name']} claimed the daily bonus (+500 pts)!")
                return self.send_json({"ok": True, "balance": val})
            return self.send_json({"ok": False, "seconds_left": val}, 400)
        if path == "/api/heartbeat":
            user = self.me()
            if user:
                bal = engine.grant_passive(user["id"])
                if bal is not None:
                    return self.send_json({"points": bal, "granted": game.PASSIVE_POINTS})
            return self.send_json({"ok": True})
        if path == "/api/clicker/click":
            user = self.require_user()
            if not user:
                return
            r = clicker.do_click(user["id"])
            return self.send_json({**r, "state": clicker.get_state(user["id"])})
        if path == "/api/clicker/tick":
            user = self.require_user()
            if not user:
                return
            return self.send_json(clicker.get_state(user["id"]))  # accrues auto-income
        if path == "/api/clicker/buy":
            user = self.require_user()
            if not user:
                return
            r = clicker.buy_upgrade(user["id"], data.get("upgrade", ""))
            if "error" in r:
                return self.send_json(r, 400)
            return self.send_json({**r, "state": clicker.get_state(user["id"])})
        if path == "/api/clicker/unlock":
            user = self.require_user()
            if not user:
                return
            r = clicker.unlock_heroine(user["id"], data.get("heroine", ""))
            if "error" in r:
                return self.send_json(r, 400)
            system_chat(f"💗 @{user['display_name']} unlocked a new heroine in /clicker!")
            return self.send_json({**r, "state": clicker.get_state(user["id"])})
        if path == "/api/clicker/select":
            user = self.require_user()
            if not user:
                return
            r = clicker.select_heroine(user["id"], data.get("heroine", ""))
            if "error" in r:
                return self.send_json(r, 400)
            return self.send_json({**r, "state": clicker.get_state(user["id"])})
        if path == "/api/control":
            user = self.require_streamer()
            if not user:
                return
            action = data.get("action")
            if action == "open":
                return self.send_json(engine.open_round())
            if action == "close":
                return self.send_json(engine.start_battle())
            if action == "cancel":
                return self.send_json(engine.cancel_round())
            if action == "auto":
                engine.auto_next = bool(data.get("value"))
                broadcast({"type": "snapshot"})
                return self.send_json({"auto_next": engine.auto_next})
            if action == "sim":
                engine.sim_enabled = bool(data.get("value"))
                broadcast({"type": "snapshot"})
                return self.send_json({"sim_enabled": engine.sim_enabled})
            return self.send_json({"error": "unknown action"}, 400)
        self.send_json({"error": "not found"}, 404)

    # -- parts --
    def serve_file(self, path):
        path = path.resolve()
        static_root = (ROOT / "static").resolve()
        if static_root not in path.parents and path != static_root / "index.html":
            return self.send_json({"error": "forbidden"}, 403)
        if not path.exists() or not path.is_file():
            return self.send_json({"error": "not found"}, 404)
        body = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", STATIC_TYPES.get(path.suffix, "application/octet-stream"))
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(body)

    def oauth_callback(self):
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        code = (qs.get("code") or [None])[0]
        if not code:
            return self.send_json({"error": "missing code"}, 400)
        try:
            tokens = twitch.exchange_code(code)
            profile = twitch.fetch_helix_user(tokens["access_token"])
        except Exception as e:  # noqa: BLE001
            return self.send_json({"error": f"Twitch login failed: {e}"}, 502)
        user = ensure_user(profile["username"], profile["display_name"],
                           is_demo=0, twitch_id=profile["twitch_id"],
                           avatar=profile["avatar_url"])
        self.set_session_cookie(user)

    def sse_stream(self):
        q = queue.Queue(maxsize=200)
        _subscribers.append(q)
        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            user = self.me()
            snap = engine.snapshot(user["id"] if user else None)
            self.wfile.write(f"data: {json.dumps({'type': 'snapshot', 'state': snap})}\n\n".encode())
            self.wfile.flush()
            while True:
                try:
                    evt = q.get(timeout=15)
                    if evt.get("type") == "snapshot" and "state" not in evt:
                        evt = {"type": "snapshot",
                               "state": engine.snapshot(user["id"] if user else None)}
                    self.wfile.write(f"data: {json.dumps(evt)}\n\n".encode())
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        finally:
            if q in _subscribers:
                _subscribers.remove(q)


def main():
    db.init_db()
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    mode = "LIVE Twitch mode" if twitch.twitch_configured() else "DEMO mode (set TWITCH_* in .env for real login)"
    print(f"🎮 Chat Clash listening on http://{HOST}:{PORT} — {mode}")
    if engine.auto_next:
        threading.Timer(1.5, engine.open_round).start()  # first round starts itself
    server.serve_forever()


if __name__ == "__main__":
    main()
