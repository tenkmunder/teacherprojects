/* Host and player sessions. The host's browser runs the game. */
(function (root) {
  'use strict';

  const G = root.LiarsDice;
  const N = root.LiarsNet;

  const BEAT_MS = 6000;
  const PING_MS = 7000;
  const OFFLINE_MS = 25000;
  const HOST_GONE_MS = 20000;
  const STORE = 'liarsDice.session.v1';
  const TAB = 'liarsDice.tab.v1';

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const hashView = async (view) => N.hex(await N.sha256(JSON.stringify(view))).slice(0, 24);

  function save(data) {
    const text = JSON.stringify({ ...data, savedAt: Date.now() });
    try { sessionStorage.setItem(TAB, text); } catch (_) {}
    try { localStorage.setItem(STORE, text); } catch (_) {}
  }
  function load(storage, key) {
    try {
      const d = JSON.parse(storage.getItem(key));
      if (d && d.code && d.identity && Date.now() - d.savedAt < 6 * 3600 * 1000) return d;
    } catch (_) {}
    return null;
  }
  const savedTab = () => load(sessionStorage, TAB);
  const savedLast = () => load(localStorage, STORE);
  function forget(code) {
    try { sessionStorage.removeItem(TAB); } catch (_) {}
    const last = savedLast();
    if (last && (!code || last.code === code)) { try { localStorage.removeItem(STORE); } catch (_) {} }
  }

  async function waitForRelay(ch, ms = 12000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (ch.upCount() > 0) return true;
      await sleep(100);
    }
    return false;
  }
  const NO_NETWORK = 'Could not reach the game connection servers. Check your internet, or ask whether this network blocks them.';

  class Base {
    constructor(ui) {
      this.ui = ui;
      this.closed = false;
      this.timers = [];
      this.relays = 0;
      this.onVisible = () => { if (document.visibilityState === 'visible') this.wake(); };
      document.addEventListener('visibilitychange', this.onVisible);
      window.addEventListener('online', this.onWakeNet = () => this.wake());
    }
    every(ms, fn) { this.timers.push(setInterval(fn, ms)); }
    async open(code) {
      this.code = code;
      this.ch = await N.connect(code, {
        onMessage: (m) => (this.closed ? null : this.receive(m)),
        onStatus: (n) => {
          const grew = n > this.relays;
          this.relays = n;
          this.ui.status();
          if (grew && this.relayUp) this.relayUp();
        },
      });
      if (this.closed) this.ch.close();
    }
    shutdown() {
      this.closed = true;
      this.timers.forEach(clearInterval);
      document.removeEventListener('visibilitychange', this.onVisible);
      window.removeEventListener('online', this.onWakeNet);
      if (this.ch) { const ch = this.ch; setTimeout(() => ch.close(), 300); }
      if (this.finishJoin) this.finishJoin({ ok: false, error: '' });
    }
    wake() {}
  }

  /* ---------------- Host ---------------- */

  class Host extends Base {
    get isHost() { return true; }

    async create(name) {
      this.identity = await N.makeIdentity();
      this.keys = N.keyring(this.identity);
      this.g = G.createGame(this.identity.id, name, this.identity.pub);
      for (let attempt = 0; attempt < 3; attempt++) {
        this.occupied = false;
        this.probing = true;
        await this.open(N.makeCode());
        if (this.closed) return;
        if (!(await waitForRelay(this.ch))) throw new Error(NO_NETWORK);
        await sleep(400);
        this.ch.send({ t: 'hello', pub: this.identity.pub });
        await sleep(1200);
        if (this.closed) return;
        this.probing = false;
        if (!this.occupied) break;
        this.ch.close();
        if (attempt === 2) throw new Error('Could not find a free room code. Try again.');
      }
      this.seq = 0;
      this.begin();
    }

    async resume(saved) {
      this.identity = saved.identity;
      this.keys = N.keyring(this.identity);
      this.g = saved.game;
      this.seq = saved.seq || 0;
      const now = Date.now();
      if (this.g.deadline) this.g.deadline = Math.max(this.g.deadline, now + 5000);
      await this.open(saved.code);
      if (this.closed) return;
      this.begin();
    }

    begin() {
      this.seen = new Map();
      this.acks = new Map();
      this.removed = new Set();
      const now = Date.now();
      for (const p of this.g.players) this.seen.set(p.id, now);
      this.every(1000, () => this.tick());
      this.lastBeat = 0;
      this.publish();
    }

    relayUp() {
      if (!this.seen || this.upTimer) return;
      this.upTimer = setTimeout(() => { this.upTimer = 0; this.publish(); }, 500);
    }

    wake() {
      if (!this.seen) return;
      this.ch.wake();
      this.publish();
    }

    tick() {
      if (this.closed) return;
      const now = Date.now();
      const g = this.g;
      let changed = false;
      for (const p of g.players) {
        if (p.id === this.identity.id) continue;
        const quiet = now - (this.seen.get(p.id) || 0);
        if (p.connected && quiet > OFFLINE_MS) {
          p.connected = false;
          changed = true;
        } else if (!p.connected && g.phase === 'lobby' && quiet > 120000) {
          G.removePlayer(g, p.id);
          changed = true;
        }
      }
      if (g.deadline && now >= g.deadline) {
        if (g.phase === 'bidding') G.autoMove(g, now);
        else if (g.phase === 'reveal') G.nextRound(g, now);
        changed = true;
      }
      if (changed) this.publish();
      else if (now - this.lastBeat >= BEAT_MS) {
        this.lastBeat = now;
        this.ch.send({ t: 'beat', pub: this.identity.pub, seq: this.seq });
      }
    }

    publish() {
      if (this.closed) return;
      this.seq += 1;
      const seq = this.seq;
      const view = G.publicView(this.g);
      save({ role: 'host', code: this.code, identity: this.identity, game: this.g, seq });
      this.view = view;
      this.dice = G.privateDice(this.g, this.identity.id);
      this.viewAt = Date.now();
      this.ui.render();
      this.lastBeat = Date.now();
      const others = this.g.players.filter((p) => p.id !== this.identity.id).map((p) => {
        const a = this.acks.get(p.id) || {};
        return { id: p.id, pub: p.pub, dice: G.privateDice(this.g, p.id), ack: a.ack || 0, err: a.err || '' };
      });
      this.sending = (this.sending || Promise.resolve()).then(async () => {
        if (this.closed || seq !== this.seq) return;
        const h = await hashView(view);
        const boxes = {};
        for (const o of others) {
          boxes[o.id] = await N.seal(await this.keys(o.pub), { seq, h, dice: o.dice, ack: o.ack, err: o.err });
        }
        if (!this.closed) await this.ch.send({ t: 'state', pub: this.identity.pub, seq, view, boxes });
      }).catch((e) => console.warn(e));
    }

    async deny(id, pub, reason, final) {
      const box = await N.seal(await this.keys(pub), { reason, final: !!final });
      this.ch.send({ t: 'deny', pub: this.identity.pub, to: id, box });
    }

    async receive(m) {
      if (this.probing) {
        if ((m.t === 'state' || m.t === 'beat') && m.pub !== this.identity.pub) this.occupied = true;
        return;
      }
      if (!this.seen) return;
      if (m.t === 'hello') {
        const now = Date.now();
        if (now - (this.lastHello || 0) > 300) { this.lastHello = now; this.publish(); }
        else if (!this.helloTimer) this.helloTimer = setTimeout(() => { this.helloTimer = 0; this.publish(); }, 350);
        return;
      }
      if (m.t !== 'cmd' || typeof m.pub !== 'string' || typeof m.box !== 'string' || m.pub.length > 120) return;
      let c;
      try { c = await N.open(await this.keys(m.pub), m.box); } catch (_) { return; }
      if (this.closed || !c || c.code !== this.code) return;
      const id = await N.idFor(m.pub);
      if (this.removed.has(id)) { await this.deny(id, m.pub, 'The host removed you from this room.', true); return; }
      let p = G.find(this.g, id);

      if (c.op === 'join') {
        const r = G.addPlayer(this.g, id, c.name, m.pub);
        if (!r.ok) { await this.deny(id, m.pub, r.error, true); return; }
        this.seen.set(id, Date.now());
        const prev = this.acks.get(id);
        if (!prev || c.a > prev.ack) this.acks.set(id, { ack: c.a, err: '' });
        this.publish();
        return;
      }
      if (!p) {
        if (c.op === 'leave') return;
        await this.deny(id, m.pub, 'You are no longer in this room.', this.g.phase !== 'lobby');
        return;
      }

      this.seen.set(id, Date.now());
      const wasOff = !p.connected;
      p.connected = true;

      if (c.op === 'ping') {
        if (wasOff || c.seq !== this.seq) this.publish();
        return;
      }
      if (c.op === 'leave') {
        G.removePlayer(this.g, id);
        this.acks.delete(id);
        this.publish();
        return;
      }
      const prev = this.acks.get(id) || { ack: 0 };
      if (!(c.a > prev.ack)) { this.publish(); return; }
      let r = { ok: false, error: 'Unknown action.' };
      if (c.turnNo !== this.g.turnNo) r = { ok: false, error: 'That turn has already passed.' };
      else if (c.op === 'bid') r = G.placeBid(this.g, id, c.qty, c.face);
      else if (c.op === 'liar') r = G.callLiar(this.g, id);
      this.acks.set(id, { ack: c.a, err: r.ok ? '' : r.error });
      this.publish();
    }

    act(op, args = {}) {
      const g = this.g;
      const me = this.identity.id;
      let r = { ok: true };
      if (op === 'bid') r = G.placeBid(g, me, args.qty, args.face);
      else if (op === 'liar') r = G.callLiar(g, me);
      else if (op === 'start') r = G.startGame(g);
      else if (op === 'next') r = G.nextRound(g);
      else if (op === 'lobby') G.toLobby(g);
      else if (op === 'skip') r = G.autoMove(g);
      else if (op === 'settings') {
        if (g.phase === 'lobby') g.settings = G.cleanSettings({ ...g.settings, ...args });
        else if ('locked' in args) g.settings.locked = args.locked === true;
      } else if (op === 'watch') {
        if (!G.setWatching(g, me, args.on)) r = { ok: false, error: 'There is no free seat.' };
      } else if (op === 'kick') {
        const p = G.find(g, args.id);
        if (p && p.id !== me) {
          this.removed.add(p.id);
          G.removePlayer(g, p.id);
          this.deny(p.id, p.pub, 'The host removed you from this room.', true).catch(() => {});
        }
      }
      if (!r.ok) this.ui.toast(r.error);
      this.publish();
    }

    async leave() {
      const boxes = {};
      for (const p of this.g.players) {
        if (p.id !== this.identity.id) boxes[p.id] = await N.seal(await this.keys(p.pub), { bye: true });
      }
      await this.ch.send({ t: 'bye', pub: this.identity.pub, boxes });
      forget(this.code);
      this.shutdown();
    }
  }

  /* ---------------- Player ---------------- */

  class Player extends Base {
    get isHost() { return false; }

    async join(code, name, saved) {
      this.identity = saved ? saved.identity : await N.makeIdentity();
      this.keys = N.keyring(this.identity);
      this.name = name;
      this.hostPub = saved ? saved.hostPub : null;
      this.seq = 0;
      this.counter = Date.now();
      this.lastHost = Date.now();
      this.resuming = !!saved;
      await this.open(code);
      if (this.closed) return;
      if (!(await waitForRelay(this.ch))) throw new Error(NO_NETWORK);
      if (this.closed) return;

      const result = await new Promise((resolve) => {
        this.joinDone = resolve;
        const end = Date.now() + 12000;
        const loop = async () => {
          if (this.closed || !this.joinDone) return;
          if (Date.now() > end) { this.finishJoin({ ok: false, error: 'No room found with that code. Check the code and make sure the host still has the game open.' }); return; }
          if (this.hostPub) this.command('join', { name: this.name });
          else this.ch.send({ t: 'hello', pub: this.identity.pub });
          setTimeout(loop, 1500);
        };
        loop();
      });
      if (!result.ok) throw new Error(result.error);
      this.every(1000, () => this.tick());
      this.lastPing = Date.now();
    }

    finishJoin(r) {
      const f = this.joinDone;
      this.joinDone = null;
      if (f) f(r);
    }

    async command(op, args = {}) {
      const a = op === 'ping' || op === 'leave' ? 0 : ++this.counter;
      const c = { code: this.code, a, op, ...args };
      const box = await N.seal(await this.keys(this.hostPub), c);
      const msg = { t: 'cmd', pub: this.identity.pub, box };
      if (op === 'bid' || op === 'liar') this.pending = { a, msg, at: Date.now(), tries: 0 };
      if (!this.closed) await this.ch.send(msg);
    }

    async receive(m) {
      if (typeof m.pub !== 'string' || !['state', 'beat', 'deny', 'bye'].includes(m.t)) return;
      if (!this.hostPub) {
        if (m.t !== 'state' && m.t !== 'beat') return;
        this.hostPub = m.pub;
        if (this.joinDone) this.command('join', { name: this.name });
        return;
      }
      if (m.pub !== this.hostPub) return;
      const me = this.identity.id;

      if (m.t === 'beat') {
        this.lastHost = Date.now();
        if (this.view && m.seq > this.seq) this.ping();
        return;
      }
      if (m.t === 'deny') {
        if (m.to !== me) return;
        let d;
        try { d = await N.open(await this.keys(this.hostPub), m.box); } catch (_) { return; }
        if (this.joinDone) this.finishJoin({ ok: false, error: d.reason });
        else if (d.final && this.view) this.end(d.reason);
        else if (this.view) this.command('join', { name: this.name });
        return;
      }
      if (m.t === 'bye') {
        const box = m.boxes && m.boxes[me];
        if (!box) return;
        try { await N.open(await this.keys(this.hostPub), box); } catch (_) { return; }
        if (this.joinDone) this.finishJoin({ ok: false, error: 'The host closed this room.' });
        else this.end('The host closed this room.');
        return;
      }
      // state
      const box = m.boxes && m.boxes[me];
      if (!box) return;
      let mine;
      try { mine = await N.open(await this.keys(this.hostPub), box); } catch (_) { return; }
      if (mine.seq !== m.seq || mine.h !== (await hashView(m.view))) return;
      if (this.closed) return;
      this.lastHost = Date.now();
      if (m.seq <= this.seq) return;
      this.seq = m.seq;
      const first = !this.view;
      this.view = m.view;
      this.viewAt = Date.now();
      this.dice = Array.isArray(mine.dice) ? mine.dice : [];
      if (this.pending && mine.ack >= this.pending.a) {
        this.pending = null;
        if (mine.err) this.ui.toast(mine.err);
      }
      if (first) {
        const self = this.view.players.find((p) => p.id === me);
        if (self) this.name = self.name;
        save({ role: 'player', code: this.code, identity: this.identity, hostPub: this.hostPub, name: this.name });
        this.finishJoin({ ok: true });
      }
      this.ui.render();
    }

    ping() {
      this.lastPing = Date.now();
      this.command('ping', { seq: this.seq });
    }

    relayUp() {
      if (this.view && !this.closed && Date.now() - this.lastPing > 1000) this.ping();
    }

    wake() {
      if (!this.view || this.closed) return;
      this.ch.wake();
      this.ping();
    }

    get hostAway() { return Date.now() - this.lastHost > HOST_GONE_MS; }

    tick() {
      if (this.closed) return;
      const now = Date.now();
      if (this.pending && now - this.pending.at > 1800) {
        this.pending.at = now;
        this.pending.tries += 1;
        if (this.pending.tries > 6) {
          this.pending = null;
          this.ui.toast('The host did not answer. Try again.');
          this.ui.render();
        } else this.ch.send(this.pending.msg);
      }
      if (now - this.lastPing > (this.hostAway ? 3000 : PING_MS)) this.ping();
      const away = this.hostAway;
      if (away !== this.wasAway) { this.wasAway = away; this.ui.render(); }
    }

    act(op, args = {}) {
      if (this.pending || !this.view) return;
      this.pending = { a: Infinity, at: Date.now() + 60000, tries: 0 };
      this.command(op, { ...args, turnNo: this.view.turnNo }).catch(() => { this.pending = null; });
      this.ui.render();
    }

    end(reason) {
      forget(this.code);
      this.shutdown();
      this.ui.ended(reason);
    }

    async leave() {
      if (this.view && this.hostPub) await this.command('leave');
      forget(this.code);
      this.shutdown();
    }
  }

  root.LiarsSession = { Host, Player, savedTab, savedLast, forget };
})(window);
