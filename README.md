<p align="center">
  <img src="logos/cow.svg" alt="High Stakes" width="520">
</p>

# High Stakes

Five browser party games for up to seven people. Host a room, share the QR code or invite link, and use your phones to play. All balances are play money.

| Game           | Players | How to play                                                                                                                               |
| -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| The Wheel      | 2–7     | Watch each spin together. Pay $50 to use a pass or spin for free. The highest balance after eight spins wins.                             |
| Roulette       | 2–7     | Spend action points to peek, reveal, swap or rotate. Keep your chamber clear. The center counts players out of points. |
| Majority Loses | 3–7     | Choose the smaller side to earn points. Send different friends a sip each for 1 point apiece, or one person a shot for 5 points. Drinks are optional. |
| Imposter       | 3–7     | Check your role privately, give clues out loud and find the imposters. The host can change categories, hints and the number of imposters. |
| Same Brain     | 2–7     | Fill in the blank and tap **Lock it in** before the timer ends. Match exactly one other player for the biggest payout. Two players work as a team. |

## Run locally

Use Node.js 24.15 or newer in the 24.x line and npm.

```sh
npm ci
npm run dev
```

Open [the lobby](http://127.0.0.1:5173/) or [try all five games solo](http://127.0.0.1:5173/?play=solo). To simulate two players, open a room in one browser profile and join from a different profile. Tabs in the same profile share a player identity.

[Try Same Brain solo](http://127.0.0.1:5173/?play=solo&game=brain) with six simulated opponents. Drafts stay on your phone. After the reveal, the host can tap two answers to count them as a match or undo the merges.

[Try Majority Loses solo](http://127.0.0.1:5173/?play=solo&game=majority). A solo win earns 3 points, a pair earns 2 each and a trio earns 1 each. Points carry over. After a reveal, choose **Use points** and select friends for one sip each. Choose **Send more** to add other friends or save the remaining points. Alternatively, select one friend for a single shot. Each person receives at most one private offer per round.

The development server listens on the local machine. It keeps rooms and messages in memory, so a restart clears them. For separate phones, deploy the server over HTTPS.

## Build and test

```sh
npm run build
npm test
```

The build writes a Worker module to `dist/server/index.js`. It bundles the HTML, scripts, styles, artwork, fonts and game content. A deployment needs a D1 database bound as `DB` with [the room schema](drizzle/0000_rooms.sql) applied. Static hosting alone cannot run the room server.

The tests exercise game rules, multiplayer sessions, private messages, voting deadlines and synchronized spins with SQLite and simulated browser windows.

## Customize a game

- The Humor setting picks Clean, Mixed or Dirty prompts for Same Brain, Majority Loses and the Wheel’s Dare and Wild slices. A change during play takes effect next round. Shared-phone and quick invite Wheel games start on Clean. The four named group penalties and the quiet two-player penalties keep their own separate pools.
- Adult prompts live in `questions-spicy`, `challenges-spicy` and `cues-spicy`, in the same formats as the clean files. Imposter uses its own category selection.
- Edit `questions` for Majority Loses. Each line contains two choices separated by `|`.
- Edit `cues` for Same Brain. Each line is a phrase with `_` for the blank, then `|` and five likely answers for solo practice guests. Adult cues go in `cues-spicy`.
- Edit `words.json` for Imposter categories and words.
- Edit `challenges` for group Wheel challenges. Two-player silent prompts and game rules live in `worker.mjs`.

The game uses [Barlow Condensed](barlow-license), [DM Sans](dm-license) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator).
