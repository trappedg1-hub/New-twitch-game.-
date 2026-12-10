# CHAT RAIDS

A Twitch chat boss raid. Every message a viewer sends is a swing at the boss. The chat is the army — nobody has to install anything, learn a command, or leave the stream.

Four bosses, three phases each, weapon upgrades, an economy, a leaderboard that updates live, and a health bar that scales itself to the size of your chat.

**No backend. No OAuth token required. No build step.** It reads public Twitch chat directly from the browser over IRC-websocket.

---

## Run it

Locally:

```bash
npm install      # nothing to install, this just writes a lockfile
npm run dev      # http://localhost:3000
```

Pick a channel, hit **Launch raid**.

## Put it on stream

| Where | URL |
|---|---|
| Browser source | `https://your-deployment.vercel.app/?channel=yourchannel` |
| Clean path | `https://your-deployment.vercel.app/yourchannel` |

Add that as an OBS browser source at **1920×1080**, tick *Shut down source when not visible* off, and it runs forever: boss dies, next boss spawns, harder than the last.

The URL form is remembered in `localStorage`, so the settings card only appears when you open it.

## Commands

Any message attacks. These ones do something extra:

| Command | Cost | Effect |
|---|---|---|
| `!join` | free | enlist (joining happens automatically anyway) |
| `!heal` | 25 coins | +45 HP |
| `!shield` | 40 coins | blocks boss damage for 12s |
| `!rage` | 60 coins | double damage for 8s |
| `!buy` | next weapon | upgrade: Spark → Glow Blade → Ion Lance → Void Reaper → Star Bane |
| `!gear` | free | your weapon and coins |
| `!top` | free | leaderboard |
| `!help` | free | command list |

Coins accrue automatically from damage dealt and over time. Levels come from damage; higher levels hit harder, crit more, and have more HP.

## How the difficulty works

A channel with 3 viewers and a channel with 4,000 should not feel like the same game, and they should not take wildly different amounts of time either.

The health bar you see is real damage — a big raid watches a 400k HP boss melt, a small chat sees a 4k one. Underneath, each swing costs the raid a fixed fraction of the fight, where that fraction is derived from how many attacks per second the room is *capable* of, estimated from attendance immediately and refined by what actually arrives. The result: **a fight lasts roughly 72–90 seconds at any channel size**, the numbers on screen always match the effort, and a raid that shows up mid-fight does not instantly delete the boss.

If a chat goes quiet, the bar stops draining and starts regenerating. If a fight drags past 150 seconds, the boss wears down on its own — nobody gets stuck.

## Sound

Off by default (browser autoplay rules). Click the speaker or press `M`. Everything is synthesised with WebAudio — no audio files ship with the game.

## Keyboard

`M` sound · `F` feed + stats · `V` fullscreen · `P`/`Space` pause · `Esc` settings

## Token mode

Anonymous read-only mode (`justinfan`) works on most channels. If yours has chat restricted in a way that rejects anonymous connections, open the settings card, expand **OAuth token**, and paste a chat token. It is kept in the tab and never sent anywhere except Twitch.

## Layout

```
index.html        shell, setup card, HUD chrome
css/style.css     all styling
js/main.js        wiring: chat, stats, controls, settings
js/engine.js      the game: players, combat, pacing, HUD, rendering
js/bosses.js      procedural boss art (no image assets)
js/twitch.js      IRC-over-WebSocket client with reconnect + backoff
js/sfx.js         WebAudio synth for every sound
server.js         zero-dependency static server for local dev
```

Deployed assets are entirely static, so any host works. The `vercel.json` only adds clean-URL rewrites (so `/yourchannel` works as a deep link) and a few headers.
