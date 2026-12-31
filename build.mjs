import {
  readFileSync as read,
  existsSync,
  writeFileSync as write,
  cpSync,
  mkdirSync,
} from 'node:fs'
const file = (p) => read(p, 'utf8')
// Windows checkouts may use CRLF. A stray \r would end up inside the prompts.
const lines = (p) => file(p).trim().split(/\r?\n/)
let page = file('index.html').replace('/*QR*/', () =>
  file('node_modules/qrcode-generator/dist/qrcode.js'),
)
page = page
  .replace('/*STYLE*/', () =>
    [
      'app.css',
      'home.css',
      'zach.css',
      'roulette.css',
      'majority.css',
      'brain.css',
      'wavelength.css',
      'agent.css',
      'imposter.css',
      'chat.css',
    ]
      .map(file)
      .join('\n'),
  )
  .replace('/*APP*/', () =>
    [
      'art.js',
      'zach.js',
      'sounds.js',
      'chat.js',
      'party.js',
      'majority.js',
      'brain.js',
      'wavelength.js',
      'arcade.js',
      'arcade3d.js',
      'games3d/rooftop.js',
      'games3d/shootout.js',
      'games3d/wingsuit.js',
      'bumper.js',
      'volley.js',
      'turf.js',
      'games3d/balance.js',
      'games3d/mech.js',
      'games3d/brawl.js',
      'games3d/grapple.js',
      'games3d/getaway.js',

      'minigames.js',
      'crew-live.js',
      'agent.js',
      'roulette.js',
      'app.js',
    ]
      .map(file)
      .join('\n'),
  )
for (let [k, f] of Object.entries({
  HEAD: 'barlow-condensed',
  BODY: 'dm-sans',
}))
  page = page.replace(
    k + 'FONT',
    read(
      'node_modules/@fontsource/' +
        f +
        '/files/' +
        f +
        '-latin-' +
        (k == 'HEAD' ? 900 : 600) +
        '-normal.woff2',
    ).toString('base64'),
  )
const titles = Object.fromEntries(
  ['steak', 'cow', 'original'].map((name) => [
    name,
    file('logos/' + name + '.svg'),
  ]),
)
page = page.replace("'__TITLE_ART__'", () => JSON.stringify(titles))
// Reuse the exact face from the title, including the #7 ear tag.
const face = titles.cow.slice(
  titles.cow.indexOf('<g class="cow"'),
  titles.cow.lastIndexOf('</svg>'),
)
if (!face.startsWith('<g class="cow"')) throw Error('Missing cow mascot')
const zach = file('logos/zach.svg').replace('<!--ZACH_HEAD-->', () => face)
page = page.replace("'__ZACH__'", () => JSON.stringify(zach))
const menu = [
  ['burger', 'Cheeseburger'],
  ['hotdog', 'Hot dog'],
  ['fries', 'Fries'],
  ['pizza', 'Pizza'],
].map(([name, label]) => ({ name, label, art: file('food/' + name + '.svg') }))
page = page.replace("'__FEED_TITLE__'", () =>
  JSON.stringify(file('logos/feed-zach.svg')),
)
page = page.replace("'__SNACKS__'", () => JSON.stringify(menu))
const shotGif = existsSync('media/shot.gif')
  ? 'data:image/gif;base64,' + read('media/shot.gif').toString('base64')
  : ''
page = page.replace("'__SHOT_GIF__'", () => JSON.stringify(shotGif))
const words = JSON.parse(file('words.json'))
page = page.replace("'__CATEGORY_LIST__'", () =>
  JSON.stringify(Object.keys(words)),
)
const challenges = lines('challenges')
const spicyChallenges = lines('challenges-spicy')
const qs = [
  ...lines('questions').map((text) => [text, false]),
  ...lines('questions-spicy').map((text) => [text, true]),
]
// Each cue keeps a few likely answers for the guests in solo practice.
const readCues = (name, spicy) =>
  lines(name).map((line) => {
    const [cue, words] = line.split('|')
    return [cue, spicy, words.split(' ')]
  })
const cues = [...readCues('cues', false), ...readCues('cues-spicy', true)]
mkdirSync('dist/server', { recursive: true })
write(
  'dist/server/index.js',
  'const challenges=' +
    JSON.stringify(challenges) +
    ',spicyChallenges=' +
    JSON.stringify(spicyChallenges) +
    ',cues=' +
    JSON.stringify(cues) +
    ',scaleCards=' +
    JSON.stringify(JSON.parse(file('wavelength.json'))) +
    ',page=' +
    JSON.stringify(page) +
    ',words=' +
    file('words.json') +
    ',qs=' +
    JSON.stringify(qs) +
    ';\n' +
    file('minigames.js') +
    '\n' +
    file('agent.mjs') +
    '\n' +
    file('worker.mjs'),
)
cpSync('drizzle', 'dist/server/drizzle', { recursive: true })
