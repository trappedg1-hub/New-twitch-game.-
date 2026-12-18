# ⚔️ Chat Clash — Twitch Prediction Battles

A streamer-friendly game where **viewers bet channel-style points on champion
duels**, watch an animated battle play out live, and winners split the pool.
Log in with Twitch, earn points for watching, bet in the UI *or* straight from
Twitch chat (`!bet red 100`), and climb the leaderboard.

**Zero dependencies** — Python 3.11 stdlib only. Runs anywhere.

## Quick start (demo mode)

```bash
python3 server.py          # http://localhost:5000
```

No keys needed: demo login + a simulated crowd run the full loop (predictions,
battles, payouts) so you can rehearse a stream instantly. The first round
opens automatically; toggle **Auto-loop** and **Simulated crowd** in the
streamer controls.

## Game loop

1. **Prediction opens** (30s) — two champions are drawn from a roster of 8
   (🐉 Vermillion vs 🐋 Leviathan, 👺 Akuma the Oni vs 🔮 Voidmage, …).
2. **Viewers bet** points on a side — UI buttons, or `!bet red 500` / `!bet blue all` in chat.
3. **Bets lock → battle sim** runs: turns, dodges, blocks, crits, and
   hype-charged signature skills, streamed live to every viewer + OBS overlay.
4. **Payout** — parimutuel: winners split the entire pool minus a 5% rake.
   If nobody backed the winner, everyone is refunded.

Points: **1,000** starting bonus · **+10/min** for watching (chatting counts
too) · **+500** daily bonus (`!daily`).

## Chat commands

| Command | Effect |
|---|---|
| `!bet red\|blue <amount\|all>` | bet on a champion |
| `!points` | your balance |
| `!daily` | claim daily bonus |
| `!top` | top 5 leaderboard |
| `!help` | command list |
| `!start` / `!close` / `!cancel` | streamer only: open / lock & fight / refund |

## Real Twitch mode

Copy `.env.example` → `.env` and fill in your keys:

1. **dev.twitch.tv/console/apps** → create an application.
   Redirect URL: `http://localhost:5000/auth/callback` (use your public URL in prod).
2. Set `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` — enables **real Twitch login**
   (OAuth2 + Helix `/users`), and locks streamer controls to your channel.
3. Set `TWITCH_BOT_USERNAME` + `TWITCH_BOT_TOKEN` (`oauth:…`, scopes
   `chat:read chat:edit`) — the bot joins your channel chat over IRC, accepts
   `!bet` etc. from real viewers, and announces rounds/payouts.
4. (Optional) `TWITCH_HELIX_TOKEN` (broadcaster token, scope
   `channel:manage:predictions`) + `TWITCH_BROADCASTER_ID` — every round also
   creates a **native Twitch Prediction** (BLUE/PINK outcomes) that locks and
   resolves alongside the in-game battle.

Restart `python3 server.py` — the header badge flips from DEMO to LIVE.

## OBS overlay

Add a Browser Source with the game URL + `?overlay=1` — only the arena shows,
perfect for your stream layout.

## Architecture

| File | Role |
|---|---|
| `server.py` | HTTP API, SSE bus, sessions, chat commands, simulated crowd |
| `game.py` | Champions, battle simulation (seeded/deterministic), round state machine, odds/payout math |
| `db.py` | SQLite: users, ledger, bets, rounds (every point movement is auditable) |
| `twitch.py` | OAuth login, Helix Predictions client, IRC chat bot |
| `clicker.py` | Harem Clicker: heroines, upgrades, combos, hearts economy |
| `static/` | Animated arena frontend (canvas particles, synth SFX, damage numbers, confetti) |

Live updates flow over **Server-Sent Events** (`GET /api/events`); the battle
log is precomputed per round so payout is never in doubt — the frontend just
choreographs it.

## Tests

```bash
python3 -m unittest discover -s tests -v   # battle determinism, payouts, settlement
```

## Production notes

- Store sessions in Redis/DB and run behind HTTPS (`TWITCH_REDIRECT_URI` must
  be https in prod). Set `HOST`/`PORT` per your platform; `CHATCLASH_DB` can
  point at a persistent volume.
