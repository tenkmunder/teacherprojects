/* Room transport over free public relays, plus message encryption. */
(function (root) {
  'use strict';

  const RELAYS = [
    { kind: 'mqtt', url: 'wss://broker.emqx.io:8084/mqtt' },
    { kind: 'mqtt', url: 'wss://broker.hivemq.com:8884/mqtt' },
    { kind: 'nostr', url: 'wss://relay.primal.net' },
    { kind: 'nostr', url: 'wss://nos.lol' },
    { kind: 'nostr', url: 'wss://relay.nostr.com' },
  ];
  const NOSTR_KIND = 25050;
  const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const CODE_LENGTH = 5;
  const MAX_MESSAGE = 32000;

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function b64(bytes) {
    bytes = new Uint8Array(bytes);
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }
  function unb64(str) {
    const s = atob(str);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function hex(bytes) {
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  function randomId(n = 12) {
    return hex(crypto.getRandomValues(new Uint8Array(n)));
  }
  async function sha256(str) {
    return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(str)));
  }

  function makeCode() {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[root.LiarsDice.randomInt(CODE_ALPHABET.length)];
    return code;
  }
  function cleanCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
  }
  function validCode(code) {
    return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c));
  }

  /* ---------- crypto ---------- */

  async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
    const out = new Uint8Array(12 + ct.length);
    out.set(iv);
    out.set(ct, 12);
    return b64(out);
  }
  async function open(key, str) {
    const bytes = unb64(str);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
    return JSON.parse(dec.decode(pt));
  }

  const ECDH = { name: 'ECDH', namedCurve: 'P-256' };

  async function makeIdentity() {
    const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveKey']);
    const pub = b64(await crypto.subtle.exportKey('raw', pair.publicKey));
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    return { pub, jwk, id: await idFor(pub) };
  }
  async function idFor(pub) {
    return hex(await sha256('liars-dice-id:' + pub)).slice(0, 16);
  }
  function keyring(identity) {
    const priv = crypto.subtle.importKey('jwk', identity.jwk, ECDH, false, ['deriveKey']);
    const cache = new Map();
    return function keyFor(pub) {
      if (!cache.has(pub)) {
        if (cache.size > 64) cache.clear();
        const p = (async () => {
          const other = await crypto.subtle.importKey('raw', unb64(pub), ECDH, false, []);
          return crypto.subtle.deriveKey({ name: 'ECDH', public: other }, await priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        })();
        p.catch(() => cache.delete(pub));
        cache.set(pub, p);
      }
      return cache.get(pub);
    };
  }

  /* ---------- MQTT 3.1.1 ---------- */

  function mqttStr(s) {
    const b = enc.encode(s);
    return [b.length >> 8, b.length & 255, ...b];
  }
  function mqttPacket(type, body) {
    const len = [];
    let n = body.length;
    do {
      let d = n % 128;
      n = Math.floor(n / 128);
      if (n > 0) d |= 128;
      len.push(d);
    } while (n > 0);
    const out = new Uint8Array(1 + len.length + body.length);
    out[0] = type;
    out.set(len, 1);
    out.set(body, 1 + len.length);
    return out;
  }

  function mqttRelay(url, topic, h) {
    const ws = new WebSocket(url, ['mqtt']);
    ws.binaryType = 'arraybuffer';
    const t = mqttStr('liarsdice/v1/' + topic);
    let buf = new Uint8Array(0);
    let ping = 0;
    ws.onopen = () => {
      ws.send(mqttPacket(0x10, [...mqttStr('MQTT'), 4, 2, 0, 45, ...mqttStr('ld' + randomId(8))]));
    };
    ws.onmessage = (e) => {
      const chunk = new Uint8Array(e.data);
      const joined = new Uint8Array(buf.length + chunk.length);
      joined.set(buf);
      joined.set(chunk, buf.length);
      buf = joined;
      for (;;) {
        if (buf.length < 2) break;
        let len = 0, mul = 1, i = 1, d;
        do {
          if (i >= buf.length) return;
          d = buf[i++];
          len += (d & 127) * mul;
          mul *= 128;
        } while (d & 128 && i < 5);
        if (buf.length < i + len) break;
        const type = buf[0] >> 4;
        const flags = buf[0] & 15;
        const body = buf.subarray(i, i + len);
        buf = buf.slice(i + len);
        if (type === 2) {
          if (body[1] !== 0) { ws.close(); return; }
          ws.send(mqttPacket(0x82, [0, 1, ...t, 0]));
        } else if (type === 9) {
          if (body[2] === 0x80) { ws.close(); return; }
          ping = setInterval(() => { if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); }, 20000);
          h.ready();
        } else if (type === 3) {
          const tl = (body[0] << 8) | body[1];
          const start = 2 + tl + ((flags >> 1) & 3 ? 2 : 0);
          h.message(dec.decode(body.subarray(start)));
        }
      }
    };
    ws.onclose = () => { clearInterval(ping); h.closed(); };
    ws.onerror = () => {};
    return {
      send(text) { ws.send(mqttPacket(0x30, [...t, ...enc.encode(text)])); },
      close() { clearInterval(ping); ws.onclose = null; try { ws.close(); } catch (_) {} },
    };
  }

  /* ---------- Nostr ---------- */

  let signer = null;
  function nostrRelay(url, topic, h) {
    if (!signer) signer = root.NostrSign();
    const ws = new WebSocket(url);
    let rejects = 0;
    ws.onopen = () => {
      ws.send(JSON.stringify(['REQ', 'ld', { kinds: [NOSTR_KIND], '#x': [topic], since: Math.floor(Date.now() / 1000) - 30, limit: 0 }]));
      h.ready();
    };
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m[0] === 'EVENT' && m[2] && typeof m[2].content === 'string') h.message(m[2].content);
      else if (m[0] === 'OK') {
        rejects = m[2] ? 0 : rejects + 1;
        if (rejects > 8) ws.close();
      } else if (m[0] === 'CLOSED') ws.close();
    };
    ws.onclose = () => h.closed();
    ws.onerror = () => {};
    return {
      send(text) { ws.send(JSON.stringify(['EVENT', signer(NOSTR_KIND, [['x', topic]], text)])); },
      close() { ws.onclose = null; try { ws.close(); } catch (_) {} },
    };
  }

  /* ---------- room channel ---------- */

  async function connect(code, { onMessage, onStatus }) {
    const topic = hex(await sha256('liars-dice-topic-v1:' + code)).slice(0, 32);
    const roomKey = await crypto.subtle.importKey('raw', await sha256('liars-dice-room-v1:' + code), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const seen = new Set();
    const me = randomId(6);
    let closed = false;
    let inbox = Promise.resolve();
    let outbox = Promise.resolve();

    const relays = RELAYS.map((r) => ({ ...r, conn: null, up: false, tries: 0, timer: 0 }));
    const upCount = () => relays.filter((r) => r.up).length;
    const status = () => { if (!closed && onStatus) onStatus(upCount(), relays.length); };

    function receive(text) {
      if (closed || text.length > MAX_MESSAGE) return;
      const dot = text.indexOf('.');
      if (dot < 1) return;
      const id = text.slice(0, dot);
      if (id.startsWith(me) || seen.has(id)) return;
      seen.add(id);
      if (seen.size > 2000) seen.delete(seen.values().next().value);
      inbox = inbox.then(async () => {
        let msg;
        try { msg = await open(roomKey, text.slice(dot + 1)); } catch (_) { return; }
        if (!closed && msg && typeof msg === 'object') await onMessage(msg);
      }).catch((err) => console.warn('Dropped message', err));
    }

    function start(r) {
      if (closed) return;
      const timeout = setTimeout(() => { if (!r.up && r.conn) { r.conn.close(); drop(); } }, 10000);
      function drop() {
        clearTimeout(timeout);
        r.up = false;
        r.conn = null;
        status();
        if (closed) return;
        r.tries += 1;
        r.timer = setTimeout(() => start(r), Math.min(30000, 1000 * 2 ** Math.min(r.tries, 5)) + Math.random() * 500);
      }
      const make = r.kind === 'mqtt' ? mqttRelay : nostrRelay;
      try {
        r.conn = make(r.url, topic, {
          ready() { clearTimeout(timeout); r.up = true; r.tries = 0; status(); },
          message: receive,
          closed: drop,
        });
      } catch (_) { drop(); }
    }
    relays.forEach(start);

    function wake() {
      for (const r of relays) {
        if (!r.conn && !closed) { clearTimeout(r.timer); r.tries = 0; start(r); }
      }
    }
    window.addEventListener('online', wake);

    return {
      send(msg) {
        outbox = outbox.then(async () => {
          if (closed) return;
          const text = me + randomId(6) + '.' + (await seal(roomKey, msg));
          for (const r of relays) {
            if (r.up) { try { r.conn.send(text); } catch (_) {} }
          }
        }).catch((err) => console.warn('Send failed', err));
        return outbox;
      },
      upCount,
      wake,
      close() {
        closed = true;
        window.removeEventListener('online', wake);
        for (const r of relays) { clearTimeout(r.timer); if (r.conn) r.conn.close(); }
      },
    };
  }

  root.LiarsNet = { RELAYS, CODE_LENGTH, makeCode, cleanCode, validCode, randomId, seal, open, makeIdentity, idFor, keyring, sha256, hex, connect };
})(window);
