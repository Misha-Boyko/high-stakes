import {
  readFileSync as read,
  writeFileSync as write,
  cpSync,
  mkdirSync,
} from 'node:fs'
const file = (p) => read(p, 'utf8')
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
      'wheel.css',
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
      'roulette.js',
      'wheel-art.js',
      'wheel.js',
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
const words = JSON.parse(file('words.json'))
page = page.replace("'__CATEGORY_LIST__'", () =>
  JSON.stringify(Object.keys(words)),
)
const challenges = file('challenges').trim().split('\n')
mkdirSync('dist/server', { recursive: true })
write(
  'dist/server/index.js',
  'const challenges=' +
    JSON.stringify(challenges) +
    ',page=' +
    JSON.stringify(page) +
    ',words=' +
    file('words.json') +
    ',qs=' +
    JSON.stringify(file('questions').trim().split('\n')) +
    ';\n' +
    file('worker.mjs'),
)
cpSync('drizzle', 'dist/server/drizzle', { recursive: true })
