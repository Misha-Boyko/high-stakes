// Plays every Double Agent game without a screen. A crew of careful guests has
// to win, one saboteur has to hurt, and doing nothing has to fail. It also
// checks that separate phones agree on the result when they only see each
// other's shared trails.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
// One game: node arcade-test.mjs 15
const only = process.argv[2] && Number(process.argv[2])
const names3d = readFileSync('build.mjs', 'utf8').match(/games3d\/\w+\.js/g)
const source = ['arcade.js', 'arcade3d.js', ...names3d]
  .map((name) => readFileSync(name, 'utf8'))
  .join('\n')
const quiet = 'const buzz = () => {}, tone = buzz, fanfare = buzz\n'
const kit = new Function(
  quiet +
    source +
    '\nreturn { arcade, arcadeRun, arcadeStep, arcadeCrew, arcadeOutcome, arcadeReceive }',
)()
const { arcade, arcadeRun, arcadeStep, arcadeCrew } = kit
const server = readFileSync('agent.mjs', 'utf8')
const seconds = JSON.parse(
  server
    .match(/arcadeSeconds = (\[[\s\S]*?\])/)[1]
    .replace(/\/\/.*/g, '')
    .replace(/,\s*\]/, ']'),
)
assert.equal(arcade.length, 12 + names3d.length)
assert.equal(seconds.length, arcade.length, 'every game needs a length')
const team = [0, 1, 0, 1, 0, 1]
const average = (list) => list.reduce((a, b) => a + b, 0) / list.length
const seeds = Array.from({ length: 12 }, (_, i) => 1000 + i * 77777)
function finish(options) {
  const run = arcadeRun({ team, weight: 3, delay: 0.6, ...options })
  for (let t = 0; !run.over; t += 1 / 30) arcadeStep(run, t)
  return run
}
const table = []
for (const [k, game] of arcade.entries()) {
  if (only != null && k !== only) continue
  const secs = seconds[k]
  const runs = (skills, extra) =>
    seeds.map((seed) => finish({ k, seed, secs, skills, ...extra }))
  const crew = (list, t = 0) => average(list.map((run) => arcadeCrew(run, t)))
  const good = runs([1, 1, 1, 1, 1, 1], { drillers: [0, 1] })
  // A guest with this skill gets nothing right.
  const bad = -0.43
  const mole = runs([1, 1, bad, 1, 1, 1], { drillers: [0, 1] })
  const driller = runs([bad, 1, 1, 1, 1, 1], { drillers: [0, 1] })
  // The other crew is there, but nobody touches a phone.
  const idle = seeds.map((seed) => {
    const run = arcadeRun({ k, seed, secs, team, weight: 3, skills: team })
    const { guest } = game
    game.guest = () => ({})
    for (let t = 0; !run.over; t += 1 / 30) arcadeStep(run, t)
    game.guest = guest
    return run
  })
  const small = seeds.map((seed) =>
    finish({ k, seed, secs, skills: [1, 1, 1, 1], team: [0, 1, 0, 1] }),
  )
  const large = seeds.map((seed) =>
    finish({
      k,
      seed,
      secs,
      skills: Array(7).fill(1),
      team: [0, 1, 0, 1, 0, 1, 0],
    }),
  )
  const row = {
    game: game.name,
    good: crew(good),
    mole: crew(mole),
    driller: crew(driller),
    idle: crew(idle),
    two: crew(small),
    four: crew(large),
    own: average(
      good.map((run) => kit.arcadeOutcome(run, run.players[0]).score),
    ),
    moleOwn: average(
      mole.map((run) => kit.arcadeOutcome(run, run.players[2]).score),
    ),
  }

  // Three phones a crew, each seeing the others only through delayed trails.
  let gap = 0
  for (const seed of seeds.slice(0, 4)) {
    const source = finish({ k, seed, secs, skills: [1, 0.6, 0.8, 0.9, 0.7, 1] })
    const phones = [0, 3, -1].map((me) =>
      arcadeRun({ k, seed, secs, team, me, weight: 3 }),
    )
    for (let t = 0; t < secs + 1.5; t += 1 / 30)
      for (const phone of phones) {
        const live = {}
        if (Math.round(t * 30) % 6 === 0)
          source.players.forEach((p, j) => {
            // A quarter of a second on the road, and a sender that batches.
            const sent = p.trail
              .filter((s) => s[0] <= (t - 0.25) * 1000)
              .slice(-8)
            if (sent.length) live[j] = sent
          })
        // Replay the seat a phone owns instead of touching the screen.
        for (const p of phone.players) if (p.me) p.ghost = true
        kit.arcadeReceive(phone, live)
        arcadeStep(phone, t)
      }
    for (const side of [0, 1]) {
      const views = [source, ...phones].map((run) => arcadeCrew(run, side))
      gap = Math.max(gap, Math.max(...views) - Math.min(...views))
    }
  }
  row.gap = gap
  for (const key in row) if (key !== 'game') row[key] = Math.round(row[key])
  table.push(row)
}
console.table(table)
for (const row of table) {
  const { game } = row
  assert(row.good >= 75, `${game}: a perfect crew must do well`)
  assert(row.two >= 70 && row.four >= 70, `${game}: every crew size can win`)
  assert(row.good - row.mole >= 12, `${game}: a mole must hurt the crew`)
  assert(row.driller <= row.mole + 4, `${game}: a crooked Driller hurts more`)
  assert(row.mole >= 15, `${game}: one mole must not decide it alone`)
  assert(row.idle <= 35, `${game}: doing nothing must fail`)
  assert(row.own - row.moleOwn >= 15, `${game}: sabotage must leave a trace`)
  assert(row.gap <= 3, `${game}: phones must agree`)
}
console.log('arcade tests passed')
