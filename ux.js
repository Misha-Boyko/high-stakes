// Shared pieces around the games: players, standings, reactions, first-time
// rules, the TV scoreboard and keeping the phone awake.
const playerColor = (j) => [...colors, '#ffb27a', '#efaeda', '#c4f290'][j % 8]
let playersSeen = 0,
  playersRoom = '',
  tableSeen = null
function playerTags() {
  if (playersRoom !== r.code) {
    playersRoom = r.code
    playersSeen = 0
  }
  const html = r.names
    .map(
      (name, j) =>
        `<div class="player${j >= playersSeen ? ' joined' : ''}"><i class="face" style="--av:${playerColor(j)}">${esc([...name][0].toUpperCase())}</i><b>${esc(name)}</b>${j === 0 ? '<small>Leader</small>' : j === r.me ? '<small>You</small>' : ''}</div>`,
    )
    .join('')
  playersSeen = r.names.length
  return html
}
const joinLink = () => location.origin + '/?join=' + r.code
function qrCode() {
  const code = qrcode(0, 'M')
  code.addData(joinLink())
  code.make()
  return `<div id="qr" role="img" aria-label="QR code to join room ${r.code}">${code.createSvgTag(4, 4)}</div>`
}
function lobbyInvite() {
  return `<div class="joinCard">${qrCode()}<div><small>${display ? 'Scan to join, or enter the code at ' + esc(location.host) : 'Friends scan this or type the code'}</small><strong class="roomCode">${r.code}</strong></div></div>`
}
// A vote for any game. It has no number of its own, so adding a game to the
// pack never moves it.
const anyGame = -1
function surpriseButton() {
  const voting = r && r.me !== 0
  const mine = voting && r.wishes?.[r.me] === anyGame
  const dice = svg(
    `<g stroke="${ink}" stroke-width="7" stroke-linejoin="round">${diceArt()}</g>`,
  )
  return `<button class="surprise${mine ? ' wished' : ''}" ${voting ? `aria-pressed="${mine}"` : ''} onclick="${voting ? `send('wish',${anyGame})` : 'surpriseMe()'}">${dice}<span>Surprise me</span>${wishTags(anyGame)}</button>`
}
function surpriseMe() {
  // Imposter and Majority Loses need a third player, Double Agent a fourth.
  const count = r?.names.length ?? 7
  const tooFew = [...(count < 3 ? [0, 1] : []), ...(count < 4 ? [6] : [])]
  const games = names.map((_, g) => g).filter((g) => !tooFew.includes(g))
  pickGame(games[Math.floor(Math.random() * games.length)])
}
function wishTags(g) {
  const fans = (r?.wishes ?? []).flatMap((w, j) => (w === g ? [j] : []))
  return fans.length
    ? `<span class="wishes" aria-label="${fans.length} vote${fans.length === 1 ? '' : 's'}">${fans.map((j) => `<i style="--av:${playerColor(j)}">${esc([...r.names[j]][0].toUpperCase())}</i>`).join('')}</span>`
    : ''
}

// A live wheel reaches every phone before it stops. Hold the old table until
// it lands so the scoreboard cannot spoil the result.
function standings() {
  if (!r.standings) return []
  if (!(r.g === 2 && landedSpin) || tableSeen?.session !== r.session)
    tableSeen = { session: r.session, rows: r.standings }
  return tableSeen.rows
    .map((row, j) => ({ ...row, j }))
    .sort((a, b) => a.rank - b.rank)
}
function standingRows(rows) {
  const started = rows.some((row) => row.was !== rows[0].was)
  return rows
    .map(({ j, rank, was, score }) => {
      const climb = started ? was - rank : 0
      const move = climb
        ? `<em class="${climb > 0 ? 'up' : 'down'}">${climb > 0 ? '▲' : '▼'}${Math.abs(climb)}</em>`
        : ''
      const total =
        score == null
          ? ''
          : `<i>${[3, 5].includes(r.g) ? pointCount(score) : cash(score)}</i>`
      return `<li class="${j === r.me ? 'own' : ''}"><b style="--av:${playerColor(j)}">${rank}</b><span>${esc(r.names[j])}</span>${total}${move}</li>`
    })
    .join('')
}
function rankStrip() {
  // The Wheel keeps its totals on show, so waiting players can follow the race.
  if (display || r.sharedWheel || (!r.end && r.g !== 2)) return ''
  const rows = standings()
  return rows.length
    ? `<ol class="ranks" aria-label="Standings">${standingRows(rows)}</ol>`
    : ''
}
function tvBoard() {
  // Double Agent has a leaderboard of its own until the match is over, and
  // Loose Lips needs the room for its words.
  const rows = display && (![6, 7].includes(r.g) || r.end) ? standings() : []
  return rows.length
    ? `<aside class="board"><h3>Standings</h3><ol>${standingRows(rows)}</ol></aside>`
    : ''
}

const reactions = ['😂', '🔥', '💀', '🍆', '👀']
let reactionsSeen = new Set(),
  reactedAt = 0
function reactionBar() {
  if (display || r.practice || r.sharedWheel) return ''
  return `<div class="reactions" role="group" aria-label="React">${reactions.map((e, k) => `<button aria-label="React ${e}" onclick="react(${k})">${e}</button>`).join('')}</div>`
}
function floatReaction(k, name) {
  if (!fxReady() || !reactions[k]) return
  const drift = (Math.random() - 0.5) * 90
  const el = fxPiece(
    'fxEmoji',
    { left: 12 + Math.random() * 70 + '%' },
    [
      { transform: 'translateY(0) scale(.4)', opacity: 0 },
      {
        transform: `translate(${drift * 0.3}px,-16vh) scale(1.2)`,
        opacity: 1,
        offset: 0.2,
      },
      { transform: `translate(${drift}px,-62vh) scale(1)`, opacity: 0 },
    ],
    { duration: 2300, easing: 'ease-out' },
  )
  el.textContent = reactions[k]
  const who = document.createElement('small')
  who.textContent = name
  el.append(who)
}
function react(k) {
  if (Date.now() - reactedAt < 600) return
  reactedAt = Date.now()
  floatReaction(k, 'You')
  send('react', k)
}
// Never replay old reactions to someone who has just opened the room.
function showReactions(s, opened) {
  for (const { id, i, e } of s.reacts ?? []) {
    if (reactionsSeen.has(id)) continue
    reactionsSeen.add(id)
    if (!opened && i !== s.me) floatReaction(e, s.names[i])
  }
}

const goals = [
  'Blend in. Spot who doesn’t know the word.',
  'Pick what fewer people will pick. The smaller side scores.',
  'Highest balance after eight spins wins.',
  'Don’t be on a loaded chamber when the points run out.',
  'Write what exactly one other person will write.',
  'Land close to the secret spot. The clue is your only hint.',
  'Three lives, last one standing. Your crew scores your average. Watch for whoever chokes on purpose.',
  'Find your crew’s five words before they find theirs. Never tap the bomb.',
]
let briefTimer
function showBrief() {
  if (display || r.g < 0 || localStorage.getItem('seen.' + r.g)) return
  localStorage.setItem('seen.' + r.g, '1')
  closeBrief()
  const goal =
    r.g === 4 && r.coop ? 'Write the same word as your partner.' : goals[r.g]
  const card = document.createElement('div')
  card.id = 'brief'
  card.setAttribute('role', 'status')
  card.innerHTML = `<div><small>How to win</small><b>${goal}</b></div>${iconBtn('Dismiss', closeIcon, 'closeBrief()')}`
  document.body.append(card)
  briefTimer = setTimeout(closeBrief, 6000)
}
function closeBrief() {
  clearTimeout(briefTimer)
  $('#brief')?.remove()
}

function setSound(on) {
  sound = on
  localStorage.sound = on ? 'on' : 'off'
  if (!on) return
  if (window.AudioContext && !ac) ac = new AudioContext()
  ac?.resume()
}
const soundRow = () =>
  `<label class="bar soundRow">Sound effects on this phone<input id="soundOn" type="checkbox" ${sound ? 'checked' : ''}></label>`

function confirmExit() {
  if (r.me !== 0 || r.practice || r.sharedWheel || r.names.length < 2)
    return exitRoom()
  panel(
    'Leave the party?',
    `<p>You’re the leader. Nobody else can start a round while you’re gone. Come back on this phone with code <b>${r.code}</b>.</p>` +
      primary('Stay', 'closeM()') +
      btn('Leave anyway', 'exitRoom()', 'danger'),
  )
}
function confirmEnd() {
  panel(
    'End this game?',
    '<p>Everyone goes back to the lobby and the scores are cleared.</p>' +
      primary('Keep playing', 'closeM()') +
      btn('End game', "closeM();send('lobby')", 'danger'),
  )
}

// Phones forget the lock whenever the page is hidden, so ask again on return.
let wake = null,
  waking = false
async function keepAwake() {
  if (!r || wake || waking || document.hidden || !navigator.wakeLock) return
  waking = true
  try {
    wake = await navigator.wakeLock.request('screen')
    wake.addEventListener('release', () => (wake = null))
  } catch {
    // Low battery or no permission. The game works without it.
  }
  waking = false
}
document.addEventListener('visibilitychange', keepAwake)

function moveLog() {
  if (r.g !== 3) return r.log.map(esc).join('<br>')
  return r.names
    .map((name) => {
      const counts = new Map()
      for (const line of r.log.slice().reverse()) {
        if (!line.startsWith(name + ' · ')) continue
        const move = line.slice(name.length + 3)
        counts.set(move, (counts.get(move) ?? 0) + 1)
      }
      const moves = [...counts].map(
        ([m, n]) => esc(m) + (n > 1 ? ' ×' + n : ''),
      )
      return moves.length ? `<b>${esc(name)}</b> ${moves.join(', ')}` : ''
    })
    .filter(Boolean)
    .join('<br>')
}
