/* Liar's Dice rules. No DOM or network code lives here. */
(function (root) {
  'use strict';

  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 8;
  const MAX_NAME = 16;

  const DEFAULT_SETTINGS = { dice: 5, wildOnes: false, turnSeconds: 0, showOdds: false, locked: false };

  function randomInt(n) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    do { root.crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }

  function rollDice(count) {
    const dice = [];
    for (let i = 0; i < count; i++) dice.push(randomInt(6) + 1);
    return dice.sort((a, b) => a - b);
  }

  const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'pussy', 'asshole', 'bastard', 'slut', 'whore',
    'nigg', 'faggot', 'retard', 'penis', 'vagina', 'porn', 'hitler', 'wanker'];
  const BLOCKED_WORDS = ['dick', 'cock', 'sex', 'sexy', 'fag', 'nazi', 'rape', 'twat', 'cum', 'ass', 'tits'];

  function cleanName(raw) {
    return String(raw == null ? '' : raw)
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_NAME)
      .trim();
  }

  function nameError(raw) {
    const name = cleanName(raw);
    if (!name) return 'Enter a name first.';
    if (!/[\p{L}\p{N}]/u.test(name)) return 'Use letters or numbers in your name.';
    const norm = name.toLowerCase()
      .replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a')
      .replace(/[5$]/g, 's').replace(/7/g, 't');
    const words = norm.split(/[^a-z]+/);
    const flat = words.join('');
    if (BLOCKED.some((w) => flat.includes(w)) || words.some((w) => BLOCKED_WORDS.includes(w)) || BLOCKED_WORDS.includes(flat)) {
      return 'Please choose a different, classroom-friendly name.';
    }
    return '';
  }

  function cleanSettings(s) {
    s = s || {};
    const pick = (v, list, d) => (list.includes(v) ? v : d);
    return {
      dice: pick(s.dice, [3, 4, 5], DEFAULT_SETTINGS.dice),
      wildOnes: s.wildOnes === true,
      turnSeconds: pick(s.turnSeconds, [0, 30, 60, 90], 0),
      showOdds: s.showOdds === true,
      locked: s.locked === true,
    };
  }

  function createGame(hostId, hostName, hostPub) {
    return {
      phase: 'lobby',
      hostId,
      settings: cleanSettings(DEFAULT_SETTINGS),
      players: [{ id: hostId, name: cleanName(hostName), pub: hostPub, connected: true, watching: false, dice: [], count: 0, out: false }],
      round: 0,
      turn: null,
      turnNo: 0,
      bid: null,
      history: [],
      reveal: null,
      winner: null,
      deadline: 0,
      gameNo: 0,
    };
  }

  const find = (g, id) => g.players.find((p) => p.id === id);
  const seated = (g) => g.players.filter((p) => !p.watching);
  const alive = (g) => g.players.filter((p) => !p.watching && !p.out);
  const totalDice = (g) => alive(g).reduce((n, p) => n + p.count, 0);

  function addPlayer(g, id, rawName, pub) {
    const existing = find(g, id);
    if (existing) { existing.connected = true; return { ok: true, rejoined: true }; }
    if (g.phase !== 'lobby') return { ok: false, error: 'This game has already started. Ask the host to go back to the lobby.' };
    if (g.settings.locked) return { ok: false, error: 'The host has locked this room.' };
    if (g.players.length >= MAX_PLAYERS + 1 || seated(g).length >= MAX_PLAYERS) {
      return { ok: false, error: `This room is full (${MAX_PLAYERS} players).` };
    }
    const err = nameError(rawName);
    if (err) return { ok: false, error: err };
    const name = cleanName(rawName);
    if (g.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: 'Someone in this room already has that name. Try another.' };
    }
    g.players.push({ id, name, pub, connected: true, watching: false, dice: [], count: 0, out: false });
    return { ok: true };
  }

  function setWatching(g, id, watching) {
    if (g.phase !== 'lobby') return false;
    const p = find(g, id);
    if (!p) return false;
    if (!watching && p.watching && seated(g).length >= MAX_PLAYERS) return false;
    p.watching = !!watching;
    return true;
  }

  function nextAlive(g, fromId) {
    const n = g.players.length;
    const start = g.players.findIndex((p) => p.id === fromId);
    for (let i = 1; i <= n; i++) {
      const p = g.players[(start + i + n) % n];
      if (!p.watching && !p.out) return p.id;
    }
    return null;
  }

  function setTurn(g, id, now) {
    g.turn = id;
    g.turnNo += 1;
    g.deadline = g.settings.turnSeconds ? now + g.settings.turnSeconds * 1000 : 0;
  }

  function startRound(g, starter, now) {
    g.round += 1;
    g.phase = 'bidding';
    g.bid = null;
    g.history = [];
    g.reveal = null;
    for (const p of g.players) p.dice = !p.watching && !p.out ? rollDice(p.count) : [];
    setTurn(g, starter, now);
  }

  function startGame(g, now = Date.now()) {
    if (g.phase !== 'lobby' && g.phase !== 'over') return { ok: false, error: 'A game is already running.' };
    const ps = seated(g);
    if (ps.length < MIN_PLAYERS) return { ok: false, error: `You need at least ${MIN_PLAYERS} players to start.` };
    g.gameNo += 1;
    g.round = 0;
    g.winner = null;
    for (const p of g.players) {
      p.out = false;
      p.count = p.watching ? 0 : g.settings.dice;
      p.dice = [];
    }
    startRound(g, ps[randomInt(ps.length)].id, now);
    return { ok: true };
  }

  function minFace(settings) { return settings.wildOnes ? 2 : 1; }

  function bidError(g, qty, face) {
    if (!Number.isInteger(qty) || !Number.isInteger(face)) return 'Choose a number and a face.';
    if (face < minFace(g.settings) || face > 6) {
      return g.settings.wildOnes && face === 1 ? 'Ones are wild, so you cannot bid on ones.' : 'Choose a face from 1 to 6.';
    }
    if (qty < 1) return 'Bid at least one die.';
    const total = totalDice(g);
    if (qty > total) return `There are only ${total} dice on the table.`;
    if (g.bid) {
      const higher = qty > g.bid.qty || (qty === g.bid.qty && face > g.bid.face);
      if (!higher) return 'Raise the bid: more dice, or the same number with a higher face.';
    }
    return '';
  }

  function lowestRaise(g) {
    const lo = minFace(g.settings);
    if (!g.bid) return { qty: 1, face: lo };
    if (g.bid.face < 6) return { qty: g.bid.qty, face: g.bid.face + 1 };
    if (g.bid.qty < totalDice(g)) return { qty: g.bid.qty + 1, face: lo };
    return null;
  }

  function turnError(g, id) {
    if (g.phase !== 'bidding') return 'Bidding is not open right now.';
    if (g.turn !== id) return 'It is not your turn.';
    return '';
  }

  function placeBid(g, id, qty, face, now = Date.now()) {
    const err = turnError(g, id) || bidError(g, qty, face);
    if (err) return { ok: false, error: err };
    g.bid = { by: id, qty, face };
    g.history.push({ by: id, name: find(g, id).name, qty, face });
    if (g.history.length > 40) g.history.shift();
    setTurn(g, nextAlive(g, id), now);
    return { ok: true };
  }

  function matches(die, face, settings) {
    return die === face || (settings.wildOnes && die === 1);
  }

  function countMatches(g, face) {
    let n = 0;
    for (const p of alive(g)) for (const d of p.dice) if (matches(d, face, g.settings)) n++;
    return n;
  }

  function finishIfWon(g) {
    const left = alive(g);
    if (left.length > 1) return false;
    g.phase = 'over';
    g.winner = left.length ? left[0].id : null;
    g.turn = null;
    g.turnNo += 1;
    g.deadline = 0;
    return true;
  }

  function callLiar(g, id, now = Date.now()) {
    const err = turnError(g, id);
    if (err) return { ok: false, error: err };
    if (!g.bid) return { ok: false, error: 'There is no bid to call yet. Make the first bid.' };
    const actual = countMatches(g, g.bid.face);
    const bidTrue = actual >= g.bid.qty;
    const loser = find(g, bidTrue ? id : g.bid.by);
    const hands = alive(g).map((p) => ({ id: p.id, name: p.name, dice: p.dice.slice() }));
    loser.count -= 1;
    if (loser.count <= 0) { loser.count = 0; loser.out = true; loser.dice = []; }
    g.reveal = {
      caller: id, callerName: find(g, id).name,
      bidder: g.bid.by, bidderName: find(g, g.bid.by).name,
      qty: g.bid.qty, face: g.bid.face, actual, bidTrue,
      loser: loser.id, loserName: loser.name, eliminated: loser.out,
      hands,
      next: loser.out ? nextAlive(g, loser.id) : loser.id,
    };
    g.phase = 'reveal';
    g.turn = null;
    g.turnNo += 1;
    g.deadline = now + 12000;
    finishIfWon(g);
    return { ok: true };
  }

  function nextRound(g, now = Date.now()) {
    if (g.phase !== 'reveal') return { ok: false, error: 'Not ready for the next round.' };
    let starter = g.reveal.next;
    const p = find(g, starter);
    if (!p || p.out || p.watching) starter = alive(g)[0].id;
    startRound(g, starter, now);
    return { ok: true };
  }

  // Used by the turn timer and the host's skip button.
  function autoMove(g, now = Date.now()) {
    if (g.phase !== 'bidding') return { ok: false, error: 'No turn to skip.' };
    const id = g.turn;
    const raise = lowestRaise(g);
    const total = totalDice(g);
    const expected = total / (g.settings.wildOnes ? 3 : 6);
    if (g.bid && (!raise || raise.qty > Math.max(2, Math.ceil(expected * 1.5)))) return callLiar(g, id, now);
    return placeBid(g, id, raise.qty, raise.face, now);
  }

  function removePlayer(g, id, now = Date.now()) {
    const p = find(g, id);
    if (!p || id === g.hostId) return false;
    const inPlay = g.phase === 'bidding' || g.phase === 'reveal';
    const wasAlive = inPlay && !p.watching && !p.out;
    const following = wasAlive ? nextAlive(g, id) : null;
    g.players = g.players.filter((x) => x.id !== id);
    if (!wasAlive) return true;
    if (finishIfWon(g)) return true;
    if (g.phase === 'reveal') {
      if (g.reveal.next === id) g.reveal.next = following;
      return true;
    }
    // The table changed, so this round's bids no longer make sense. Re-roll.
    g.round -= 1;
    const starter = g.turn === id ? following : g.turn;
    startRound(g, starter, now);
    return true;
  }

  function toLobby(g) {
    g.phase = 'lobby';
    g.round = 0;
    g.turn = null;
    g.turnNo += 1;
    g.bid = null;
    g.history = [];
    g.reveal = null;
    g.winner = null;
    g.deadline = 0;
    for (const p of g.players) { p.dice = []; p.count = 0; p.out = false; }
  }

  // What everyone may see. Dice appear only inside a reveal.
  function publicView(g, now = Date.now()) {
    return {
      phase: g.phase,
      hostId: g.hostId,
      settings: g.settings,
      players: g.players.map((p) => ({
        id: p.id, name: p.name, connected: p.connected, watching: p.watching, count: p.count, out: p.out,
      })),
      round: g.round,
      gameNo: g.gameNo,
      turn: g.turn,
      turnNo: g.turnNo,
      bid: g.bid,
      history: g.history.slice(-12),
      reveal: g.phase === 'reveal' || g.phase === 'over' ? g.reveal : null,
      winner: g.winner,
      remaining: g.deadline ? Math.max(0, g.deadline - now) : 0,
    };
  }

  function privateDice(g, id) {
    const p = find(g, id);
    if (!p || g.phase !== 'bidding') return [];
    return p.dice.slice();
  }

  // Chance that at least `qty` dice show `face`, given the dice you can see.
  function odds(ownDice, total, qty, face, settings) {
    const known = ownDice.filter((d) => matches(d, face, settings)).length;
    const unknown = Math.max(0, total - ownDice.length);
    const need = qty - known;
    if (need <= 0) return 1;
    if (need > unknown) return 0;
    const pr = settings.wildOnes ? 1 / 3 : 1 / 6;
    let dist = [1];
    for (let i = 0; i < unknown; i++) {
      const next = new Array(dist.length + 1).fill(0);
      dist.forEach((v, k) => { next[k] += v * (1 - pr); next[k + 1] += v * pr; });
      dist = next;
    }
    return dist.slice(need).reduce((a, b) => a + b, 0);
  }

  const api = {
    MIN_PLAYERS, MAX_PLAYERS, MAX_NAME, DEFAULT_SETTINGS,
    randomInt, rollDice, cleanName, nameError, cleanSettings, createGame, find, seated, alive, totalDice,
    addPlayer, setWatching, nextAlive, startGame, minFace, bidError, lowestRaise, placeBid, matches,
    countMatches, callLiar, nextRound, autoMove, removePlayer, toLobby, publicView, privateDice, odds,
  };
  root.LiarsDice = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
