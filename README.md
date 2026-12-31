<p align="center">
  <img src="logos/cow.svg" alt="High Steaks" width="520">
</p>

# High Steaks

Eight browser party games for up to seven people. Host a room, share the QR code or invite link, and use your phones to play. All balances are play money.

| Game           | Players | How to play                                                                                                                               |
| -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| The Wheel      | 2–7     | Watch each spin together. Pay $50 to use a pass or spin for free. The highest balance after eight spins wins.                             |
| Roulette       | 2–7     | Make one move per turn. Reveal a chamber, peek privately, swap two players’ chambers or rotate right by one or two seats. |
| Majority Loses | 3–7     | Gain 2 in the minority or lose 1 in the majority. Spend points between rounds. Negative scores count double in your private final tally. |
| Imposter       | 3–7     | Check your role privately, give clues out loud and find the imposters. The host can change categories, hints and the number of imposters. |
| Same Brain     | 2–7     | Fill in the blank and tap **Lock it in** before the timer ends. Match exactly one other player for the biggest payout. Two players work as a team. |
| Wavelength     | 2–7     | One player gives a spoken clue for a secret spot on a scale. Everyone else guesses privately. |
| Double Agent   | 4–7     | Two crews play live minigames, a mix of six or the ones the host picks. A mole chokes on purpose. Outscore the other crew and name your mole. |
| Loose Lips     | 2–7     | Two crews race on one board of words. One player types one-word clues, the rest tap. Find your five words first and stay off the bomb. |

In the lobby, guests tap a game to vote for it and the host picks. Open the room menu and choose **Invite or open TV** to put the room code, the game and the standings on a big screen.

## Run locally

Use Node.js 24.15 or newer in the 24.x line and npm.

```sh
npm ci
npm run dev
```

Open [the lobby](http://127.0.0.1:5173/) or [try all eight games solo](http://127.0.0.1:5173/?play=solo). To simulate two players, open a room in one browser profile and join from a different profile. Tabs in the same profile share a player identity.

[Try Wavelength solo](http://127.0.0.1:5173/?play=solo&game=wavelength). This High Steaks variant includes 100 original scales in `wavelength.json`. In solo play you get a written clue. In a room, the clue giver rotates each round and says an example that fits their target without naming the number. Each other player drags the slider and locks in one guess. The target and guesses appear together once everyone has locked in.

Guesses within 5, 15, or 25 of the target earn 3, 2, or 1 points respectively. The clue giver earns the rounded average. Two players share a score. If someone drops out, the leader can choose **Reveal guesses early** from the menu once a guess is in and the leader has finished their part. Missed guesses earn zero and don't affect the average.

[Try Double Agent solo](http://127.0.0.1:5173/?play=solo&game=agent). Two crews play six live games: Hot Potato, a cutting game, two duels against the other crew, a wild card and a Rooftop Run finale worth double. Most are last one standing: everybody has three lives, it keeps getting harder, and the game ends when one player is left or the time is up. Everyone plays for themselves. Your points go on a leaderboard that runs through the whole match, and a crew scores the average of its players.

- **Duels:** Dodgeball, Belly Bump (shove rivals off a crumbling roof), Word War (type insults to throw, type comebacks to block) and Beer Pong (sink a ball in somebody’s cup, slide your own out of the way).
- **Typing:** Hot Potato, Kicked Out and Keep It Up.
- **Precision:** Split the Steak, Pizza Night, Split the Pitcher, Shape Up, Just the Tip, Copy Cat and Plug the Hole. Everybody gets the same puzzle at the same moment.
- **3D:** Rooftop Run, Shootout, Wingsuit, Mech Fight, Bar Brawl and Grapple Swing. These are played for points.

A game lasts up to about a minute and a half. On a computer the game fills the screen and uses the mouse and keyboard. On a phone it works with thumbs and draws its own keyboard. A rematch starts with games you haven’t played.

To choose the minigames yourself, open **Minigames** in the settings before you start. They're played in the order you tick them. In solo play, tapping Double Agent offers a full match or any single minigame with no moles and no warm-up. A link can go straight to one: `/?play=solo&game=agent&mini=dodgeball`.

Beers are hidden in every game, up to two per player. Each one is a sip to give away, and the top score earns two more. After the game you pick who drinks them, or save them for later. The losing crew and the worst player drink as well. Drinks are optional and can be turned off in the settings, which also removes the beers.

Everyone warms up on the finale before roles are dealt, so an honest score is on record. A mole earns $600 if their crew loses and most of it didn’t name them. Naming your mole pays $200 and a wrong name costs $100. The best crew wins $200 each, and the top three on the leaderboard win $300, $200 and $100. With 4 or 5 players a crew might have no mole. The host can turn moles off. Then it’s only the games, with no warm-up, roles or accusing.

The engine is in `arcade.js`, the puzzles in `puzzles.js`, the typing games in `bomb.js` and `typing.js` and the duels in `duels/`. Hot Potato checks words against `lexicon`, a SCOWL word list (see `lexicon-license`) that phones download when a match starts. The 3D games and their small WebGL 2 engine are in `games3d/` and `arcade3d.js`. Phones build the same course from a shared seed, react to their own player at once and swap short movement trails five times a second. The scoring and payouts are at the top of `agent.mjs`. `arcade-test.mjs` checks that careful players do well in every game, that a mole hurts and that phones agree.

[Try Loose Lips solo](http://127.0.0.1:5173/?play=solo&game=lips). You guess on the first board and give the clues on the second. Both crews play at the same time, each on its own clock: 20 seconds for a clue (30 for the first) and 15 for each guess. A clue is one word plus how many words it fits, and the number buttons send it. The clue giver can write the next clue while the crew is guessing. A word locks when most of the crew has tapped it, or after 4 seconds if nobody argues. After the right number of words a crew may take one bonus guess: right and the other crew drinks, wrong and they drink. The bomb loses the board on the spot. A board ends after two and a half minutes at most, then the words that are left decide. Clue givers rotate between boards. With 2 or 3 players everybody is on one crew against the house, which finds a word every 24 seconds. Each word you help find pays $50 and winning the match pays $300. The rules are in `lips.mjs`.

[Try Same Brain solo](http://127.0.0.1:5173/?play=solo&game=brain) with six simulated opponents. Drafts stay on your phone. After the reveal, the host can tap two answers to count them as a match or undo the merges.

[Try Majority Loses solo](http://127.0.0.1:5173/?play=solo&game=majority). The host can set 5, 10, 15 or 20 rounds. The default is 10. A split vote awards each minority voter 2 points and costs each majority voter 1. Ties, unanimous votes and missed votes leave scores unchanged.

After a reveal, choose **Send sips** to send one sip per friend at 1 point each, or **Send shot** to send one friend a shot for 5. Each person can receive one private offer per round. All drinks are optional.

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

- The Humor setting picks Clean, Mixed or Dirty prompts for Same Brain, Majority Loses and the Wheel’s Dare and Wild slices. A change during play takes effect next round. Shared-phone and quick invite Wheel games start on Clean. The four named group penalties and the quiet two-player penalties keep their own separate pools.
- Adult prompts live in `questions-spicy`, `challenges-spicy` and `cues-spicy`, in the same formats as the clean files. Imposter uses its own category selection.
- Edit `questions` for Majority Loses. Each line contains two choices separated by `|`.
- Edit `cues` for Same Brain. Each line is a phrase with `_` for the blank, then `|` and five likely answers for solo practice guests. Adult cues go in `cues-spicy`.
- Edit `lips-words` for Loose Lips. Each line is a word, then `|` and five clues that the solo guests know for it.
- Edit `words.json` for Imposter categories and words.
- Edit `challenges` for group Wheel challenges. Two-player silent prompts and game rules live in `worker.mjs`.

The game uses [Barlow Condensed](barlow-license), [DM Sans](dm-license) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator).
