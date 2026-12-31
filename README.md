<p align="center">
  <img src="logos/cow.svg" alt="High Steaks" width="520">
</p>

# High Steaks

Six browser party games for up to seven people. Host a room, share the QR code or invite link, and use your phones to play.

| Game           | Players | How to play                                                                                                                               |
| -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Roulette       | 2–7     | Make one move per turn. Reveal a chamber for 3 seconds publicly or privately, rotate, or spend 4 points on a secret swap. A swap hides every mark. Only the player who made it is named. |
| Majority Loses | 3–7 | Pick the minority. Anyone in the majority sees an optional sip prompt. |
| Imposter | 3–7 | Check your role privately, give clues out loud and find the imposters. The host marks the winning side. |
| Same Brain     | 2–7     | Fill in the blank and tap **Lock it in** before the timer ends. Only a pair is safe. Solo answers and groups of three or more get an optional drink prompt. Two players work as a team. |
| Wavelength     | 2–7     | One player gives a spoken clue for a secret spot on a scale. Everyone else guesses privately. |
| Minigames | 4–7 | Play four short team games by default. Everyone plays every round. |

## Round results

Optional drink prompts appear briefly at the top of the affected phone after a reveal. The TV only shows public results. A shared phone identifies the player or side. The game keeps no personal score, consumption record or final tally.

Roulette keeps the action budget for the current round. Minigames awards one flag per win and none on a tie. Hosts can start another round or return to the lobby from the menu.

## Managing a room

The lobby and invitation show everyone who has joined. A crown marks the party leader and a gold ring highlights your name. Tap **Manage** in the lobby or **Players** in the game menu for the full list. A phone that stops checking in shows as **Away** and keeps its seat.

- Share the room’s browser address, **Copy invite link**, or QR while playing. New visitors only enter their nickname. Returning players join automatically with their saved name. Late arrivals join the next round automatically. They count toward the seven places and can leave the queue. Private two-player links still have two seats.
- The party leader can open the game menu and choose **Pause game** in any active round. **Resume game** restores the remaining time for everyone.
- Only the leader can kick a guest. Removing a waiting guest leaves play uninterrupted. Removing a current player ends the game and returns the others to the lobby. The removed browser cannot rejoin that room with its existing player identity.
- The turn log shows up to 100 public events on the side. Tap **Log** to open it on a phone. Private peeks hide the chamber and result. Majority Loses logs only vote totals and questions. Race results show team progress. Individual times stay private.

## Run locally

Use Node.js 24.15 or newer in the 24.x line and npm.

```sh
npm ci
npm run dev
```

Open [the lobby](http://127.0.0.1:5173/) or [try all six games solo](http://127.0.0.1:5173/?play=solo). To simulate two players, open a room in one browser profile and join from a different profile. Tabs in the same profile share a player identity.

[Try Wavelength solo](http://127.0.0.1:5173/?play=solo&game=wavelength). This High Steaks variant includes 100 original scales in `wavelength.json`. In solo play you get a written clue. In a room, the clue giver rotates each round and says an example that fits their target without naming the number. They tap **Lock in clue** when they are ready. The other players then have 30 seconds to drag the slider and lock in one guess. The target and guesses appear when everyone is in or time runs out.

Guesses within 3 of the target are safe. For example, a target of 50 accepts 47 through 53. Anyone outside the range gets a sip prompt. If every submitted guess misses, the clue giver also gets one. The host can choose **Reveal guesses early** once a guess is in and the host has finished their part.

[Play Minigames with bots](http://127.0.0.1:5173/?play=solo&game=minigames). **Play all 4** starts a match with two bot teammates against three opponents. **Play now** starts just the selected game.

- [Bumper Knockout](http://127.0.0.1:5173/?play=solo&game=minigames&race=knockout) gives everyone six seconds to aim. Drag the arrow farther out for a stronger hit or back toward your bumper for a softer one. You can lift and adjust it until everyone launches together at zero. Survivors aim again from their landing spots. Players knocked out watch the rest of that game. The ring closes on turn five if both teams are still in.
- [Chain Run](http://127.0.0.1:5173/?play=solo&game=minigames&race=chain) lets you pull teammates sideways. Tap to jump orange posts, stay down under red beams and drag to pull. Tripping tugs the whole chain back.
- [Balance the Safe](http://127.0.0.1:5173/?play=solo&game=minigames&race=balance) combines everyone's lean. Drag against the wind to keep the safe centered.
- [Night Guard](http://127.0.0.1:5173/?play=solo&game=minigames&race=guard) rewards moving on green and lifting on yellow. Getting caught pulls the entire team back.
- [Volley Panic](http://127.0.0.1:5173/?play=solo&game=minigames&race=volley) puts your team on one goal. Slide to block, angle returns with the edge of your paddle, and watch for the second ball.
- [Paint Panic](http://127.0.0.1:5173/?play=solo&game=minigames&race=paint) rewards covering different parts of the floor and painting over your opponents. Pick up the roller for a wider trail.

The first four are selected by default. The host can choose any of the 14 games across **Party** and **3D games**, then choose an opener or shuffle the lineup. Each selected game plays once. Four to seven people can join a live match. Optional sip prompts go to the losing crew in multiplayer only.

[Try the five new 3D games solo](http://127.0.0.1:5173/?play=solo&game=minigames&race=truck) and tap **Play all 5**.

- **Getaway** puts everyone at the wheel of the same truck. Steer together and duck under hazards.
- **Mech Fight** rewards synchronizing punches and dodges with your teammates.
- **Grapple Swing** rewards letting go on green. The bag travels with your slowest teammate.
- **Balance Beam** makes every player's weight count. Move to the higher side to level the beam.
- [Bar Brawl](http://127.0.0.1:5173/?play=solo&game=minigames&race=brawl) puts a white pointer over you. Move with your left thumb and tap the right side to punch the opponent in the green ring. Each teammate must land one hit on the big guys. Rescue the teammate marked in pink, then dodge the bouncer’s slam and keep punching.

For all eight 3D games, select **Rooftop Run**, **Wingsuit** or **Shootout** in solo mode and tap **Play all 8**. If a phone cannot render WebGL 2, the room keeps completed results and plays the remaining 2D games. If a 3D-only lineup cannot start, the room switches to a selection of 2D games.

[Development picker](http://127.0.0.1:5173/?play=solo&game=minigames&lab=1) includes the older experiments from [Eric Xie’s contribution](https://github.com/Misha-Boyko/high-stakes/pull/15) for solo testing. These cannot appear in a live room. This test tour includes all 23 games, or 15 with no WebGL 2.

[Try Same Brain solo](http://127.0.0.1:5173/?play=solo&game=brain). Play 3, 5 or 8 rounds. The writing timer defaults to 30 seconds. Drafts stay private. Matching ignores capitalization and periods. Exact pairs are safe. Other submitted answers get an optional sip prompt, which the host can change to a shot. The host can tap two answers to merge them or undo merges.

When the host enables shot prompts for Same Brain, the affected phone shows a short animated glass. To substitute a supplied silent clip, use a compact GIF at `media/shot.gif` before building. Reduced-motion mode keeps a static glass. The room display never shows the reaction.

[Try Majority Loses solo](http://127.0.0.1:5173/?play=solo&game=majority). The host can set 5, 10, 15 or 20 rounds. The default is 10 rounds and 30 seconds per vote. Only a split with a minority triggers a sip prompt for the majority. Ties, unanimous votes and missed votes give no prompt.

The development server listens on the local machine. It keeps rooms and messages in memory, so a restart clears them. For separate phones, deploy the server over HTTPS.

## Build and test

```sh
npm run build
npm test
```

The build writes a Worker module to `dist/server/index.js`. It bundles the HTML, scripts, styles, artwork, fonts and game content. A deployment needs a D1 database bound as `DB` with [the room schema](drizzle/0000_rooms.sql) applied. Static hosting alone cannot run the room server.

The tests exercise game rules, multiplayer sessions, private messages, voting deadlines, timed reveals and arcade controls with SQLite and simulated browser windows.

## Customize a game

- The Humor setting picks Clean, Mixed or Dirty prompts for Same Brain and Majority Loses.
- Adult prompts live in `questions-spicy` and `cues-spicy`, in the same formats as the clean files. Imposter uses its own category selection.
- Edit `questions` and `questions-spicy` for Majority Loses. Separate the two choices with `|`.
- Edit `cues` for Same Brain. Each line is a phrase with `_` for the blank, then `|` and five likely answers for solo practice guests. Adult cues go in `cues-spicy`.
- Edit `words.json` for Imposter categories and words.

The game uses [Barlow Condensed](barlow-license), [DM Sans](dm-license) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator).
