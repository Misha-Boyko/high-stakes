const $ = (s) => document.querySelector(s),
  app = $('#app'),
  modal = $('#modal'),
  messenger = $('#messenger')
const names = [
    'Imposter',
    'Majority Loses',
    'The Wheel',
    'Roulette',
    'Same Brain',
    'Wavelength',
    'Double Agent',
    'Loose Lips',
  ],
  colors = [
    '#bea3ff',
    '#ff8173',
    '#ffbd50',
    '#64e4bf',
    '#78ccff',
    '#ff9cc7',
    '#b4e36b',
    '#f4dc5e',
  ],
  ink = '#100f1a',
  cream = '#fff1cf'
const modes = [
  'Trust nobody',
  'Beat the crowd',
  'Push your luck',
  'Dodge the hit',
  'Read minds',
  'Tune in',
  'Blame bad luck',
  'Say less',
]
const key = localStorage.player || (localStorage.player = crypto.randomUUID())
let r,
  selected = [],
  moveMode = '',
  display = false,
  sound = localStorage.sound === 'on',
  practiceVisit = 0,
  ac,
  tid,
  preferredGame = -1
let serverOffset = 0
function gameNow() {
  return Date.now() + serverOffset
}
const cash = (n) => (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US')
const pointCount = (n) =>
  (n < 0 ? '−' : '') + Math.abs(n) + (Math.abs(n) === 1 ? ' pt' : ' pts')
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const btn = (title, fn, cls = '', off = false) =>
  `<button class="${cls}" onclick="${esc(fn)}" ${off ? 'disabled' : ''}>${title}</button>`
const primary = (t, f, d) => btn(t, f, 'primary', d),
  act = (a, x) => `send('${a}',${JSON.stringify(x)})`
const icon = (path) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
const closeIcon = icon('M6 6l12 12M6 18L18 6'),
  chatIcon = icon(
    'M21 11a9 8 0 0 1-9 8c-1 0-2 0-3-.4L4 21l1-5A9 8 0 1 1 21 11Z',
  )
const iconBtn = (label, content, action) =>
  `<button class="icon" aria-label="${label}" onclick="${esc(action)}">${content}</button>`
function show(html) {
  modal.innerHTML = html
  if (!modal.open) modal.showModal()
}
function closeM() {
  modal.close()
}
function notice(t) {
  let el = $('#toast')
  el.textContent = t
  clearTimeout(tid)
  tid = setTimeout(() => (el.textContent = ''), 3500)
}
for (let d of [modal, messenger])
  d.addEventListener('click', (e) => {
    if (e.target === d) {
      let b = d.getBoundingClientRect()
      if (
        e.clientX < b.left ||
        e.clientX > b.right ||
        e.clientY < b.top ||
        e.clientY > b.bottom
      )
        d.close()
    }
  })
function panel(title, content) {
  show(
    `<div class="bar"><h3>${title}</h3>${iconBtn('Close', closeIcon, 'closeM()')}</div><div class="stack">${content}</div>`,
  )
}
function grid() {
  // Guests see the same tiles, but a tap votes instead of starting a game.
  const voting = r && r.me !== 0
  const order = [3, 0, 1, 2, 4, 5, 6, 7]
  return (
    '<div class="grid">' +
    (preferredGame < 0 || !r
      ? order
      : [preferredGame, ...order.filter((g) => g !== preferredGame)]
    )
      .map((g) => {
        const needsThird =
          r &&
          r.names.length < 3 &&
          (g === 1 || (g === 0 && !r.rules?.passPlay))
        const needsFour = r && r.names.length < 4 && g === 6
        const subtitle = needsFour
          ? '4+ players'
          : needsThird
            ? '3+ players'
            : r && g === 0
              ? 'Out loud'
              : modes[g]
        const mine = voting && r.wishes?.[r.me] === g
        const action = voting ? `send('wish',${g})` : `pickGame(${g})`
        return `<button ${needsThird || needsFour ? 'disabled' : ''} class="tile tile-${g}${mine ? ' wished' : ''}" ${voting ? `aria-pressed="${mine}"` : ''} style="--c:${colors[g]}" onclick="${action}">${art(g)}<span class="tileText"><strong>${names[g]}</strong><small>${subtitle}</small></span>${wishTags(g)}</button>`
      })
      .join('') +
    '</div>'
  )
}
const titleArt = '__TITLE_ART__'
function home() {
  app.style.removeProperty('--accent')
  const mascot = previewMascot || 'cow'
  const title = titleArt[mascot]
  app.innerHTML = `<div class="home">
    <div class="mark" data-mascot="${mascot}">
      <h1><span class="srOnly">High Steaks</span>${title}</h1>
      ${mascot === 'cow' ? '<button class="cowTap" aria-label="Say hi to the cow" onclick="showZach()"></button>' : ''}
    </div>
    ${grid()}
    <div class="homeActions">${soloTest ? '' : surpriseButton()}${soloTest ? '<div class="soloFooter"><span>Solo test · Pick a game</span><a href="/?play=friends">Play with friends</a></div>' : primary(icon('M12 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0M1 21c0-8 14-8 14 0M16 4a4 4 0 0 1 0 8M18 15q5 1 5 6') + 'Play with friends', 'friends()')}</div>
  </div>`
}
function friends(game = -1) {
  preferredGame = game
  panel(
    names[game] || 'Play with friends',
    (game === 2
      ? primary('Two players · One phone', "editRules(2, 'duo')")
      : '') +
      btn('Host a room', 'entry(false)', game === 2 ? '' : 'primary') +
      btn('Join with a code', 'entry(true)') +
      (game < 0
        ? btn('The Wheel for two · One phone', "editRules(2, 'duo')")
        : ''),
  )
}
function help(g, play = false) {
  panel(
    names[g],
    (g === 3 && r?.names.length === 2
      ? [
          'One chamber is loaded. Keep yours clear.',
          tips[3][1],
          'At 1/1, one player has run out of action points. The clear chamber wins.',
        ]
      : g === 4 && r?.names.length === 2
        ? [
            tips[4][0],
            'You are a team. Score when you both write the same word.',
            'Three misses end the game. Try to beat your best streak.',
          ]
        : tips[g]
    )
      .map((t, i) => `<div class="step"><b>${i + 1}</b><span>${t}</span></div>`)
      .join('') +
      (g === 3
        ? `<small>? Hidden · ✓ Clear · ${cartridge} Loaded<br>Reveal for 1 point or peek privately for 2. Rotate one step for 2 or two steps for 3. Swap two chambers for 4.</small>`
        : '') +
      (play
        ? primary('Play', 'launch(' + g + ')')
        : primary('Got it', 'closeM()')),
  )
}
function header() {
  const roundLabel =
    r.g === 1 && r.over
      ? 'Game over'
      : 'Round ' +
        r.round +
        (r.g === 1 ? '/' + Math.max(r.round, r.voteRounds) : '')
  if (r.practice)
    return `<header><button class="homeShortcut icon" aria-label="All games" onclick="exitRoom()">${icon('M15 5l-7 7 7 7')}</button><div class="title"><h2>${names[r.g]}</h2><small>Solo test · ${roundLabel}</small></div>${iconBtn('Game menu', icon('M3 6h18M3 12h18M3 18h18'), 'roomMenu()')}</header>`
  return `<header>${iconBtn('Game menu', icon('M3 6h18M3 12h18M3 18h18'), 'roomMenu()')}<div class="title"><h2>${r.g < 0 ? (r.quickPair ? 'Play together' : 'Room ' + r.code) : names[r.g]}</h2>${r.g >= 0 ? '<small>' + (r.g === 0 && r.passPlay ? 'Pass & Play · ' : r.sharedWheel ? 'One phone · ' : r.quickPair ? 'Two players · ' : r.code + ' · ') + roundLabel + '</small>' : ''}</div>${!display && !r.sharedWheel && r.g > 0 && (![4, 6, 7].includes(r.g) || r.end) ? '<button id="chat" aria-label="Chat" onclick="inbox()">' + chatIcon + '<span id="badge" aria-live="polite" aria-atomic="true"></span></button>' : '<span></span>'}</header>`
}
function roomMenu() {
  let playing = r.g >= 0,
    host = r.me === 0
  panel(
    r.practice
      ? 'Solo test'
      : r.sharedWheel || r.quickPair
        ? 'Two players'
        : 'Room ' + r.code,
    (playing
      ? btn('How to play', 'help(r.g)') +
        (r.g === 0 ? '' : btn('Scores & moves', 'historyView()'))
      : '') +
      (host && canRevealSpot()
        ? btn('Reveal guesses early', 'confirmSpotReveal()')
        : '') +
      ((host || r.sharedWheel) && r.g !== 5
        ? btn(
            'Party rules',
            r.g < 0
              ? r.imposterLobby
                ? 'editRules(0)'
                : 'partyRules()'
              : 'editRules(r.g)',
          )
        : '') +
      (!r.practice && !r.sharedWheel && !r.quickPair
        ? btn('Invite or open TV', 'invite()')
        : '') +
      (host && !playing && r.imposterLobby
        ? btn('Choose another game', "closeM();send('lobby')")
        : '') +
      (r.practice && r.g === 6
        ? btn('Pick another minigame', 'agentPicker()')
        : '') +
      btn('Sound ' + (sound ? 'on' : 'off'), 'toggle()') +
      (playing && host && r.g === 1 && !r.over && (r.end || r.round > 1)
        ? btn('Finish game', 'confirmTally()')
        : playing && host && !r.sharedWheel && !r.practice
          ? r.g === 1 && r.over
            ? btn('Back to lobby', "closeM();send('lobby')")
            : btn('End game for everyone', 'confirmEnd()')
          : '') +
      btn(
        r.practice || r.sharedWheel ? 'All games' : 'Leave room',
        'confirmExit()',
        r.practice || r.sharedWheel ? 'primary' : 'danger',
      ),
  )
}
function exitRoom() {
  if (r?.practice) {
    practiceVisit++
    wake?.release()
    closeBrief()
    closeM()
    retryCode = ''
    r = undefined
    landedSpin = null
    home()
    return
  }
  sessionStorage.removeItem('room')
  location.replace('/')
}
function toggle() {
  setSound(!sound)
  roomMenu()
}
function historyView() {
  panel(
    'Scores & moves',
    scoreboard() +
      (r.result?.contracts
        ?.map(
          (j, k) =>
            `<div class="history">${esc(r.names[k])} targeted ${esc(r.names[j])}${r.result.hits.includes(j) ? ' +1' : ''}</div>`,
        )
        .join('') || '') +
      (r.log.length ? '<div class="history">' + moveLog() + '</div>' : '') +
      btn('Done', 'closeM()'),
  )
}
function scoreboard() {
  if (r.g === 5 && r.names.length === 2)
    return '<strong>Team · ' + pointCount(r.score[0]) + '</strong>'
  let ids = r.names
    .map((_, j) => j)
    .filter((j) => r.score[j] != null)
    .sort((a, b) => r.score[b] - r.score[a])
  if (!ids.length) return '<small>Balances are private.</small>'
  return (
    '<div>' +
    ids
      .map(
        (j) =>
          `<div class="bar line"><span>${esc(r.names[j])}${j === r.me && !r.sharedWheel ? ' (you)' : ''}</span><b>${[2, 6, 7].includes(r.g) || (r.g === 4 && !r.coop) ? cash(r.score[j]) : pointCount(r.score[j])}</b></div>`,
      )
      .join('') +
    '</div>'
  )
}
function lobby() {
  if (r.imposterLobby) return imposterLobby()
  let host = r.me === 0
  if (r.quickPair) {
    if (r.names.length === 1)
      return `<section class="lobby"><h3>Waiting for your friend…</h3><p>Open this link on a second phone. ${names[r.pairGame ?? 3]} starts when your friend joins.</p>${primary('Copy link', 'copyPair(this)')}</section>`
    return `<section class="lobby"><h3>${r.names.map(esc).join(' &amp; ')}</h3>${host ? grid() : '<p>Waiting for the party leader…</p>'}</section>`
  }
  const people = `<div class="players">${playerTags()}</div>`
  if (display)
    return `<section class="lobby">${lobbyInvite()}${people}</section>`
  if (r.names.length === 1)
    return `<section class="lobby"><h3>Get your friends in</h3>${lobbyInvite()}${people}${
      r.rules?.passPlay
        ? primary('Play Imposter', 'pickGame(0)')
        : btn('Copy link or open TV', 'invite()')
    }</section>`
  return `<section class="lobby"><h3>${r.names.length} of 7 players</h3>${people}<div class="row">${btn('Invite', 'invite()')}<small>${host ? 'Pick a game' : esc(r.names[0]) + ' picks. Tap to vote.'}</small>${surpriseButton()}</div>${grid()}</section>`
}
function myAction(state) {
  if (!state || state.g < 0 || state.end || state.me < 0) return ''
  if (state.g === 1)
    return state.voted == null &&
      (!state.voteDeadline || gameNow() < state.voteDeadline)
      ? 'vote'
      : ''
  if (state.g === 4)
    return state.answered == null && gameNow() < state.voteDeadline
      ? 'answer'
      : ''
  if (state.g === 0) return ''
  if (state.g === 6) return agentAction(state)
  if (state.g === 7) return lipsAction(state)
  if (state.g === 5)
    return state.me === state.turn ? 'clue' : state.guess == null ? 'guess' : ''
  if (state.g === 2 && landedSpin) return ''
  if (state.me !== state.turn) return ''
  return state.g === 2 ? 'spin' : 'move'
}
function turnLabel(text, waiting) {
  if (!myAction(r)) return `<div class="turn">${waiting}</div>`
  return `<div class="turn"><span class="now">${text}</span></div>`
}
function updateTurn(old) {
  let action = myAction(r)
  const changed =
    action &&
    (action !== myAction(old) ||
      old?.round !== r.round ||
      old?.session !== r.session)
  updateChatTurn()
  if (!changed) return
  const message = {
    vote: 'Time to vote',
    answer: 'Write one word',
    spin: 'Your turn to spin',
    move: 'Your turn',
    ...agentPrompts,
    ...lipsPrompts,
    clue: 'Give a clue out loud',
    guess: 'Guess the secret spot',
  }[action]
  $('#turnAnnounce').textContent = message
}
function render() {
  if (!r) return home()
  app.style.setProperty(
    '--accent',
    colors[r.g] || (r.imposterLobby ? colors[0] : 'var(--signal)'),
  )
  document.body.classList.toggle('tv', display)
  keepAwake()
  app.innerHTML =
    header() +
    (r.g < 0
      ? lobby()
      : `<section class="game mode-${r.g}${r.end ? ' ended' : ''}">${[spy, majority, wheel, roulette, brain, wavelength, agent, lips][r.g]()}${r.end ? finish() : ''}</section>${tvBoard()}<div class="dock">${rankStrip()}${reactionBar()}</div>`)
  updateBadge()
  updateVoteClock()
  const mine = $('.ranks .own')
  if (mine) mine.parentElement.scrollLeft = mine.offsetLeft - 60
  if (retryCode) connectionStatus(true)
}
function finish() {
  if (r.g === 5 && display) return ''
  if (r.g === 1) return majorityFinish()
  if (r.g === 2 && landedSpin) return ''
  if (r.g === 0)
    return r.me === 0
      ? `<div class="finish">${primary('Deal again', act('next'))}${btn('Rules', "editRules(0,'next')")}</div>`
      : '<small>Waiting for the party leader</small>'

  return `<div class="finish">${r.sharedWheel || r.me === 0 ? primary(r.over ? 'Play again' : 'Next round', act('next')) : '<small>Waiting for the next round</small>'}${display ? '' : r.practice && r.g === 6 ? btn('Minigames', 'agentPicker()') : btn('Scores', 'historyView()')}</div>`
}
function pairEntry() {
  panel(
    'Play together',
    `<small>Two players · ${names[pairGame]} and private chat</small><form id="pairForm" class="stack" onsubmit="event.preventDefault();joinPair()"><input id="nick" aria-label="Nickname" required maxlength="15" placeholder="Your nickname" value="${esc(localStorage.nick || '')}"><button class="primary">Join game</button><small id="pairError" role="status"></small></form>`,
  )
}
function joinPair() {
  const name = $('#nick').value.trim()
  if (!name) {
    $('#pairError').textContent = 'Enter your nickname.'
    return
  }
  localStorage.nick = name
  $('#pairError').textContent = 'Joining…'
  send('pair', { g: pairGame }, 'p' + url.get('pair'))
}
async function copyPair(button) {
  const link =
    location.origin +
    '/?pair=' +
    r.code.slice(1) +
    (r.pairGame === 2 ? '&game=wheel' : '')
  try {
    await navigator.clipboard.writeText(link)
    button.textContent = 'Copied!'
  } catch {
    const input = document.createElement('input')
    input.readOnly = true
    input.value = link
    button.replaceWith(input)
    input.select()
  }
}
function entry(join, code = '') {
  show(
    '<form class="stack" onsubmit="event.preventDefault();enter(' +
      join +
      ')"><h2>' +
      (join ? 'Join a room' : 'Host a room') +
      '</h2><label class="field">Nickname<input id=nick required maxlength=15 autocomplete="nickname" placeholder="What friends call you" value="' +
      esc(localStorage.nick || '') +
      '"></label>' +
      (join
        ? '<label class="field">Room code<input required id=code maxlength=5 autocomplete="off" autocapitalize="characters" placeholder="5 letters or numbers" value="' +
          esc(code) +
          '"></label>'
        : '') +
      '<small id="entryError" class="formError" role="status"></small>' +
      soundRow() +
      '<button class=primary>Continue</button>' +
      '<button type="button" onclick="closeM()">Cancel</button></form>',
  )
}
function enter(join, imposter = false) {
  localStorage.nick = $('#nick').value.trim()
  if ($('#soundOn')) setSound($('#soundOn').checked)
  if ($('#entryError')) $('#entryError').textContent = ''
  send(
    join ? 'join' : 'create',
    imposter ? { imposter: true } : null,
    $('#code')?.value.trim().toUpperCase(),
  )
}
function invite() {
  const u = joinLink()
  show(
    '<div class="stack"><h3>Room ' +
      r.code +
      '</h3>' +
      qrCode() +
      '<small>Scan with a phone that has access to this site.</small>' +
      btn(
        'Copy link',
        "navigator.clipboard.writeText('" +
          u +
          "').then(()=>this.textContent='Copied')",
      ) +
      btn('Open TV display', "window.open('/?tv=" + r.code + "','_blank')") +
      primary('Done', 'closeM()') +
      '</div>',
  )
}
const tips = [
  [
    'Check your card privately. Imposters get no word and may get a category hint.',
    'Go around the room. Say one clue out loud without saying the word.',
    'Guess the Imposters together. The party leader reveals the answer.',
  ],
  [
    'Vote in secret. Gain 2 in the minority or lose 1 in the majority. Ties, unanimous votes and missed votes leave scores unchanged.',
    'Between rounds, send a sip for 1 point or a shot for 5. Each friend can receive one offer per round.',
    'At the end, count 1 shot per 10 points, then 1 sip per 2 left. Below zero counts double. For example, −6 and +12 both mean 1 shot and 1 sip. Drinks are optional.',
  ],
  [
    'Tap a slice to preview it. Spin for free or use a pass and pay $50 in play money to skip.',
    'All eight slices stay. Land on a dare and it gets a new prompt for the next spin. Dares are optional.',
    'Highest balance after eight spins wins. A pass earned on your last turn is worth $100 in play money.',
  ],
  [
    'Two chambers are loaded. Score a point for staying clear. With contracts on, score another if your target gets hit.',
    'Make one move per turn. No skipping. Reveal one chamber to everyone, peek privately, swap two players’ chambers or rotate right by one or two seats.',
    'The center counts players out of action points. At 3/3 the chambers are revealed and the round ends.',
  ],
  [
    'Fill in the blank and tap Lock it in before time runs out. Chat opens after the reveal.',
    'Match exactly one person and you each win $300. Match two or more and you each win $100. No match pays nothing.',
    'Capitals, spaces and plurals don’t matter. The party leader can merge two answers that mean the same. First to the goal wins.',
  ],
  [
    'One person sees a secret spot between two extremes. Say an example that fits that spot, without saying the number.',
    'Everyone else drags to their best guess and locks it in. The target appears when everyone has guessed.',
    'Within 5 earns 3 points, within 15 earns 2, and within 25 earns 1. The clue giver gets the rounded average. Two players share a score.',
  ],
  [
    'Two crews play live minigames, a mix of six or the ones the host picks. Type, slice, draw and run. In most of them you have three lives and the last one standing wins. Your points put you on the leaderboard, and your crew scores its average.',
    'Grab beers as you play. Each one is a sip you can give to anybody afterwards. The losing crew drinks too.',
    'The top three win $300, $200 and $100, and the best crew $200 each. A mole may be tripping on purpose. Naming yours pays $200. Moles and drinks can be turned off.',
  ],
  [
    'Two crews race on the same sixteen words. One player on each crew sees which five are theirs and types a one-word clue plus how many words it fits.',
    'Everyone else taps words. A word locks once most of the crew is on it, or after four seconds if nobody argues. Get the number right and you may take a bonus guess: right and they drink, wrong and you drink.',
    'The first crew to find its five words wins the board. Hit the bomb and you lose it on the spot. With two or three players you race the house.',
  ],
]

let queue = Promise.resolve(),
  pending = 0,
  actionLock = false,
  lastPoll = 0,
  retryAt = 0,
  retryCode = ''

// Reconnect with a read only. A spin, vote or message might have succeeded
// before the phone lost reception, so never repeat the command itself.
function connectionStatus(retrying) {
  const title = $('.title')
  if (!title) return
  let status = title.querySelector('.connection')
  if (!retrying) {
    status?.remove()
    return
  }
  if (status) return
  status = document.createElement('small')
  status.className = 'connection'
  status.setAttribute('role', 'status')
  status.textContent = 'Reconnecting…'
  title.appendChild(status)
}

function send(a, x, code = r?.code) {
  const protect = !['poll', 'tv', 'chat', 'react', 'lips'].includes(a)
  if (protect && actionLock) return Promise.resolve(false)
  if (protect) actionLock = true
  const nextButton = a === 'next' && r?.g === 1 && $('.finish .primary')
  const nextLabel = nextButton?.textContent
  if (nextButton) {
    nextButton.textContent = r.round >= r.voteRounds ? 'Counting…' : 'Dealing…'
    nextButton.setAttribute('aria-busy', 'true')
  }
  let payload = {
    a,
    x,
    code,
    key,
    name: localStorage.nick || 'You',
    session: r?.session,
    round: r?.round,
    moveIndex: r?.g === 3 && protect ? r.log.length : undefined,
  }
  pending++
  let job = queue
    .then(() => request(payload))
    .finally(() => {
      if (nextButton?.isConnected) {
        nextButton.textContent = nextLabel
        nextButton.removeAttribute('aria-busy')
      }
      pending--
      if (protect) actionLock = false
    })
  queue = job.catch(() => {})
  return job
}
function gameState(s) {
  if (!s) return ''
  if (s.g === 7) return JSON.stringify(lipsState(s))
  let { messages, reacts, ...game } = s
  // A new vote must not replace a choice under someone's finger.
  if (myAction(s) === 'vote') delete game.total
  if (myAction(s) === 'guess') delete game.total
  // Double Agent counts finished players in place, without a redraw.
  if (s.g === 6) {
    delete game.total
    delete game.locked
  }
  // Likewise, a rival locking in must not remount a half-written word.
  if (myAction(s) === 'answer') {
    delete game.total
    delete game.locked
  }
  return JSON.stringify(game)
}
async function request(payload) {
  let { a } = payload
  const visit = practiceVisit
  try {
    const sentAt = Date.now()
    let res = await fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) throw Error('Server unavailable')
    let s = await res.json()
    if (visit !== practiceVisit) return false
    if (Number.isFinite(s.serverTime)) {
      if (
        !r ||
        r.session !== s.session ||
        r.voteDeadline !== s.voteDeadline ||
        (s.g === 2 && s.spin?.id !== r.spin?.id)
      )
        serverOffset = s.serverTime - (Date.now() + sentAt) / 2
      delete s.serverTime
    }
    lastPoll = Date.now()
    retryAt = 0
    retryCode = ''
    connectionStatus(false)
    if (s.error) {
      if (a === 'pair' && $('#pairError')) {
        $('#pairError').textContent = s.error
        return false
      }
      // Keep the form and everything typed in it.
      if (['join', 'create'].includes(a) && modal.open && $('#entryError')) {
        $('#entryError').textContent = s.error.includes('not found')
          ? 'No room with that code. Check it and try again.'
          : s.error
        return false
      }
      if (!r || s.error.includes('expired')) {
        if (!soloTest) sessionStorage.removeItem('room')
        r = undefined
        chatClose()
        home()
      }
      if (modal.open) closeM()
      notice(s.error)
      return false
    }
    if (['create', 'join', 'duo', 'pair'].includes(a)) {
      closeM()
      if (a !== 'pair') history.replaceState(null, '', '/')
      sessionStorage.room = s.code
    }
    let old = r,
      changed =
        !old ||
        old.g !== s.g ||
        old.session !== s.session ||
        old.code !== s.code,
      newRound = changed || old.round !== s.round
    let newUI = gameState(old) !== gameState(s)
    if (
      modal.open &&
      ((newRound && $('#drinkPicker')) || (s.g === 1 && s.over && !old?.over))
    )
      closeM()
    // Chat is closed while everyone writes, so bring the cue back into view.
    if ([4, 6, 7].includes(s.g) && newRound && messenger.open) chatClose()
    // A live Wheel spin belongs to the room. Other moves animate locally.
    const liveWheel = s.g === 2 && !s.practice && !s.sharedWheel
    const watchSpin =
      liveWheel && (newRound || s.spin?.id !== old?.spin?.id) && isLiveSpin(s)
    const animatedMove = [
      'spin',
      'pass',
      'show',
      'peek',
      'swap',
      'double',
      'rotate',
      'guestMove',
    ].includes(a)
    if (changed) {
      chatClose()
      closeM()
    } else if (
      newUI &&
      !liveWheel &&
      (animatedMove || a === 'vote') &&
      !messenger.open &&
      !modal.open
    )
      await animate(old, s)
    if (visit !== practiceVisit) return false
    if (newRound || s.spin?.id !== old?.spin?.id || s.lastPass)
      landedSpin = null
    if (
      watchSpin ||
      (s.g === 2 &&
        (a === 'spin' || a === 'pass') &&
        s.spin &&
        s.spin.id !== old?.spin?.id &&
        (s.sharedWheel || s.practice))
    )
      landedSpin = s.spin
    if (newRound || old.turn !== s.turn || old.log?.length !== s.log?.length) {
      selected = []
      moveMode = ''
    }
    if (newRound) handoff = ''
    if (newRound || s.cursor !== old?.cursor || s.end) openRole = false
    r = s
    showReactions(s, changed)
    // Count from the visible handoff, after the previous move's animation.
    if (s.practice && s.g === 3 && s.turn !== s.me) lastPoll = Date.now()
    if (s.g === 5 && !newUI && $('.spotCount'))
      $('.spotCount').textContent = spotCount()
    if (s.g === 7 && !newUI) {
      lipsFill()
      updateTurn(old)
    }
    if (newUI) {
      render()
      momentImpact(old, s)
      if (s.g === 7) lipsImpact(old, s)
      if (s.g < 0 || s.end) closeBrief()
      else if (newRound) showBrief()
      if (watchSpin) watchWheelSpin(s)
      if (s.g === 1 && newRound && ['start', 'practice', 'next'].includes(a))
        dealChoices()
      if (a === 'vote' && s.g === 1 && s.end && !old.end) {
        respond(
          $('.voteBar i'),
          [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
          340,
        )
        respond($('.outcome'), [{ opacity: 0.15 }, { opacity: 1 }], 250, 65)
      }
      if (modal.open && $('#passPlay')) updateDealMode()
      if (modal.open && $('#drinkPicker')) enableDrinks()
      updateTurn(old)
    }
    if (changed || JSON.stringify(r.messages) !== JSON.stringify(old?.messages))
      digest(changed)
    return true
  } catch (e) {
    if (visit !== practiceVisit) return false
    if (a === 'pair' && $('#pairError')) {
      $('#pairError').textContent = 'Couldn’t connect. Tap Join game to retry.'
      return false
    }
    if (['join', 'create'].includes(a) && modal.open && $('#entryError')) {
      $('#entryError').textContent = 'Couldn’t connect. Tap Continue to retry.'
      return false
    }
    if (r || a === 'poll' || a === 'tv') {
      retryCode = r?.code || payload.code
      retryAt = Date.now() + 1800
      connectionStatus(true)
      if (!r) notice('Reconnecting to your room…')
    }
    if (!['poll', 'tv'].includes(a))
      notice('Connection lost. Check your move before trying again.')
    return false
  }
}
function tick() {
  updateVoteClock()
  agentTick()
  lipsTick()
  if (!document.hidden) advanceWheel()
  if (pending || document.hidden) return
  if (retryCode) {
    if (Date.now() >= retryAt) send(display ? 'tv' : 'poll', null, retryCode)
    return
  }
  if (r?.practice && r.g === 3 && !r.end && r.turn !== r.me) {
    if (!modal.open && Date.now() - lastPoll >= 800) send('guestMove')
    return
  }
  if (
    [1, 4, 6, 7].includes(r?.g) &&
    !r.end &&
    r.voteDeadline &&
    gameNow() >= r.voteDeadline
  ) {
    send(display ? 'tv' : 'poll')
    return
  }
  const waitingForSpin = r?.g === 2 && !r.end && !landedSpin && r.turn !== r.me
  // Double Agent moves between phases quickly. While a game is on, the live
  // channel already says when the room has moved on.
  const lively = [6, 7].includes(r?.g) && !r.end
  const interval =
    lively && r.g === 6 && agentPlaying(r) && !r.away.includes(r.me) && agentRun
      ? 1500
      : waitingForSpin || lively
        ? 450
        : 850
  if (r && !r.practice && !r.sharedWheel && Date.now() - lastPoll >= interval)
    send(display ? 'tv' : 'poll')
}
window.addEventListener('online', () => {
  retryAt = 0
  if (!pending && r) send(display ? 'tv' : 'poll')
  else tick()
})
messenger.addEventListener('close', () => {
  if (!messenger.open) thread = ''
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (openRole) {
      openRole = false
      render()
    }
    return
  }
  if (thread && messenger.open) refreshThread()
  if (!pending && r && !r.sharedWheel) send(display ? 'tv' : 'poll')
  else tick()
})
app.insertAdjacentHTML('beforebegin', tableArt())
trackChatSize()
const url = new URLSearchParams(location.search),
  pairGame = url.get('game') === 'wheel' ? 2 : 3,
  soloTest = url.get('play') === 'solo' && !url.has('join') && !url.has('tv'),
  requestedMascot = url.get('mascot'),
  previewMascot = Object.hasOwn(titleArt, requestedMascot)
    ? requestedMascot
    : null,
  target = [
    'imposter',
    'majority',
    'wheel',
    'roulette',
    'brain',
    'wavelength',
    'agent',
    'lips',
  ].indexOf(soloTest ? url.get('game') : url.get('play'))
const slug = (text) => text.toLowerCase().replace(/[^a-z]/g, '')
home()
if (url.has('tv')) {
  display = true
  send('tv', null, url.get('tv'))
} else if (/^[a-f0-9]{32}$/.test(url.get('pair') || '')) pairEntry()
else if (url.has('join')) entry(true, url.get('join'))
else if (url.get('play') === 'duo') send('duo')
else if (url.get('play') === 'friends') entry(false)
// Straight to one minigame, for trying it out: &mini=dodgeball
else if (target === 6 && soloTest && url.has('mini'))
  agentSolo(
    arcade.findIndex((game) => slug(game.name) === slug(url.get('mini'))),
  )
else if (target >= 0) pickGame(target)
// Preview links show the title even when a game is saved in this tab.
else if (sessionStorage.room && !previewMascot && !soloTest)
  send('poll', null, sessionStorage.room)
setInterval(tick, 150)
