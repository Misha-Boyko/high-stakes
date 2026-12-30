<p align="center">
  <img src="logos/cow.svg" alt="High Steaks" width="520">
</p>

# High Steaks

Eight browser party games for up to seven people. Host a room, share the QR code or invite link, and use your phones to play. Scores use points. All drink prompts are optional.

| Game           | Players | How to play                                                                                                                               |
| -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| The Wheel      | 2–7     | Watch each spin together. Start with one point. A pass costs one point. The most points after eight spins wins.                             |
| Roulette       | 2–7     | Make one move per turn. Reveal a chamber, peek privately, swap two players’ chambers or rotate right by one or two seats. |
| Majority Loses | 3–7     | Gain 2 in the minority or lose 1 in the majority. Spend points between rounds. Negative scores count double in your private final tally. |
| Imposter       | 3–7     | Check your role privately, give clues out loud and find the imposters. The host marks the winning side for one point each. |
| Same Brain     | 2–7     | Fill in the blank and tap **Lock it in** before the timer ends. Only a pair is safe. Solo answers and groups of three or more get an optional drink prompt. Two players work as a team. |
| Wavelength     | 2–7     | One player gives a spoken clue for a secret spot on a scale. Everyone else guesses privately. |
| Follow the Leader | 2–7 | Guess the leader’s secret A or B pick. Each match wins a point. The leader gets one point if anyone matches. |
| Double Agent | 4–7 | Two crews race through six skill challenges. Pick a Driller and find the mole on your crew. |

## Points and drink prompts

After a reveal each phone shows the suggested count. A losing choice, a hit in Roulette or a miss in Wavelength suggests one optional sip. Unsubmitted answers are neutral. Same Brain can suggest a shot instead. The Wheel keeps its own optional challenges. Only fixed counts assigned to the spinner are included in its recap. The app does not track what anyone actually drinks.

At a round result, the host can open the menu and choose **Finish game · Final tally**. In games with a set finish, tap **Final tally** after the last reveal. The personal recap separates earlier suggestions from the final point conversion. Count one shot per 10 points and one sip for each 2 points left. Negative balances count double. Shared-phone games show the players together. A TV display keeps individual tallies hidden.

## Managing a room

The lobby and invitation show everyone who has joined. A crown marks the party leader and a gold ring highlights your name. Tap **Manage** in the lobby or **Players** in the game menu for the full list. A phone that stops checking in shows as **Away** and keeps its seat.

- Share the room’s browser address, **Copy invite link**, or QR while playing. New visitors only enter their nickname. Returning players join automatically with their saved name. Late arrivals join the next round automatically. They count toward the seven places and can leave the queue. Private two-player links still have two seats.
- The party leader can open the game menu and choose **Pause game** in any active round. **Resume game** restores the remaining time for everyone.
- Only the leader can kick a guest. Removing a waiting guest leaves play uninterrupted. Removing a current player ends the game and returns the others to the lobby. The removed browser cannot rejoin that room with its existing player identity.
- Tap **Log** to follow the last 100 public actions and results by round. Private peeks hide the chamber and result. Majority Loses logs vote totals and drink recipients. Same Brain, Follow the Leader and Wavelength entries appear after the reveal.

## Run locally

Use Node.js 24.15 or newer in the 24.x line and npm.

```sh
npm ci
npm run dev
```

Open [the lobby](http://127.0.0.1:5173/) or [try all eight games solo](http://127.0.0.1:5173/?play=solo). To simulate two players, open a room in one browser profile and join from a different profile. Tabs in the same profile share a player identity.

[Try Wavelength solo](http://127.0.0.1:5173/?play=solo&game=wavelength). This High Steaks variant includes 100 original scales in `wavelength.json`. In solo play you get a written clue. In a room, the clue giver rotates each round and says an example that fits their target without naming the number. They tap **Lock in clue** when they are ready. The other players then have 30 seconds to drag the slider and lock in one guess. The target and guesses appear when everyone is in or time runs out.

Guesses within 3 of the target, including both endpoints, earn 3 points. Other guesses earn 0. The clue giver earns the exact average of submitted scores, including zeroes. A target of 50 accepts 47 through 53. Two hits from four guesses earn the clue giver 1.5 points. Two players share a score. If someone drops out, the leader can choose **Reveal guesses early** from the menu once a guess is in and the leader has finished their part. Missed guesses earn zero and don't affect the average.

[Try Double Agent solo](http://127.0.0.1:5173/?play=solo&game=agent). Based on Eric Xie’s [Double Agent contribution](https://github.com/Misha-Boyko/high-stakes/pull/15). First, check your private role. The two teams compete across six jobs with rotating captains. The counting job hides all clocks. In Crack the Code, memorize the digits during the brief flash, then enter them from memory. A captain’s Driller carries extra weight. A losing crew’s active players see an optional sip at the reveal. When six or seven play, each crew has one mole. Smaller games may have no mole. The final job counts double toward vault depth. Winning earns 3 points, a tie earns 1, a correct call earns 2, and a wrong call costs 1. An uncaught mole who makes their crew lose earns 6.

[Try Follow the Leader solo](http://127.0.0.1:5173/?play=solo&game=follow). In a room, the host can choose a player or let the game pick a random leader. The same player leads for the entire game, with five rounds by default. The leader has unlimited time to pick. That pick opens guessing and starts the timer, which defaults to 30 seconds. Choices lock on the first tap. The room sees the leader’s pick and matching players when everyone picks or time runs out. The host keeps the room controls.

[Try Same Brain solo](http://127.0.0.1:5173/?play=solo&game=brain) with six simulated opponents. The writing timer starts when the host opens the round and defaults to 30 seconds. Drafts stay on your phone. Matching ignores capitalization and periods. In groups, a pair earns 1 point each. The host can set a goal of 3, 5 or 8 points. Other submitted answers get an optional sip prompt, which the host can change to a shot. Missed answers get no prompt. After the reveal, the host can tap two answers to count them as a match or undo the merges.

[Try Majority Loses solo](http://127.0.0.1:5173/?play=solo&game=majority). The host can set 5, 10, 15 or 20 rounds. The default is 10 rounds and 30 seconds per vote, starting when the host opens the round. A split vote awards each minority voter 2 points and costs each majority voter 1. Ties, unanimous votes and missed votes leave scores unchanged.

After a reveal, choose **Send sips** to send one sip per friend at 1 point each, or **Send shot** to send one friend a shot for 5. Each person can receive one offer per round. The room briefly sees each recipient’s name and the type of drink. The leaderboard shows current points. Votes stay hidden, though score changes can give away which side someone chose. All drinks are optional.

Choose **Final tally** after the last vote, or use **Finish game** in the host menu to count only completed rounds. Each phone converts its remaining score into shots first, then sips. Above zero, every 10 points makes a shot and every 2 remaining points makes a sip. Below zero, every 5 points makes a shot and every remaining point makes a sip. For example, +12 and −6 each give 1 shot and 1 sip. Zero gives neither.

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
