# Mario Party

A board game for 1 to 4 players in the browser, with minigames. Computer players can fill the empty seats.

Made by Guðmundur Óli Norland and Hjalti Geir Garðarsson as the final project in computer game
programming in 2018. Rebuilt in 2026 with the same art, board, rules and minigames.

## Play

Needs [Node.js](https://nodejs.org) 20 or newer.

    npm install
    npm start

Open http://localhost:5000. Everybody else on the same network opens the same address with your
computer's name or IP instead of `localhost`. Set `PORT` or `HOST` to change where it listens.

| Key | |
| --- | --- |
| A, D or arrows | Move |
| W, S or arrows | Also up and down in Floor is Lava |
| Space | Jump, mash |
| Mouse, Enter | Press buttons |
| Esc | Show the controls |
| M | Sound on or off |

## Rules

Jump into the die to roll it. After everybody has had a turn there is a minigame, and after five
rounds the player with the most stars wins. Coins decide a tie.

| Space | |
| --- | --- |
| Blue / red | Get or lose 3 coins |
| Star | Buy it for 20 coins when you pass it. It then moves |
| Green star | Hit three blocks. Three alike: 5 coins, a star, or lose 10 coins |
| ? | One of: blue, red, green star, Bowser |
| Bowser | Everybody loses 6 coins |
| Toad | Another turn |
| Pipes | Out through another pipe of the same colour, for free |
| Swirl | To a random space |

Minigames pay 20, 15, 10 and 5 coins. 100 coins turn into a star. At the end, the player with the
most coins and the player with the most minigame wins get a star each.

Add computer players with the button under the player list, before the game starts. They leave when
somebody needs their seat.

If you lose the connection, open the page again and you get your seat back. Until then the game plays
your turns for you. If you arrive during a game you can watch, and you join the next one.

## Code

The server runs the whole game. Browsers send key presses and draw what the server tells them.

| Folder | |
| --- | --- |
| `shared/` | Rules, board, physics and screen layout, used by both sides |
| `server/game.js` | The flow of the game, without any networking |
| `server/minigames.js` | The minigames |
| `server/bot.js` | The computer players. `SKILL` at the top decides how good they are |
| `server/server.js` | Connections, sessions and updates |
| `client/` | The page: drawing, input and sound |
| `test/` | `npm test` plays whole games in under a second |
| `originals/` | The full-size artwork. `scripts/build-assets.py` shrinks it into `client/assets/` |

`npm run dev` restarts the server when its code changes.

## Credits

The characters, art and music belong to Nintendo. The number sprites were ripped by Gabrielwoj.
