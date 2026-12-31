<p align="center">
  <img src="logos/cow.svg" alt="High Steaks" width="520">
</p>

# High Steaks

Eight browser party games for up to seven people. Host a room, share the QR code or invite link, and use your phones to play.

| Game           | Players | How to play                                                                                                                               |
| -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| The Wheel | 2–7 | Take eight spins together. Use a limited pass to skip your turn. Watch the landing and follow the card. |
| Roulette       | 2–7     | Make one move per turn. Reveal a chamber, peek privately, swap two players’ chambers or rotate right by one or two seats. |
| Majority Loses | 3–7 | Pick the minority. Anyone in the majority sees an optional sip prompt. |
| Imposter | 3–7 | Check your role privately, give clues out loud and find the imposters. The host marks the winning side. |
| Same Brain     | 2–7     | Fill in the blank and tap **Lock it in** before the timer ends. Only a pair is safe. Solo answers and groups of three or more get an optional drink prompt. Two players work as a team. |
| Wavelength     | 2–7     | One player gives a spoken clue for a secret spot on a scale. Everyone else guesses privately. |
| Follow the Leader | 2–7 | Guess the leader’s secret A or B pick. The next player leads each round. |
| Double Agent | 4–7 | Two crews race through six jobs. Choose a Driller and find the mole on your crew. |

## Round results

Optional drink prompts appear briefly at the top of the affected phone after a reveal. The TV only shows public results. A shared phone identifies the player or side. The game keeps no personal score, consumption record or final tally.

Roulette keeps the action budget for the current round. Double Agent tracks team drilling depth. Hosts can start another round or return to the lobby from the menu.

## Managing a room

The lobby and invitation show everyone who has joined. A crown marks the party leader and a gold ring highlights your name. Tap **Manage** in the lobby or **Players** in the game menu for the full list. A phone that stops checking in shows as **Away** and keeps its seat.

- Share the room’s browser address, **Copy invite link**, or QR while playing. New visitors only enter their nickname. Returning players join automatically with their saved name. Late arrivals join the next round automatically. They count toward the seven places and can leave the queue. Private two-player links still have two seats.
- The party leader can open the game menu and choose **Pause game** in any active round. **Resume game** restores the remaining time for everyone.
- Only the leader can kick a guest. Removing a waiting guest leaves play uninterrupted. Removing a current player ends the game and returns the others to the lobby. The removed browser cannot rejoin that room with its existing player identity.
- The turn log shows up to 100 public events on the side. Tap **Log** to open it on a phone. Private peeks hide the chamber and result. Majority Loses logs only vote totals and questions. Race results show team progress. Individual times and sabotage stay private.

## Run locally

Use Node.js 24.15 or newer in the 24.x line and npm.

```sh
npm ci
npm run dev
```

Open [the lobby](http://127.0.0.1:5173/) or [try all eight games solo](http://127.0.0.1:5173/?play=solo). To simulate two players, open a room in one browser profile and join from a different profile. Tabs in the same profile share a player identity.

[Try Wavelength solo](http://127.0.0.1:5173/?play=solo&game=wavelength). This High Steaks variant includes 100 original scales in `wavelength.json`. In solo play you get a written clue. In a room, the clue giver rotates each round and says an example that fits their target without naming the number. They tap **Lock in clue** when they are ready. The other players then have 30 seconds to drag the slider and lock in one guess. The target and guesses appear when everyone is in or time runs out.

Guesses within 3 of the target are safe. For example, a target of 50 accepts 47 through 53. Anyone outside the range gets a sip prompt. If every submitted guess misses, the clue giver also gets one. The host can choose **Reveal guesses early** once a guess is in and the host has finished their part.

[Try Double Agent solo](http://127.0.0.1:5173/?play=solo&game=agent). Based on Eric Xie’s [Double Agent contribution](https://github.com/Misha-Boyko/high-stakes/pull/15). Two crews compete across six jobs with rotating captains. The first three are timed panel races, followed by one classic skill job. The crew behind chooses each of the last two jobs. Drillers carry extra weight and the last job counts double toward vault depth. When six or seven play, each crew has one mole. Smaller games may have no mole. The losing crew’s active players get an optional sip prompt after each job. A majority of active loyal players must agree to catch a mole. The final report reveals who delayed which job. In solo practice, only the jobs are timed.

[Patch Panel](http://127.0.0.1:5173/?play=solo&game=agent&race=patch), [Valve Rush](http://127.0.0.1:5173/?play=solo&game=agent&race=valves) and [Breaker Dash](http://127.0.0.1:5173/?play=solo&game=agent&race=breakers) open directly in practice. Match the cables, turn valves to green or tap breakers in order. In each 16-second race, speed and correct inputs determine drilling depth. Unfinished panels earn partial depth. Crew progress is public, while individual times and slips stay private. Once per game a mole can tap their own crew bar during play to add a hidden 1.5-second penalty. A dot confirms it privately. Practice always gives you the mole role.

[Try Follow the Leader solo](http://127.0.0.1:5173/?play=solo&game=follow). The host picks the first leader or chooses Random. The crown passes to the next seat each round, including on replay. The leader has unlimited time. A lock-in animation starts guessing and the 30-second timer. The room sees the secret choice after guesses close. The host keeps room controls.

[Try Same Brain solo](http://127.0.0.1:5173/?play=solo&game=brain). Play 3, 5 or 8 rounds. The writing timer defaults to 30 seconds. Drafts stay private. Matching ignores capitalization and periods. Exact pairs are safe. Other submitted answers get an optional sip prompt, which the host can change to a shot. The host can tap two answers to merge them or undo merges.

[Try Majority Loses solo](http://127.0.0.1:5173/?play=solo&game=majority). The host can set 5, 10, 15 or 20 rounds. The default is 10 rounds and 30 seconds per vote. Only a split with a minority triggers a sip prompt for the majority. Ties, unanimous votes and missed votes give no prompt.

The development server listens on the local machine. It keeps rooms and messages in memory, so a restart clears them. For separate phones, deploy the server over HTTPS.

## Build and test

```sh
npm run build
npm test
```

The build writes a Worker module to `dist/server/index.js`. It bundles the HTML, scripts, styles, artwork, fonts and game content. A deployment needs a D1 database bound as `DB` with [the room schema](drizzle/0000_rooms.sql) applied. Static hosting alone cannot run the room server.

The tests exercise game rules, multiplayer sessions, private messages, voting deadlines and synchronized spins with SQLite and simulated browser windows.

## Customize a game

- The Humor setting picks Clean, Mixed or Dirty prompts for Same Brain, Majority Loses, Follow the Leader and the Wheel’s Dare and Wild slices. A change during play takes effect next round. Shared-phone and quick invite Wheel games start on Clean. The four named group penalties and the quiet two-player penalties keep their own separate pools.
- Adult prompts live in `questions-spicy`, `challenges-spicy` and `cues-spicy`, in the same formats as the clean files. Imposter uses its own category selection.
- Edit `questions` for Majority Loses and Follow the Leader. Both use the same clean and spicy packs, each with an independent shuffle. Each line contains two choices separated by `|`.
- Edit `cues` for Same Brain. Each line is a phrase with `_` for the blank, then `|` and five likely answers for solo practice guests. Adult cues go in `cues-spicy`.
- Edit `words.json` for Imposter categories and words.
- Edit `challenges` for group Wheel challenges. Two-player silent prompts and game rules live in `worker.mjs`.

The game uses [Barlow Condensed](barlow-license), [DM Sans](dm-license) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator).
