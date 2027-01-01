<p align="center">
  <img src="logos/cow.svg" alt="High Steaks" width="520">
</p>

# High Steaks

Seven browser party games for up to eight people. Host a room, share the QR code or invite link, and use your phones to play.

| Game           | Players | How to play                                                                                                                               |
| -------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Roulette       | 2–8     | Make one move per turn. Reveal a chamber for 3 seconds publicly or privately, rotate, or spend 4 points on a secret swap. A swap hides every mark. Only the player who made it is named. |
| Follow the Leader | 2–8 | Guess the leader’s secret choice. The crown moves to the next player each round. |
| Imposter | 3–8 | Check your role privately, give clues out loud and find the imposters. The host marks the winning side. |
| Same Brain     | 2–8     | Fill in the blank and tap **Lock it in** before the timer ends. Only a pair is safe. Solo answers and groups of three or more get an optional drink prompt. Two players work as a team. |
| Wavelength     | 2–8     | One player gives a spoken clue for a secret spot on a scale. Everyone else guesses privately. |
| Minigames | 4–8 | Choose from 25 games, play the five classics, or try a six-game mix. Everyone plays on a team. |
| Loose Lips | 2–8 | Clue givers guide their crew to five words. Two or three players race the house. Larger groups play each other. |

## Round results

All seven games support optional drink prompts. The affected player sees a bubble after the reveal and a reminder in the header until play resumes. Any drink works. The TV only shows public results. A shared phone identifies the player or side. There is no persistent score or drink tally across matches.

Roulette keeps the action budget for the current round. Minigames playlists with a classic game award one flag per win and none on a tie. A playlist made entirely from Eric’s pack uses team averages and a double-points final round when playing multiple games. Hosts can start another round or return to the lobby from the menu.

## Managing a room

The lobby and invitation show everyone who has joined. A crown marks the party leader and a gold ring highlights your name. Tap **Manage** in the lobby or **Players** in the game menu for the full list. A phone that stops checking in shows as **Away** and keeps its seat.

- Share the room’s browser address, **Copy invite link**, or QR while playing. New visitors only enter their nickname. Returning players join automatically with their saved name. Late arrivals join the next round automatically. They count toward the eight places and can leave the queue. Private two-player links still have two seats.
- The party leader can open the game menu and choose **Pause game** in any active round. **Resume game** restores the remaining time for everyone.
- Anyone can open **Game menu → Feed Zach**, even during a round. If you’re waiting to join, tap **Feed Zach** directly. Pick a snack to return. The rest of the room keeps playing.
- Only the leader can kick a guest. Removing a waiting guest leaves play uninterrupted. Removing a current player ends the game and returns the others to the lobby. The removed browser cannot rejoin that room with its existing player identity.
- The turn log shows up to 100 public events on the side. Tap **Log** to open it on a phone. Private peeks hide the chamber and result. Follow the Leader shows only who gets a sip, or **No sips** if the list is empty. Race results show team progress. Individual times stay private.

## Run locally

Use Node.js 24.15 or newer in the 24.x line and npm.

```sh
npm ci
npm run dev
```

Open [the lobby](http://127.0.0.1:5173/) or [try all seven games solo](http://127.0.0.1:5173/?play=solo). To simulate two players, open a room in one browser profile and join from a different profile. Tabs in the same profile share a player identity.

[Try Wavelength solo](http://127.0.0.1:5173/?play=solo&game=wavelength). This High Steaks variant includes 100 original scales in `wavelength.json`. In solo play you get a written clue. In a room, the clue giver rotates each round and says an example that fits their target without naming the number. They tap **Lock in clue** when they are ready. The other players then have 30 seconds to drag the slider and lock in one guess. The target and guesses appear when everyone is in or time runs out.

Guesses within 3 of the target are safe. For example, a target of 50 accepts 47 through 53. Anyone outside the range gets a sip prompt. If every submitted guess misses, the clue giver also gets one. The host can choose **Reveal guesses early** once a guess is in and the host has finished their part.

[Play Minigames with bots](http://127.0.0.1:5173/?play=solo&game=minigames). The picker groups games by type. Choose a classic and tap **Classic 5** for a match with two bot teammates against three opponents. Choose a game from Eric’s pack to try **Mix six**. **Play now** starts just the selected game.

On a computer, use WASD or the arrows to steer. Space triggers the action in movement games. In Bar Brawl, hold Space and release to throw a heavy punch. Use Shift with a direction in Knockout for a softer shot. The puzzle and word games show their own mouse and keyboard controls.

- [Bumper Knockout](http://127.0.0.1:5173/?play=solo&game=minigames&race=knockout) gives everyone six seconds to aim. Drag the arrow farther out for a stronger hit or back toward your bumper for a softer one. You can lift and adjust it until everyone launches together at zero. Survivors aim again from their landing spots. Players knocked out watch the rest of that game. The ring closes on turn five if both teams are still in.
- [Chain Run](http://127.0.0.1:5173/?play=solo&game=minigames&race=chain) lets you pull teammates sideways. Tap to jump orange posts and wider crates, stay down under red beams and drag to pull. Each 18-second race has 20 obstacles. The final six come in a fast burst. Tripping tugs the whole chain back.
- [Balance the Safe](http://127.0.0.1:5173/?play=solo&game=minigames&race=balance) combines everyone's lean. Drag against the wind to keep the safe centered.
- [Night Guard](http://127.0.0.1:5173/?play=solo&game=minigames&race=guard) rewards moving on green and lifting on yellow. Getting caught pulls the entire team back.
- [Bar Brawl](http://127.0.0.1:5173/?play=solo&game=minigames&race=brawl) pits the two teams against each other on one rooftop. Steer with your left thumb. Tap Punch to jab the closest rival in the green ring, or hold until the button says Release and lift for a heavier hit. On a keyboard, move with WASD or the arrow keys and punch with Space. Knock rivals off the roof to eliminate them for the round. The last team standing wins. At 24 seconds, the team with more survivors wins and equal counts draw. In uneven matches, the smaller team gets slightly stronger knockback and faster recovery.

The host can stick with **Classic five**, choose individual games in order, shuffle a selection or use **Mix six**. The mix opens with Hot Potato, includes a cutting game, two duels and a wild card, and finishes with Rooftop Run. The game switches everyone to a compatible 2D selection if a player cannot use WebGL 2.

### Eric’s pack

- **Duels** include [Dodgeball](http://127.0.0.1:5173/?play=solo&game=minigames&race=dodgeball), Belly Bump, Word War and [Beer Pong](http://127.0.0.1:5173/?play=solo&game=minigames&race=beerpong).
- **Word games** include Hot Potato, Kicked Out and Keep It Up. Play on the phone keyboard in the arena or use a physical keyboard.
- **Precision** includes Copy Cat, Split the Steak, Split the Pitcher, Shape Up, Plug the Hole, Pizza Night and Just the Tip.
- **Team action** includes Rooftop Run, Shootout, Wingsuit, Mech Fight, Bouncer Blitz and Grapple Swing. Bouncer Blitz is Eric’s crowd fight. The rooftop ring-out game is still called Bar Brawl.

The host can switch off the optional sip prompts and collectible mugs. Live matches with collectibles let players give sips on the results screen. Solo practice shows the same round prompts against bots and skips gifting.

[Try Loose Lips solo](http://127.0.0.1:5173/?play=solo&game=lips). One player per crew can see the colors on the board and gives a one-word clue and a number. The others vote for matching words. A majority locks a choice immediately. A wrong guess ends the turn, and the bomb loses the board. The public display keeps the secret colors hidden. The host can turn on **Bomb replaces sips with 1 shot**. It replaces that team’s sip prompts for the board.

[Try Same Brain solo](http://127.0.0.1:5173/?play=solo&game=brain). Play 3, 5 or 8 rounds. The writing timer defaults to 30 seconds. Drafts stay private. Matching ignores capitalization and periods. Exact pairs are safe. Other submitted answers get an optional sip prompt, which the host can change to a shot. The host can tap two answers to merge them or undo merges.

Enable **Suggest a shot instead of a sip** in Same Brain or **Bomb replaces sips with 1 shot** in Loose Lips. Only phones receiving an optional shot prompt load the [silent Tenor reaction](https://tenor.com/view/drake-iceman-taking-a-shot-drinking-cheers-gif-6711643371572864912). Requests omit the room link. The glass stays visible if the image cannot load or the player prefers reduced motion. A local GIF at `media/shot.gif` overrides the hosted image at build time.

[Try Follow the Leader solo](http://127.0.0.1:5173/?play=solo&game=follow). The host chooses 5, 10 or 15 rounds and can pick the first leader. The leader has unlimited time to choose. The others get 30 seconds by default, starting when the leader locks in. Wrong guesses get a one-sip prompt. The leader gets one too if nobody matches. Players who miss the timer are skipped. The reveal lists the same names on phones and TV and highlights your own name on your phone.

The development server listens on the local machine. It keeps rooms and messages in memory, so a restart clears them. For separate phones, deploy the server over HTTPS.

## Build and test

```sh
npm run build
npm test
```

The build writes a Worker module to `dist/server/index.js`. It bundles the HTML, scripts, styles, artwork, fonts and game content. A deployment needs a D1 database bound as `DB` with [the room schema](drizzle/0000_rooms.sql) applied. Static hosting alone cannot run the room server.

The tests exercise game rules, multiplayer sessions, private messages, voting deadlines, timed reveals and arcade controls with SQLite and simulated browser windows.

## Customize a game

- The Humor setting picks Clean, Mixed or Dirty prompts for Same Brain and Follow the Leader.
- Adult prompts live in `questions-spicy` and `cues-spicy`, in the same formats as the clean files. Imposter uses its own category selection.
- Edit `questions` and `questions-spicy` for Follow the Leader. Separate the two choices with `|`.
- Edit `cues` for Same Brain. Each line is a phrase with `_` for the blank, then `|` and five likely answers for solo practice guests. Adult cues go in `cues-spicy`.
- Edit `words.json` for Imposter categories and words.

The game uses [Barlow Condensed](barlow-license), [DM Sans](dm-license) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator).

Eric’s minigames and Loose Lips are adapted from [ericx1e’s contribution](https://github.com/Misha-Boyko/high-stakes/pull/16). The word games use the bundled [word list](lexicon) and its [license](lexicon-license).
