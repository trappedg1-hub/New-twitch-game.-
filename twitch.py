"""Twitch integrations (stdlib only).

1. OAuth2 login            -> id.twitch.tv/oauth2/authorize + /token, Helix /users
2. Helix Predictions API   -> native Twitch prediction polls that mirror our rounds
3. Chat bot over IRC       -> irc.chat.twitch.tv:6697 (real chat commands)

Everything degrades gracefully: with no env keys set the game runs in full
demo mode (simulated crowd). Set the TWITCH_* vars in .env (see .env.example).
"""
import json
import os
import secrets
import socket
import ssl
import threading
import time
import urllib.parse
import urllib.request
import urllib.error

CLIENT_ID = os.environ.get("TWITCH_CLIENT_ID", "")
CLIENT_SECRET = os.environ.get("TWITCH_CLIENT_SECRET", "")
REDIRECT_URI = os.environ.get("TWITCH_REDIRECT_URI", "http://localhost:5000/auth/callback")
BROADCASTER = os.environ.get("TWITCH_BROADCASTER", "").lower()      # channel login name
BROADCASTER_ID = os.environ.get("TWITCH_BROADCASTER_ID", "")
CHANNEL = os.environ.get("TWITCH_CHANNEL", BROADCASTER)              # #channel to join
BOT_USERNAME = os.environ.get("TWITCH_BOT_USERNAME", "").lower()
BOT_TOKEN = os.environ.get("TWITCH_BOT_TOKEN", "")                   # "oauth:...."
HELIX_TOKEN = os.environ.get("TWITCH_HELIX_TOKEN", "")               # broadcaster user token
SCOPES = "user:read:email channel:read:predictions channel:manage:predictions chat:read chat:edit"


def twitch_configured():
    return bool(CLIENT_ID and CLIENT_SECRET)


# --------------------------------------------------------------------- OAuth
def authorize_url():
    state = secrets.token_urlsafe(16)
    qs = urllib.parse.urlencode({
        "response_type": "code", "client_id": CLIENT_ID,
        "redirect_uri": REDIRECT_URI, "scope": SCOPES, "state": state,
    })
    return f"https://id.twitch.tv/oauth2/authorize?{qs}", state


def _http(method, url, data=None, headers=None):
    req = urllib.request.Request(url, method=method, headers=headers or {})
    if data is not None:
        req.data = urllib.parse.urlencode(data).encode()
        req.add_header("Content-Type", "application/x-www-form-urlencoded")
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode() or "{}")


def exchange_code(code):
    """Returns token dict {access_token, refresh_token, scope...}."""
    return _http("POST", "https://id.twitch.tv/oauth2/token", data={
        "client_id": CLIENT_ID, "client_secret": CLIENT_SECRET,
        "code": code, "grant_type": "authorization_code",
        "redirect_uri": REDIRECT_URI,
    })


def fetch_helix_user(access_token):
    data = _http("GET", "https://api.twitch.tv/helix/users", headers={
        "Authorization": f"Bearer {access_token}", "Client-Id": CLIENT_ID})
    users = data.get("data") or []
    if not users:
        raise RuntimeError("Helix returned no user")
    u = users[0]
    return {"twitch_id": u["id"], "username": u["login"],
            "display_name": u["display_name"], "avatar_url": u.get("profile_image_url")}


# ------------------------------------------------------------- Helix predict
class HelixClient:
    """Mirrors local rounds onto Twitch's native Predictions feature.

    Requires a broadcaster user token with channel:manage:predictions in
    TWITCH_HELIX_TOKEN. All calls are best-effort: the local game never
    depends on Helix succeeding. Prediction colors on Twitch are BLUE/PINK,
    so our BLUE side maps to BLUE and our RED side maps to PINK.
    """

    def __init__(self):
        self._preds = {}   # round_id -> (prediction_id, {side: outcome_id})

    def _call(self, method, payload):
        if not (HELIX_TOKEN and BROADCASTER_ID and CLIENT_ID):
            return None
        req = urllib.request.Request(
            "https://api.twitch.tv/helix/predictions", method=method,
            data=json.dumps(payload).encode(), headers={
                "Authorization": f"Bearer {HELIX_TOKEN}",
                "Client-Id": CLIENT_ID, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                body = json.loads(resp.read().decode() or "{}")
                return (body.get("data") or [None])[0]
        except urllib.error.HTTPError as e:
            print(f"[helix] {method} failed: HTTP {e.code} {e.read()[:200]}")
        except Exception as e:  # noqa: BLE001
            print(f"[helix] {method} failed: {e}")
        return None

    def create_prediction(self, round_id, red, blue):
        pred = self._call("POST", {
            "broadcaster_id": BROADCASTER_ID,
            "title": f"{red['emoji']} {red['name']} vs {blue['emoji']} {blue['name']} — bet your points!",
            "winning_outcome_id": "",  # overwritten by outcomes below on real calls
            "outcomes": [
                {"title": f"{red['emoji']} {red['name']}", "color": "PINK"},
                {"title": f"{blue['emoji']} {blue['name']}", "color": "BLUE"},
            ],
        })
        if pred:
            outcomes = pred.get("outcomes") or []
            mapping = {}
            for o in outcomes:
                mapping["red" if o.get("color") == "PINK" else "blue"] = o.get("id")
            self._preds[round_id] = (pred.get("id"), mapping)

    def _patch(self, round_id, payload_extra):
        entry = self._preds.get(round_id)
        if not entry:
            return
        pred_id, _ = entry
        self._call("PATCH", {"broadcaster_id": BROADCASTER_ID, "id": pred_id, **payload_extra})

    def lock_prediction(self, round_id):
        self._patch(round_id, {"status": "LOCKED"})

    def resolve_prediction(self, round_id, winner_side):
        entry = self._preds.get(round_id)
        if not entry:
            return
        _, mapping = entry
        self._patch(round_id, {"status": "RESOLVED",
                               "winning_outcome_id": mapping.get(winner_side, "")})

    def cancel_prediction(self, round_id):
        self._patch(round_id, {"status": "CANCELED"})


# ------------------------------------------------------------------ IRC bot
def parse_privmsg(line):
    """Parse a raw IRC line -> (username, display_name, text) or None."""
    if " PRIVMSG " not in line:
        return None
    prefix, _, rest = line.partition(" PRIVMSG ")
    username = prefix.lstrip(":").split("!")[0] if "!" in prefix else ""
    # display-name travels in tags when Twitch sends tagged lines
    display = username
    if line.startswith("@"):
        for tag in line[1:].split(" ")[0].split(";"):
            if tag.startswith("display-name="):
                display = urllib.parse.unquote(tag.split("=", 1)[1]) or username
    text = rest.split(" :", 1)[1] if " :" in rest else ""
    return username.lower(), display, text.strip()


class IRCBot(threading.Thread):
    """Chat bot. on_message(username, display_name, text) is called per PRIVMSG."""

    def __init__(self, on_message):
        super().__init__(daemon=True, name="twitch-irc")
        self.on_message = on_message
        self._sock = None
        self._send_lock = threading.Lock()
        self._send_queue = []

    def send_chat(self, text):
        with self._send_lock:
            self._send_queue.append(text)
            sock = self._sock
        if sock:
            self._flush(sock)

    def _flush(self, sock):
        with self._send_lock:
            pending, self._send_queue = self._send_queue, []
        for msg in pending:
            try:
                sock.sendall(f"PRIVMSG #{CHANNEL} :{msg[:500]}\r\n".encode())
            except OSError:
                pass

    def run(self):
        if not (BOT_TOKEN and BOT_USERNAME and CHANNEL):
            print("[irc] bot not configured — skipping real chat connection")
            return
        backoff = 5
        while True:
            try:
                ctx = ssl.create_default_context()
                sock = ctx.wrap_socket(socket.create_connection(
                    ("irc.chat.twitch.tv", 6697), timeout=20),
                    server_hostname="irc.chat.twitch.tv")
                self._sock = sock
                f = sock.makefile("r", encoding="utf-8", errors="replace", newline="\r\n")
                for line in (f"PASS {BOT_TOKEN}", f"NICK {BOT_USERNAME}",
                             f"JOIN #{CHANNEL}", "CAP REQ :twitch.tv/tags twitch.tv/members"):
                    sock.sendall((line + "\r\n").encode())
                print(f"[irc] connected to #{CHANNEL} as {BOT_USERNAME}")
                backoff = 5
                self._flush(sock)
                while True:
                    line = f.readline()
                    if not line:
                        break
                    line = line.rstrip("\r\n")
                    if line.startswith("PING"):
                        sock.sendall(b"PONG :tmi.twitch.tv\r\n")
                        continue
                    parsed = parse_privmsg(line)
                    if parsed:
                        self.on_message(*parsed)
            except Exception as e:  # noqa: BLE001
                print(f"[irc] disconnected ({e}); retry in {backoff}s")
                self._sock = None
                time.sleep(backoff)
                backoff = min(backoff * 2, 120)
