// The extended engine has its own physics and an eight-field network sample.
// Keep it scoped so the five original games can keep their saved seat IDs,
// seven-field trails and controls, even in a mixed playlist.
import { readFileSync } from 'node:fs'
export const packFiles = [
  'arcade.js',
  'arcade3d.js',
  'games3d/rooftop.js',
  'games3d/shootout.js',
  'games3d/wingsuit.js',
  'games3d/mech.js',
  'games3d/brawl.js',
  'games3d/grapple.js',
  'bomb.js',
  'puzzles.js',
  'typing.js',
  'duels/dodgeball.js',
  'duels/sumo.js',
  'duels/wordwar.js',
  'duels/pong.js',
].map((path) => 'extras/' + path)
export const packSource = () =>
  packFiles.map((path) => readFileSync(path, 'utf8')).join('\n')
export function packScript() {
  return `const extras = (() => {
    ${packSource()}
    return {arcade,arcadeRun,arcadeStep,arcadeCrew,arcadeOutcome,arcadeReceive,
      arcadeDraw,arcadeText,start3,loadLexicon,bombKeyAt,arcadeShared,arcadeScore}
  })()\n`
}
