# Liar's Dice

A multiplayer Liar's Dice game for Chromebook browsers. One person creates a room and shares its 5-character code. Everyone else joins from their own device with a name and that code.

## Play

1. Enter a name and choose **Create room**.
2. Other players enter a name and the room code, then choose **Join room**.
3. The host picks settings and starts the game. Rooms hold 2 to 8 players.

## Features

- Lobby with a shareable room code and invite link
- Rules available from **How to play**
- Bidding, raising, and calling Liar!
- A reveal of every player's dice, with matching dice highlighted
- Elimination, a winner, **Play again**, and **Back to lobby**
- Host settings: dice per player, turn timer, wild ones, an odds estimate, and a room lock
- The host can watch instead of playing, remove players, and make an automatic move for a stuck player
- Players who refresh or lose their connection rejoin their seat
- No chat and no money or betting

## How multiplayer works

The site is static, so the host's browser runs the game. Players exchange messages through free public relay servers that need no account or API key. Every browser connects to all of these at once, and the game works as long as players share at least one:

- `wss://broker.emqx.io:8084/mqtt`
- `wss://broker.hivemq.com:8884/mqtt`
- `wss://relay.primal.net`
- `wss://nos.lol`
- `wss://relay.nostr.com`

The host rolls the dice and sends each player only their own dice, encrypted for that player. Everyone else's dice are sent only when someone calls Liar!

### Limits

- The host must keep the game tab open. If the host refreshes, the room comes back in the same browser.
- The host's browser holds all the dice. A student who is comfortable with developer tools could look at them on the host device. For a fairer game, the teacher can host and choose **I will watch instead of playing**.
- School networks that block these relay servers or WebSocket connections will stop rooms from connecting. The last three relays use the standard HTTPS port 443.
- These are free public services with no uptime guarantee. They may rate-limit a large class sharing one internet connection.
- Anyone who knows a room code can see the public game state, such as names and bids. Use first names or nicknames and lock the room once everyone has joined.

## Local preview

Serve the folder and open it at `http://localhost`:

```bash
python -m http.server 8080
```

Check the rules with `node check-game.js`.
