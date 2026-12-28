// Run with: node check-game.js
const assert = require('assert');
const G = require('./game.js');

function lobby(n = 3) {
  const g = G.createGame('h', 'Host', 'ph');
  for (let i = 1; i < n; i++) assert(G.addPlayer(g, 'p' + i, 'Player ' + i, 'k' + i).ok);
  return g;
}

// Names and joining
assert(G.nameError('  '));
assert(G.nameError('!!!'));
assert(G.nameError('sh1t'));
assert.strictEqual(G.nameError('Grape'), '');
assert.strictEqual(G.nameError('Hancock'), '');
assert.strictEqual(G.cleanName('  Ava   Lee  '), 'Ava Lee');
assert.strictEqual(G.cleanName('x'.repeat(40)).length, G.MAX_NAME);
{
  const g = lobby(1);
  assert(!G.startGame(g).ok);
  assert(!G.addPlayer(g, 'a', 'host', 'k').ok);
  assert(G.addPlayer(g, 'a', 'Ava', 'k').ok);
  g.settings.locked = true;
  assert(!G.addPlayer(g, 'b', 'Ben', 'k').ok);
  assert(G.addPlayer(g, 'a', 'Ava', 'k').rejoined);
  g.settings.locked = false;
  for (let i = 2; i < G.MAX_PLAYERS; i++) assert(G.addPlayer(g, 'q' + i, 'Q' + i, 'k').ok);
  assert(!G.addPlayer(g, 'z', 'Zed', 'k').ok);
  G.startGame(g);
  assert(!G.addPlayer(g, 'z', 'Zed', 'k').ok);
}

// Bidding rules
{
  const g = lobby(3);
  G.startGame(g);
  const a = g.turn;
  const other = G.nextAlive(g, a);
  assert(!G.placeBid(g, other, 1, 2).ok);
  assert(!G.callLiar(g, a).ok);
  assert(!G.placeBid(g, a, 16, 2).ok);
  assert(!G.placeBid(g, a, 0, 2).ok);
  assert(!G.placeBid(g, a, 1, 7).ok);
  assert(!G.placeBid(g, a, 1.5, 2).ok);
  assert(G.placeBid(g, a, 3, 4).ok);
  assert.strictEqual(g.turn, other);
  assert(G.bidError(g, 3, 4));
  assert(G.bidError(g, 2, 6));
  assert(!G.bidError(g, 3, 5));
  assert(!G.bidError(g, 4, 1));
  assert.deepStrictEqual(G.lowestRaise(g), { qty: 3, face: 5 });

  // Hidden dice
  const view = G.publicView(g);
  assert(view.players.every((p) => !('dice' in p)));
  assert.strictEqual(view.reveal, null);
  assert.strictEqual(G.privateDice(g, a).length, 5);
}

// Reveal outcomes
{
  const g = lobby(3);
  G.startGame(g);
  g.players.forEach((p) => { p.dice = [2, 2, 3, 4, 5]; });
  const a = g.turn;
  G.placeBid(g, a, 6, 2);
  const b = g.turn;
  G.callLiar(g, b);
  assert.strictEqual(g.reveal.actual, 6);
  assert.strictEqual(g.reveal.loser, b);
  assert.strictEqual(G.find(g, b).count, 4);
  G.nextRound(g);
  assert.strictEqual(g.turn, b);
  assert.strictEqual(G.find(g, b).dice.length, 4);
  g.players.forEach((p) => { p.dice = p.dice.map(() => 1); });
  G.placeBid(g, b, 1, 6);
  G.callLiar(g, g.turn);
  assert.strictEqual(g.reveal.loser, b);
}

// Wild ones
{
  const g = lobby(2);
  g.settings.wildOnes = true;
  G.startGame(g);
  assert(G.bidError(g, 1, 1));
  g.players.forEach((p) => { p.dice = [1, 1, 4, 5, 6]; });
  assert.strictEqual(G.countMatches(g, 4), 6);
}

// Elimination and winner
{
  const g = lobby(3);
  g.settings.dice = 3;
  G.startGame(g);
  let guard = 0;
  while (g.phase !== 'over' && guard++ < 500) {
    if (g.phase === 'bidding') G.autoMove(g);
    else G.nextRound(g);
  }
  assert.strictEqual(g.phase, 'over');
  assert.strictEqual(G.alive(g).length, 1);
  assert.strictEqual(g.winner, G.alive(g)[0].id);
  assert(G.startGame(g).ok);
  assert.strictEqual(G.totalDice(g), 9);
}

// Removing players mid-game
{
  const g = lobby(3);
  G.startGame(g);
  g.turn = 'p1';
  G.removePlayer(g, 'p1');
  assert.strictEqual(g.phase, 'bidding');
  assert(G.find(g, g.turn));
  assert.strictEqual(g.round, 1);
  G.removePlayer(g, 'p2');
  assert.strictEqual(g.phase, 'over');
  assert.strictEqual(g.winner, 'h');
  G.toLobby(g);
  assert.strictEqual(g.phase, 'lobby');
}

// Watching host
{
  const g = lobby(3);
  G.setWatching(g, 'h', true);
  G.startGame(g);
  assert.strictEqual(G.totalDice(g), 10);
  assert.deepStrictEqual(G.privateDice(g, 'h'), []);
  assert.notStrictEqual(g.turn, 'h');
}

// Odds
assert.strictEqual(G.odds([3, 3], 10, 2, 3, G.DEFAULT_SETTINGS), 1);
assert.strictEqual(G.odds([1, 1], 2, 1, 3, G.DEFAULT_SETTINGS), 0);
assert(Math.abs(G.odds([], 1, 1, 3, G.DEFAULT_SETTINGS) - 1 / 6) < 1e-9);

console.log('All Liar\'s Dice rule checks passed.');
