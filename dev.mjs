import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { packFiles } from './extras/pack.mjs'
const db = new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_rooms.sql', 'utf8'))
const env = {
  DB: {
    prepare: (q) => ({
      bind: (...v) => ({
        first: () => db.prepare(q).get(...v),
        run: () => ({ meta: db.prepare(q).run(...v) }),
      }),
    }),
    batch: (b) => b.map((a) => a.run()),
  },
}
let stamp = 0,
  worker
createServer(async (req, res) => {
  try {
    let modified = Math.max(
      ...[
        'index.html',
        'worker.mjs',
        'build.mjs',
        'app.js',
        'media/shot.gif',
        'app.css',
        'home.css',
        'logos/steak.svg',
        'logos/cow.svg',
        'logos/zach.svg',
        'logos/feed-zach.svg',
        'food/burger.svg',
        'food/hotdog.svg',
        'food/fries.svg',
        'food/pizza.svg',
        'zach.css',
        'zach.js',
        'logos/original.svg',
        'roulette.css',
        'roulette.js',
        'majority.css',
        'follow.css',
        'majority.js',
        'follow.js',
        'brain.css',
        'brain.js',
        'wavelength.js',
        'wavelength.css',
        'agent.css',
        'lips.css',
        'lips.js',
        'lips.mjs',
        'lips-words',
        'lexicon',
        'lexicon-license',
        'extras/pack.mjs',
        ...packFiles,
        'arcade.js',
        'arcade3d.js',
        'bumper.js',
        'games3d/brawl.js',

        'minigames.js',
        'crew-live.js',
        'agent.js',
        'agent.mjs',
        'wavelength.json',
        'cues',
        'cues-spicy',
        'questions-spicy',
        'challenges-spicy',
        'imposter.css',
        'chat.css',
        'party.js',
        'words.json',
        'questions',
        'challenges',
        'chat.js',
        'sounds.js',
        'art.js',
      ].map((p) => statSync(p, { throwIfNoEntry: false })?.mtimeMs || 0),
    )
    if (modified !== stamp) {
      execFileSync(process.execPath, ['build.mjs'])
      worker = (await import('./dist/server/index.js?t=' + modified)).default
      stamp = modified
    }
    let body = ''
    for await (const buf of req) body += buf
    let result = await worker.fetch(
      new Request('http://localhost' + req.url, {
        method: req.method,
        headers: req.headers,
        body: body || undefined,
      }),
      env,
    )
    res.writeHead(result.status, Object.fromEntries(result.headers))
    res.end(await result.text())
  } catch (e) {
    console.error(e)
    res.writeHead(500)
    res.end('Preview error')
  }
}).listen(
  Number(process.argv[process.argv.indexOf('--port') + 1]) ||
    Number(process.env.PORT) ||
    5173,
  '127.0.0.1',
)
