// Twitch IRC over WebSocket.
// Anonymous mode: no OAuth token, no server. Connects to the public
// read-only chat of any channel via justinfan (Twitch's documented guest login).
// Token mode: opt-in, for channels where anonymous read is blocked.

const WS_URL = 'wss://irc-ws.chat.twitch.tv:443';

export class TwitchChat {
  constructor({ channel, token = '', onMessage, onStatus, onRaw }) {
    this.channel = channel.toLowerCase().replace(/^#/, '');
    this.token = token;
    this.onMessage = onMessage;
    this.onStatus = onStatus || (() => {});
    this.onRaw = onRaw || (() => {});
    this.ws = null;
    this.closedByUser = false;
    this.retry = 0;
    this.retryTimer = null;
    this.joinedAt = 0;
  }

  connect() {
    this.closedByUser = false;
    this._state = 'connecting';
    this.onStatus('connecting');
    let ws;
    try {
      ws = new WebSocket(WS_URL);
    } catch (e) {
      this.onStatus('error', 'WebSocket blocked by browser');
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this._state = 'connected';
      this.onStatus('connected');
      this.retry = 0;
      if (this.token) {
        ws.send(`PASS oauth:${this.token}`);
        ws.send('NICK ' + this.channel);
      } else {
        // justinfan<number> is the documented anonymous read-only identity
        ws.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000)));
      }
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('JOIN #' + this.channel);
      this.joinedAt = performance.now();
    };
    ws.onmessage = (ev) => this.handle(ev.data);
    ws.onerror = () => this.onStatus('error', 'connection error');
    ws.onclose = () => {
      this._state = 'closed';
      this.ws = null;
      if (this.closedByUser) return this.onStatus('idle');
      this.onStatus('reconnecting');
      this.retry = Math.min(this.retry + 1, 6);
      const delay = 1000 * Math.pow(1.7, this.retry);
      clearTimeout(this.retryTimer);
      this.retryTimer = setTimeout(() => this.connect(), delay);
    };
  }

  disconnect() {
    this.closedByUser = true;
    clearTimeout(this.retryTimer);
    if (this.ws) {
      try { this.ws.close(); } catch (e) { /* already closing */ }
      this.ws = null;
    }
    this.onStatus('idle');
  }

  handle(data) {
    const lines = String(data).split('\r\n');
    for (const line of lines) {
      if (!line) continue;
      this.onRaw(line);
      if (line.startsWith('PING')) {
        try { this.ws.send('PONG :tmi.twitch.tv'); } catch (e) { /* socket gone */ }
        continue;
      }
      if (line.includes('PRIVMSG')) {
        const msg = this.parsePrivmsg(line);
        if (msg) this.onMessage(msg);
        continue;
      }
      if (line.includes('RECONNECT')) {
        try { this.ws.close(); } catch (e) { /* ignore */ }
        this.onStatus('reconnecting');
      }
      if (line.includes('Login authentication failed') || line.includes('Improperly formatted auth')) {
        this.onStatus('authfailed', this.token ? 'bad token — check your OAuth token' : 'anonymous login rejected');
      }
    }
  }

  parsePrivmsg(line) {
    const tagsPart = line.startsWith('@') ? line.slice(1, line.indexOf(' ')) : '';
    const rest = line.startsWith('@') ? line.slice(line.indexOf(' ') + 1) : line;
    const tags = {};
    if (tagsPart) {
      for (const kv of tagsPart.split(';')) {
        const i = kv.indexOf('=');
        if (i > 0) tags[kv.slice(0, i)] = kv.slice(i + 1);
      }
    }
    // :nick!nick@nick.tmi.twitch.tv PRIVMSG #chan :text
    const m = rest.match(/^:([^!]+)![^ ]+@[^ ]+ PRIVMSG #([^ ]+) :([\s\S]*)$/);
    if (!m) return null;
    const user = tags['display-name'] ? decodeTag(tags['display-name']) : m[1];
    let color = tags.color || '';
    if (!/^#[0-9a-f]{6}$/i.test(color)) color = '';
    return {
      user,
      channel: m[2],
      text: decodeTag(m[3]),
      color,
      badges: tags.badges || '',
      mod: tags.mod === '1',
      subscriber: tags.subscriber === '1',
      bits: parseInt(tags.bits || '0', 10) || 0,
      id: tags.id || '',
      at: Date.now(),
    };
  }
}

function decodeTag(s) {
  return s
    .replace(/\\s/g, ' ')
    .replace(/\\:/g, ';')
    .replace(/\\r/g, '\r')
    .replace(/\\n/g, '\n')
    .replace(/\\\\/g, '\\');
}
