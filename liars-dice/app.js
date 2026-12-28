(function () {
  'use strict';

  const G = window.LiarsDice;
  const N = window.LiarsNet;
  const S = window.LiarsSession;

  const $ = (id) => document.getElementById(id);
  const app = $('app');

  let session = null;
  let busy = '';
  let homeError = '';
  let pick = { turnNo: -1, qty: 1, face: 1 };
  let hideDice = false;
  let lastTurnKey = '';
  let soundOn = localStorage.getItem('liarsDice.sound') !== 'off';
  let audio = null;

  const params = new URLSearchParams(location.search);
  const form = {
    name: localStorage.getItem('liarsDice.name') || '',
    code: N.cleanCode(params.get('room') || ''),
  };

  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else if (k === 'text') node.textContent = v;
        else if (v === true) node.setAttribute(k, '');
        else node.setAttribute(k, v);
      }
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      node.append(kid instanceof Node ? kid : String(kid));
    }
    return node;
  }
  const btn = (label, onclick, cls = 'secondary', extra = {}) => el('button', { type: 'button', class: cls, onclick, ...extra }, label);

  const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  function die(face, cls = '') {
    const d = el('span', { class: 'die ' + cls, role: 'img', 'aria-label': face ? `Die showing ${face}` : 'Hidden die' });
    if (!face) { d.classList.add('hidden-die'); return d; }
    for (let i = 0; i < 9; i++) d.append(el('i', { class: PIPS[face].includes(i) ? 'pip' : '' }));
    return d;
  }
  const FACES = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
  const faceWord = (qty, face) => `${qty} ${FACES[face]}${qty === 1 ? '' : face === 6 ? 'es' : 's'}`;
  const diceWord = (n) => `${n} ${n === 1 ? 'die' : 'dice'}`;

  let toastTimer = 0;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
  }

  function confirmBox(title, text, yes) {
    const d = $('confirm');
    $('confirmTitle').textContent = title;
    $('confirmText').textContent = text;
    $('confirmYes').textContent = yes;
    d.showModal();
    return new Promise((resolve) => {
      const done = (v) => { d.onclose = null; if (d.open) d.close(); resolve(v); };
      $('confirmYes').onclick = () => done(true);
      $('confirmNo').onclick = () => done(false);
      d.onclose = () => done(false);
    });
  }

  function chime() {
    if (!soundOn || !audio) return;
    try {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = 660;
      g.gain.setValueAtTime(0.0001, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, audio.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.35);
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + 0.4);
    } catch (_) {}
  }

  /* ---------- session lifecycle ---------- */

  const ui = {
    render,
    status: renderStatus,
    toast,
    ended(reason) {
      session = null;
      busy = '';
      homeError = reason;
      render();
    },
  };

  async function launch(s, label, run) {
    if (session) return;
    if (!window.crypto || !crypto.subtle) {
      homeError = 'This page needs to be opened over https to play online.';
      render();
      return;
    }
    session = s;
    busy = label;
    homeError = '';
    hideDice = false;
    pick.turnNo = -1;
    render();
    try {
      await run();
      if (session !== s) return;
      busy = '';
      if (location.search) history.replaceState(null, '', location.pathname);
      form.code = '';
      render();
    } catch (err) {
      if (session !== s) return;
      s.shutdown();
      session = null;
      busy = '';
      homeError = err.message || 'Something went wrong. Try again.';
      render();
    }
  }

  function checkName() {
    const err = G.nameError(form.name);
    if (err) { homeError = err; render(); $('nameInput').focus(); return null; }
    const name = G.cleanName(form.name);
    form.name = name;
    localStorage.setItem('liarsDice.name', name);
    return name;
  }

  function createRoom() {
    const name = checkName();
    if (!name) return;
    const s = new S.Host(ui);
    launch(s, 'Creating your room…', () => s.create(name));
  }

  function joinRoom() {
    const name = checkName();
    if (!name) return;
    const code = N.cleanCode(form.code);
    if (!N.validCode(code)) {
      homeError = `Enter the ${N.CODE_LENGTH}-character room code.`;
      render();
      $('codeInput').focus();
      return;
    }
    const last = S.savedLast();
    if (last && last.code === code && last.role === 'player' && last.name.toLowerCase() === name.toLowerCase()) { resume(last); return; }
    const s = new S.Player(ui);
    launch(s, `Joining room ${code}…`, () => s.join(code, name));
  }

  function resume(saved) {
    if (saved.role === 'host') {
      const s = new S.Host(ui);
      launch(s, `Reopening room ${saved.code}…`, () => s.resume(saved));
    } else {
      const s = new S.Player(ui);
      launch(s, `Rejoining room ${saved.code}…`, async () => {
        try { await s.join(saved.code, saved.name, saved); } catch (err) {
          if (err.message && !err.message.startsWith('Could not reach')) S.forget(saved.code);
          throw err;
        }
      });
    }
  }

  async function leaveRoom() {
    const s = session;
    if (!s) return;
    const ok = s.isHost
      ? await confirmBox('Close this room?', 'You are the host. Leaving ends the game for everyone in the room.', 'Close room')
      : await confirmBox('Leave this room?', s.view && (s.view.phase === 'bidding' || s.view.phase === 'reveal')
        ? 'You will be taken out of this game and cannot rejoin until it ends.'
        : 'You can join again with the room code while the lobby is open.', 'Leave');
    if (!ok || session !== s) return;
    session = null;
    busy = '';
    homeError = '';
    render();
    await s.leave();
  }

  /* ---------- rendering ---------- */

  function renderStatus() {
    const c = $('conn');
    if (!session || !session.view) { c.hidden = true; return; }
    c.hidden = false;
    const up = session.relays > 0;
    c.className = 'conn ' + (up ? 'ok' : 'bad');
    c.textContent = up ? 'Connected' : 'Reconnecting…';
  }

  function render() {
    const inRoom = session && session.view && !busy;
    $('leaveBtn').hidden = !inRoom;
    $('leaveBtn').textContent = session && session.isHost ? 'Close room' : 'Leave room';
    renderStatus();
    if (!inRoom) {
      document.title = "Liar's Dice";
      app.replaceChildren(busy ? busyView() : homeView());
      return;
    }
    const v = session.view;
    const me = session.identity.id;
    const myTurn = v.phase === 'bidding' && v.turn === me;
    document.title = myTurn ? "Your turn! · Liar's Dice" : "Liar's Dice";
    const key = `${session.code}:${v.gameNo}:${v.turnNo}`;
    if (myTurn && key !== lastTurnKey) chime();
    lastTurnKey = key;

    const focusId = document.activeElement && document.activeElement.id;
    const page = v.phase === 'lobby' ? lobbyView(v, me) : gameView(v, me);
    const banner = !session.isHost && session.hostAway
      ? el('div', { class: 'banner', role: 'alert' },
        el('span', null, 'Lost contact with the host. Waiting for them to come back…'),
        btn('Leave', () => {
          const s = session;
          session = null;
          S.forget(s.code);
          s.shutdown();
          render();
        }, 'secondary'))
      : null;
    app.replaceChildren(...(banner ? [banner, page] : [page]));
    if (focusId) { const f = $(focusId); if (f && !f.disabled) f.focus({ preventScroll: true }); }
    tickClock();
  }

  function busyView() {
    return el('section', { class: 'card center busy' },
      el('div', { class: 'spinner', 'aria-hidden': 'true' }),
      el('p', { role: 'status' }, busy),
      btn('Cancel', () => {
        const s = session;
        session = null;
        busy = '';
        if (s) s.shutdown();
        render();
      }));
  }

  function homeView() {
    const last = S.savedLast();
    const nameInput = el('input', {
      id: 'nameInput', maxlength: G.MAX_NAME, autocomplete: 'off', placeholder: 'Your name', value: form.name,
      oninput: (e) => { form.name = e.target.value; },
    });
    const codeInput = el('input', {
      id: 'codeInput', class: 'code-input', maxlength: N.CODE_LENGTH, autocomplete: 'off', autocapitalize: 'characters',
      spellcheck: 'false', placeholder: 'ABCDE', value: form.code,
      oninput: (e) => { form.code = N.cleanCode(e.target.value); e.target.value = form.code; },
    });
    return el('div', { class: 'home' },
      el('div', { class: 'hero' },
        el('div', { class: 'hero-dice', 'aria-hidden': 'true' }, die(5), die(3), die(6)),
        el('h1', null, "Liar's Dice"),
        el('p', { class: 'muted' }, 'A bluffing and probability game for 2 to 8 players. Each player joins from their own device.')),
      last && el('section', { class: 'card resume' },
        el('div', null,
          el('strong', null, `Room ${last.code}`),
          el('p', { class: 'muted' }, last.role === 'host' ? 'You were hosting this room.' : `You were playing as ${last.name}.`)),
        el('div', { class: 'row' },
          btn(last.role === 'host' ? 'Reopen room' : 'Rejoin', () => resume(last), 'primary', { id: 'resumeBtn' }),
          btn('Dismiss', () => { S.forget(last.code); render(); }, 'ghost'))),
      el('section', { class: 'card' },
        el('label', { for: 'nameInput' }, 'Your name'),
        nameInput,
        homeError && el('p', { class: 'error', role: 'alert', id: 'homeError' }, homeError),
        el('div', { class: 'split' },
          el('form', { class: 'choice', onsubmit: (e) => { e.preventDefault(); joinRoom(); } },
            el('h2', null, 'Join a room'),
            el('label', { for: 'codeInput' }, 'Room code'),
            codeInput,
            el('button', { type: 'submit', class: 'primary', id: 'joinBtn' }, 'Join room')),
          el('form', { class: 'choice', onsubmit: (e) => { e.preventDefault(); createRoom(); } },
            el('h2', null, 'Host a room'),
            el('p', { class: 'muted' }, 'Get a room code to share with your group. Keep this tab open while you play.'),
            el('button', { type: 'submit', class: 'primary alt', id: 'createBtn' }, 'Create room')))));
  }

  function roomChip() {
    const code = session.code;
    return el('div', { class: 'room-chip' },
      el('span', { class: 'muted' }, 'Room'),
      el('strong', { id: 'roomCode' }, code),
      btn('Copy link', async () => {
        const url = new URL(location.href);
        url.search = '?room=' + code;
        url.hash = '';
        try { await navigator.clipboard.writeText(url.href); toast('Invite link copied.'); }
        catch (_) { toast(`Share room code ${code}.`); }
      }, 'ghost small', { id: 'copyBtn' }));
  }

  function avatar(p, i) {
    return el('span', { class: 'avatar c' + (i % 8), 'aria-hidden': 'true' }, p.name.slice(0, 1).toUpperCase());
  }

  function kickBtn(p) {
    return btn('Remove', async () => {
      if (await confirmBox(`Remove ${p.name}?`, 'They will be taken out of this room.', 'Remove')) session && session.act('kick', { id: p.id });
    }, 'ghost small', { 'aria-label': `Remove ${p.name}` });
  }

  function lobbyView(v, me) {
    const host = session.isHost;
    const s = v.settings;
    const players = v.players.filter((p) => !p.watching);
    const self = v.players.find((p) => p.id === me);
    const set = (k, val) => session.act('settings', { [k]: val });

    const select = (id, label, k, options) => el('div', { class: 'setting' },
      el('label', { for: id }, label),
      host
        ? el('select', { id, onchange: (e) => set(k, Number(e.target.value)) },
          options.map(([val, text]) => el('option', { value: val, selected: s[k] === val }, text)))
        : el('span', { class: 'value' }, options.find(([val]) => val === s[k])[1]));
    const toggle = (id, label, k, hint) => el('div', { class: 'setting' },
      el('label', { for: id }, label, hint && el('small', { class: 'muted' }, hint)),
      host
        ? el('input', { type: 'checkbox', id, checked: s[k], onchange: (e) => set(k, e.target.checked) })
        : el('span', { class: 'value' }, s[k] ? 'On' : 'Off'));

    return el('div', { class: 'lobby' },
      el('section', { class: 'card code-card' },
        el('p', { class: 'eyebrow' }, 'Room code'),
        el('div', { class: 'big-code', id: 'roomCode' }, session.code),
        el('p', { class: 'muted' }, 'Other players open this page and enter the code.'),
        btn('Copy invite link', async () => {
          const url = new URL(location.href);
          url.search = '?room=' + session.code;
          try { await navigator.clipboard.writeText(url.href); toast('Invite link copied.'); }
          catch (_) { toast(`Share room code ${session.code}.`); }
        }, 'secondary', { id: 'copyBtn' })),
      el('section', { class: 'card' },
        el('h2', null, `Players (${players.length}/${G.MAX_PLAYERS})`),
        el('ul', { class: 'plist', id: 'playerList' }, v.players.map((p, i) => el('li', { class: p.connected ? '' : 'offline' },
          avatar(p, i),
          el('span', { class: 'pname' }, p.name, p.id === me && el('span', { class: 'muted' }, ' (you)')),
          p.id === v.hostId && el('span', { class: 'tag' }, 'Host'),
          p.watching && el('span', { class: 'tag' }, 'Watching'),
          !p.connected && el('span', { class: 'tag warn' }, 'Offline'),
          host && p.id !== me && kickBtn(p)))),
        host && el('label', { class: 'check' },
          el('input', { type: 'checkbox', id: 'watchToggle', checked: self.watching, onchange: (e) => session.act('watch', { on: e.target.checked }) }),
          'I will watch instead of playing'),
        host
          ? btn('Start game', () => session.act('start'), 'primary wide', { id: 'startBtn', disabled: players.length < G.MIN_PLAYERS })
          : el('p', { class: 'waiting' }, 'Waiting for the host to start the game…'),
        host && players.length < G.MIN_PLAYERS && el('p', { class: 'muted center' }, `Waiting for at least ${G.MIN_PLAYERS} players.`)),
      el('section', { class: 'card' },
        el('h2', null, 'Game settings'),
        select('setDice', 'Dice per player', 'dice', [[3, '3 (quick game)'], [4, '4'], [5, '5 (classic)']]),
        select('setTimer', 'Turn timer', 'turnSeconds', [[0, 'Off'], [30, '30 seconds'], [60, '60 seconds'], [90, '90 seconds']]),
        toggle('setWild', 'Wild ones', 'wildOnes', 'Ones count as any face.'),
        toggle('setOdds', 'Show odds', 'showOdds', 'Estimates how likely a bid is.'),
        toggle('setLock', 'Lock room', 'locked', 'Stops new players from joining.')));
  }

  function gameView(v, me) {
    const host = session.isHost;
    const byId = (id) => v.players.find((p) => p.id === id);
    const self = byId(me);
    const live = v.players.filter((p) => !p.watching && !p.out);
    const total = live.reduce((n, p) => n + p.count, 0);
    const pseudo = { settings: v.settings, players: v.players, bid: v.bid };
    const turnP = byId(v.turn);

    const seats = el('ul', { class: 'seats', id: 'seats' }, v.players.map((p, i) => {
      if (p.watching) return null;
      const hand = v.reveal && v.reveal.hands.find((h) => h.id === p.id);
      const diceRow = hand
        ? hand.dice.map((d) => die(d, 'md ' + (G.matches(d, v.reveal.face, v.settings) ? 'match' : 'dim')))
        : p.out ? [] : Array.from({ length: p.count }, () => die(0, 'sm'));
      return el('li', {
        class: ['seat', v.turn === p.id && 'active', p.out && 'out', !p.connected && 'offline', p.id === me && 'me', v.winner === p.id && 'winner'].filter(Boolean).join(' '),
        'data-player': p.name,
      },
        el('div', { class: 'seat-head' },
          avatar(p, i),
          el('span', { class: 'pname' }, p.name),
          p.id === me && el('span', { class: 'tag' }, 'You'),
          !p.connected && el('span', { class: 'tag warn' }, 'Offline')),
        el('div', { class: 'seat-dice' }, diceRow),
        el('div', { class: 'seat-foot' },
          el('span', { class: 'muted' }, p.out ? 'Out' : diceWord(p.count)),
          host && p.id !== me && !p.connected && kickBtn(p)));
    }));

    const watcher = v.players.find((p) => p.watching);
    const header = el('div', { class: 'game-head' },
      roomChip(),
      el('span', { class: 'pill' }, `Round ${v.round}`),
      el('span', { class: 'pill', id: 'totalDice' }, `${diceWord(total)} in play`),
      v.settings.wildOnes && el('span', { class: 'pill' }, 'Wild ones'),
      watcher && el('span', { class: 'pill' }, `${watcher.name} is watching`));

    let center;
    if (v.phase === 'over') center = overView(v, me, host);
    else if (v.phase === 'reveal') center = revealView(v, host);
    else center = biddingView(v, me, pseudo, total, turnP, host);

    const history = el('aside', { class: 'card history' },
      el('h2', null, 'Bids this round'),
      v.history.length
        ? el('ol', null, v.history.slice().reverse().map((b) => el('li', null,
          el('span', { class: 'pname' }, b.name), el('span', { class: 'bidline' }, `${b.qty} ×`, die(b.face, 'xs')))))
        : el('p', { class: 'muted' }, 'No bids yet.'));

    let mine = null;
    if (v.phase === 'bidding') {
      if (self.watching) mine = el('section', { class: 'card mine' }, el('p', { class: 'muted' }, 'You are watching. Everyone’s dice stay hidden until someone calls Liar!'));
      else if (self.out) mine = el('section', { class: 'card mine' }, el('p', { class: 'muted' }, 'You are out of dice. Watch the rest of the game!'));
      else {
        mine = el('section', { class: 'card mine' },
          el('h2', null, 'Your dice'),
          el('div', { class: 'my-dice', id: 'myDice' }, session.dice.map((d) => die(hideDice ? 0 : d, 'lg'))),
          btn(hideDice ? 'Show my dice' : 'Hide my dice', () => { hideDice = !hideDice; render(); }, 'ghost small', { id: 'hideBtn' }));
      }
    }

    return el('div', { class: 'game' },
      header,
      seats,
      el('div', { class: 'table' },
        el('div', { class: 'main-col' }, mine, center),
        history));
  }

  function oddsText(v, total, qty, face, label = 'this bid') {
    if (!v.settings.showOdds) return null;
    const pct = Math.round(G.odds(session.dice, total, qty, face, v.settings) * 100);
    return el('p', { class: 'odds' }, `Chance ${label} is true: about ${pct}%`);
  }

  function biddingView(v, me, pseudo, total, turnP, host) {
    const myTurn = v.turn === me;
    const bidder = v.bid && v.players.find((p) => p.id === v.bid.by);
    const current = v.bid
      ? el('div', { class: 'current-bid', id: 'currentBid' },
        el('span', { class: 'muted' }, `${bidder ? bidder.name : 'Someone'} bids`),
        el('div', { class: 'bid-big' }, el('strong', null, `${v.bid.qty} ×`), die(v.bid.face, 'lg')),
        oddsText(v, total, v.bid.qty, v.bid.face))
      : el('div', { class: 'current-bid', id: 'currentBid' },
        el('span', { class: 'muted' }, 'New round'),
        el('p', { class: 'bid-empty' }, myTurn ? 'Make the opening bid.' : `Waiting for ${turnP.name} to make the opening bid.`));

    const turnLine = el('div', { class: 'turn-line' + (myTurn ? ' mine-turn' : ''), id: 'turnLine', 'aria-live': 'polite' },
      el('span', null, myTurn ? 'Your turn' : `${turnP.name}'s turn`),
      v.remaining > 0 && el('span', { class: 'clock', 'data-clock': '1' }));

    if (!myTurn) {
      return el('section', { class: 'card center-card' },
        turnLine, current,
        !turnP.connected && el('p', { class: 'muted' }, `${turnP.name} is offline.`),
        host && el('div', { class: 'row' },
          btn('Make an auto-move for them', () => session.act('skip'), 'secondary small', { id: 'skipBtn', title: 'Use this if a player is stuck or away' })));
    }

    const low = G.lowestRaise(pseudo);
    if (pick.turnNo !== v.turnNo) {
      pick = low ? { turnNo: v.turnNo, qty: low.qty, face: low.face } : { turnNo: v.turnNo, qty: total, face: 6 };
      if (!v.bid) {
        let best = 0;
        for (let f = G.minFace(v.settings); f <= 6; f++) {
          const n = session.dice.filter((d) => G.matches(d, f, v.settings)).length;
          if (n > best) { best = n; pick.face = f; pick.qty = n; }
        }
      }
    }
    const pending = !!session.pending;
    const err = G.bidError(pseudo, pick.qty, pick.face);
    const lo = G.minFace(v.settings);
    const minQty = v.bid ? v.bid.qty : 1;
    const setQty = (q) => { pick.qty = Math.max(minQty, Math.min(total, q)); render(); };

    const faces = [];
    for (let f = lo; f <= 6; f++) {
      faces.push(el('button', {
        type: 'button', id: 'face' + f, class: 'face' + (pick.face === f ? ' on' : ''), 'aria-pressed': String(pick.face === f),
        'aria-label': `Face ${f}`, onclick: () => { pick.face = f; render(); },
      }, die(f)));
    }

    return el('section', { class: 'card center-card' },
      turnLine, current,
      low && el('div', { class: 'bid-maker' },
        el('div', { class: 'qty' },
          btn('−', () => setQty(pick.qty - 1), 'step', { id: 'qtyDown', 'aria-label': 'Fewer dice', disabled: pick.qty <= minQty }),
          el('output', { id: 'qtyVal', 'aria-live': 'polite' }, pick.qty),
          btn('+', () => setQty(pick.qty + 1), 'step', { id: 'qtyUp', 'aria-label': 'More dice', disabled: pick.qty >= total })),
        el('span', { class: 'times' }, '×'),
        el('div', { class: 'faces', role: 'group', 'aria-label': 'Die face' }, faces)),
      low && (err ? el('p', { class: 'error' }, err) : oddsText(v, total, pick.qty, pick.face, 'your bid')),
      el('div', { class: 'actions' },
        low && btn(pending ? 'Sending…' : `Bid ${faceWord(pick.qty, pick.face)}`, () => session.act('bid', { qty: pick.qty, face: pick.face }), 'primary', { id: 'bidBtn', disabled: !!err || pending }),
        v.bid && btn('Liar!', () => session.act('liar'), 'danger', { id: 'liarBtn', disabled: pending })));
  }

  function revealSummary(v) {
    const r = v.reveal;
    return el('div', { class: 'reveal-summary' },
      el('p', null, el('strong', null, r.callerName), ' called Liar! on ', el('strong', null, r.bidderName), `'s bid of ${faceWord(r.qty, r.face)}.`),
      el('div', { class: 'bid-big' }, el('strong', null, `${r.actual} ×`), die(r.face, 'lg'), el('span', { class: 'muted' }, 'on the table')),
      el('p', { class: 'verdict ' + (r.bidTrue ? 'good' : 'bad') },
        r.bidTrue ? 'The bid was true. ' : 'The bid was a bluff. ',
        r.eliminated ? `${r.loserName} is out of dice!` : `${r.loserName} loses a die.`));
  }

  function revealView(v, host) {
    return el('section', { class: 'card center-card', id: 'reveal' },
      el('div', { class: 'turn-line' }, el('span', null, 'Dice revealed'), el('span', { class: 'clock', 'data-clock': '1', 'data-prefix': 'Next round in ' })),
      revealSummary(v),
      host && btn('Next round', () => session.act('next'), 'primary', { id: 'nextBtn' }));
  }

  function overView(v, me, host) {
    const w = v.players.find((p) => p.id === v.winner);
    const name = w ? w.name : 'Nobody';
    return el('section', { class: 'card center-card over', id: 'gameOver' },
      el('p', { class: 'eyebrow' }, 'Game over'),
      el('h1', null, v.winner === me ? 'You win!' : `${name} wins!`),
      v.reveal && revealSummary(v),
      host
        ? el('div', { class: 'actions' },
          btn('Play again', () => session.act('start'), 'primary', { id: 'againBtn' }),
          btn('Back to lobby', () => session.act('lobby'), 'secondary', { id: 'lobbyBtn' }))
        : el('p', { class: 'waiting' }, 'The host can start another game.'));
  }

  function tickClock() {
    const c = app.querySelector('[data-clock]');
    if (!c || !session || !session.view) return;
    const left = Math.max(0, Math.ceil((session.view.remaining - (Date.now() - session.viewAt)) / 1000));
    c.textContent = (c.dataset.prefix || '') + left + 's';
    c.classList.toggle('low', left <= 10 && !c.dataset.prefix);
  }
  setInterval(tickClock, 500);

  /* ---------- wiring ---------- */

  document.addEventListener('pointerdown', () => {
    if (audio || !soundOn) return;
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {}
  });
  $('rulesBtn').onclick = () => $('rules').showModal();
  $('leaveBtn').onclick = leaveRoom;
  const soundBtn = $('soundBtn');
  const paintSound = () => { soundBtn.textContent = soundOn ? 'Sound on' : 'Sound off'; soundBtn.setAttribute('aria-pressed', String(soundOn)); };
  soundBtn.onclick = () => { soundOn = !soundOn; localStorage.setItem('liarsDice.sound', soundOn ? 'on' : 'off'); paintSound(); };
  paintSound();

  const tab = S.savedTab();
  if (tab && (!form.code || form.code === tab.code)) resume(tab);
  else render();
})();
