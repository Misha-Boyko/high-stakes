const $ = (s) => document.querySelector(s),
  app = $('#app'),
  modal = $('#modal'),
  messenger = $('#messenger')
// IDs are also stored in rooms. Keep the gaps for retired games.
const availableGames = [3, 0, 6, 4, 5, 7, 8]
const names = [
    'Imposter',
    null,
    null,
    'Roulette',
    'Same Brain',
    'Wavelength',
    'Follow the Leader',
    'Minigames',
    'Loose Lips',
  ],
  colors = [
    '#bea3ff',
    '#ff8173',
    '#ffbd50',
    '#64e4bf',
    '#78ccff',
    '#ff9cc7',
    '#c6ed76',
    '#ffc698',
    '#ff9aac',
  ],
  ink = '#100f1a',
  cream = '#fff1cf'
const modes = [
  'Spot the bluff',
  null,
  null,
  'Avoid the bullet',
  'Find your pair',
  'Guess the spot',
  'Guess their pick',
  '25 team games',
  'Race to five words',
]
const key = localStorage.player || (localStorage.player = crypto.randomUUID())
let r,
  selected = [],
  moveMode = '',
  display = false,
  sound = false,
  practiceVisit = 0,
  ac,
  tid,
  preferredGame = -1
let serverOffset = 0
function gameNow() {
  return r?.pausedAt ?? Date.now() + serverOffset
}
const pointValue = (n) => (n < 0 ? '−' : '') + Number(Math.abs(n).toFixed(2))
const pointCount = (n) => pointValue(n) + (Math.abs(n) === 1 ? ' pt' : ' pts')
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
  if (r?.g === 7 && r.phase === 'play') resetCrewInput()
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
const minPartySize = (g) => (g === 7 ? 4 : g === 0 ? 3 : 2)
function grid() {
  return (
    '<div class="grid">' +
    (!r || !availableGames.includes(preferredGame)
      ? availableGames
      : [preferredGame, ...availableGames.filter((g) => g !== preferredGame)]
    )
      .map((g) => {
        const minimum = minPartySize(g)
        const short =
          r && r.names.length < minimum && !(g === 0 && r.rules?.passPlay)
        const subtitle = short ? `Needs ${minimum}+ players` : modes[g]
        return `<button ${short ? 'disabled' : ''} class="tile tile-${g}" style="--c:${colors[g]}" onclick="pickGame(${g})">${art(g)}<span class="tileText"><strong>${names[g]}</strong><small>${subtitle}</small></span></button>`
      })
      .join('') +
    '</div>'
  )
}
// Existing silent Tenor GIF (6711643371572864912). A bundled GIF takes precedence.
// Fetch only for the recipient. Keep the glass visible if the image is blocked.
const shotGif =
  '__SHOT_GIF__' || 'https://media.tenor.com/XSSMFi20p5AAAAAM/drake-iceman.gif'
function shotReaction() {
  const reduced = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches
  const gif = reduced
    ? ''
    : `<img alt="" referrerpolicy="no-referrer" src="${shotGif}" onload="this.classList.add('ready')">`
  return `<span class="shotReaction" aria-hidden="true">${gif}<svg viewBox="0 0 68 44">
  <g stroke="#151326" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="34" cy="39" rx="14" ry="2.5" opacity=".4" fill="#151326" stroke="none"/>
    <g class="shotGlass">
      <path d="M19 9h30l-4 27Q34 41 23 36Z" fill="#dcf7fa"/>
      <path d="M21 16q6 4 26 0l-3 16q-10 4-20 0Z" fill="#ff7151" stroke-width="1.8"/>
      <ellipse cx="34" cy="16" rx="12" ry="2.5" fill="#ffa74c" stroke="none"/>
      <ellipse cx="34" cy="8" rx="15" ry="3.5" fill="#c0e3fb"/>
      <path d="M25 13l2 15" stroke="white" stroke-width="3"/>
    </g>
    <path class="shotSpark" d="m8 8 1.7 4.3L14 14l-4.3 1.7L8 20l-1.7-4.3L2 14l4.3-1.7Zm48 14 2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff4ce" stroke-width="1.5"/>
  </g>
 </svg></span>`
}
// Remember just the latest event ID in this tab. Never count or store drinks.
let promptTimer
function dismissPrompt() {
  clearTimeout(promptTimer)
  $('#roundPrompt').replaceChildren()
}
function syncPrompt() {
  if (!r || r.waiting || r.pausedAt != null || display) return dismissPrompt()
  if (messenger.open || modal.open) return
  const { sips, shots, forSeat, forSide } = r.roundDrinks ?? { sips: r.jobSips }
  if (!sips && !shots) return dismissPrompt()
  // Gifts can change a player's round total after the first result appears.
  const gifting = r.g === 7 && r.phase === 'results'
  const event =
    r.g === 8 ? r.board : r.g === 7 ? r.history.length + '-' + sips : r.step
  const id = [r.session, r.round, event, r.me].join('.')
  if (sessionStorage.lastPrompt === id) return
  dismissPrompt()
  sessionStorage.lastPrompt = id
  const who = forSide ?? r.names[forSeat]
  const text =
    (who ? who + ' · ' : '') +
    (shots ? '1 shot' : sips + ' sip' + (sips === 1 ? '' : 's'))
  $('#roundPrompt').innerHTML =
    (shots ? shotReaction() : icon('M4 5h16l-2 16H6L4 5Zm1 6h14M13 11l2-9h5')) +
    `<div><b>${esc(text)}</b><small>${gifting ? 'Round total · Optional' : 'Optional'}</small></div>`
  promptTimer = setTimeout(dismissPrompt, 2800)
}
for (const dialog of [messenger, modal])
  dialog.addEventListener('close', syncPrompt)
const titleArt = '__TITLE_ART__'
function home() {
  dismissPrompt()
  app.style.removeProperty('--accent')
  const mascot = previewMascot || 'cow'
  const title = titleArt[mascot]
  app.innerHTML = `<div class="home">
    <div class="mark" data-mascot="${mascot}">
      <h1><span class="srOnly">High Steaks</span>${title}</h1>
      ${mascot === 'cow' ? '<button class="cowTap" aria-label="Say hi to the cow" onclick="showZach()"></button>' : ''}
    </div>
    ${grid()}
    ${
      soloTest
        ? '<div class="soloFooter"><span>Solo practice</span><a href="/?play=friends">Play with friends</a></div>'
        : `<nav class="homeActions" aria-label="Play options">
        ${primary('Host a room', 'preferredGame = -1; entry(false)')}
        ${btn('Join a room', 'preferredGame = -1; entry(true)')}
        <a href="/?play=solo">Solo</a>
      </nav>`
    }
  </div>`
}
const drinkRules = {
  0: 'Losing side · 1 sip each',
  3: 'Loaded chamber · 1 sip',
  4: 'No exact pair · 1 sip or a shot',
  5: 'Miss by more than 3 · 1 sip',
  6: 'Wrong guess · 1 sip. No matches? The leader joins in.',
  7: 'Losing team · 1 sip each',
  8: 'Lost board · 2 sips. Bomb · 3 sips or a shot.',
}
function friends(game = -1) {
  if (game !== -1 && !availableGames.includes(game)) return
  preferredGame = game
  panel(
    names[game] || 'Play with friends',
    (game >= 0
      ? `<small>${modes[game]} · ${minPartySize(game)}–${maxPlayers} players</small><small>${drinkRules[game]} · Optional</small>`
      : '') +
      primary('Host a room', 'entry(false)') +
      btn('Join with a code', 'entry(true)') +
      (game === 7
        ? '<a class="botPractice" href="/?play=solo&amp;game=minigames">Play with bots</a>'
        : ''),
  )
}
function help(g, play = false) {
  if (!availableGames.includes(g)) return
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
            'Match each other to stay safe. Different answers get an optional drink prompt.',
            'The host chooses how many rounds to play.',
          ]
        : tips[g]
    )
      .map((t, i) => `<div class="step"><b>${i + 1}</b><span>${t}</span></div>`)
      .join('') +
      (g === 3
        ? `<small>? Hidden · ✓ Clear · ${cartridge} Loaded<br>Reveals last 3 seconds. Reveal for 1 point or peek privately for 2. Rotate one step for 2 or two steps for 3. Secretly swap two chambers for 4. A swap hides all open chambers.</small>`
        : '') +
      '<small>All drink prompts are optional.</small>' +
      (play
        ? primary('Play', 'launch(' + g + ')')
        : primary('Got it', 'closeM()')),
  )
}
function drinkLabel(fallback) {
  if (display || r.waiting || r.g < 0) return fallback
  const { sips, shots, forSide } = r.roundDrinks ?? { sips: r.jobSips }
  if (!shots && !sips) return fallback
  const total = shots ? '1 shot' : sips + (sips === 1 ? ' sip' : ' sips')
  return `<b class="drinkLabel">${esc(forSide || 'You')} · ${total}</b>`
}
function header() {
  if (r.waiting)
    return `<header><span></span><div class="title"><h2>${names[r.g]}</h2><small>${r.code} · Round ${r.round}</small></div><span></span></header>`
  const roundLabel =
    r.g === 8
      ? 'Board ' + r.board
      : r.g === 7
        ? 'Round ' + (r.job + 1) + '/' + r.crewRounds
        : 'Round ' +
          r.round +
          ([4, 6].includes(r.g) ? '/' + Math.max(r.round, r.voteRounds) : '')
  const logButton =
    r.g < 0
      ? ''
      : '<button class="turnLogButton" aria-label="Turn log" aria-haspopup="dialog" onclick="turnLog()">Log</button>'
  if (r.practice)
    return `<header><div class="gameTools"><button class="homeShortcut icon" aria-label="All games" onclick="exitRoom()">${icon('M15 5l-7 7 7 7')}</button>${logButton}</div><div class="title"><h2>${names[r.g]}</h2><small>Solo test · ${drinkLabel(roundLabel)}</small></div>${iconBtn('Game menu', icon('M3 6h18M3 12h18M3 18h18'), 'roomMenu()')}</header>`
  const label =
    r.g < 0 ? (r.quickPair ? 'Play together' : 'Room ' + r.code) : names[r.g]
  const room = r.quickPair
    ? 'Two players'
    : `<button id="queueTag" class="${r.waitingNames?.length ? 'hasQueue' : ''}" aria-label="View players" onclick="playersPanel()">${queueLabel()}</button>`
  const subtitle =
    r.g < 0
      ? ''
      : r.g === 7 && r.phase === 'play'
        ? `<small>${roundLabel}</small>`
        : `<small>${room} · ${drinkLabel(roundLabel)}</small>`
  const chat = !display && r.g > 0 && (![4, 7, 8].includes(r.g) || r.end)
  return `<header><div class="gameTools">${iconBtn('Game menu', icon('M3 6h18M3 12h18M3 18h18'), 'roomMenu()')}${logButton}</div>
    <div class="title"><h2>${label}</h2>${subtitle}</div>
    ${chat ? '<button id="chat" aria-label="Chat" onclick="inbox()">' + chatIcon + '<span id="badge" aria-live="polite" aria-atomic="true"></span></button>' : '<span></span>'}</header>`
}
function roomMenu() {
  let playing = r.g >= 0,
    host = r.me === 0
  panel(
    r.practice ? 'Solo test' : r.quickPair ? 'Two players' : 'Room ' + r.code,
    (playing && !r.end && host
      ? btn('Pause game', act('pause'), 'pauseGame')
      : '') +
      (!r.practice
        ? btn(
            'Players · <span id="menuPlayers">' + partyCount() + '</span>',
            'playersPanel()',
          )
        : '') +
      (r.practice && r.g === 7 ? btn('Pick a game', 'leaveCrew()') : '') +
      (playing
        ? btn('How to play', 'help(r.g)') + btn('Turn log', 'turnLog()')
        : '') +
      (host && canRevealSpot()
        ? btn('Reveal guesses early', 'confirmSpotReveal()')
        : '') +
      (host && r.g !== 5
        ? btn(
            'Party rules',
            r.g < 0
              ? r.imposterLobby
                ? 'editRules(0)'
                : 'partyRules()'
              : 'editRules(r.g)',
          )
        : '') +
      (!r.practice && !r.quickPair
        ? btn('Invite or open TV', 'invite()')
        : '') +
      (host && !playing && r.imposterLobby
        ? btn('Choose another game', "closeM();send('lobby')")
        : '') +
      btn('Feed Zach', 'closeM();showZach()', 'feedZach') +
      btn('Sound ' + (sound ? 'on' : 'off'), 'toggle()') +
      (playing && host && !r.practice
        ? btn('Back to lobby', "closeM();send('lobby')")
        : '') +
      btn(r.practice ? 'All games' : 'Leave room', 'exitRoom()', 'primary'),
  )
}
function exitRoom() {
  if (r?.practice) {
    practiceVisit++
    closeM()
    retryCode = ''
    r = undefined
    home()
    return
  }
  sessionStorage.removeItem('room')
  location.replace('/')
}
function toggle() {
  sound = !sound
  roomMenu()
}
function turnLog() {
  panel('Turn log', '<div id="turnFeed" role="log" aria-live="polite"></div>')
  refreshLog()
}
function refreshLog() {
  if (!r || r.g < 0 || r.waiting) return
  const feeds = document.querySelectorAll('#sideFeed, #modal[open] #turnFeed')
  if (!feeds.length) return
  const turns = r.activity ?? []
  const rows = []
  let round
  function group(n) {
    if (round === n) return
    round = n
    rows.push(`<div class="logRound">Round ${n}</div>`)
  }
  group(r.round)
  if (turns[0]?.round !== r.round)
    rows.push(
      '<p>' +
        (r.g === 3
          ? 'Moves will appear here.'
          : 'Results appear after the reveal.') +
        '</p>',
    )
  for (const entry of turns) {
    group(entry.round)
    const seat = r.names.indexOf(entry.name)
    rows.push(`<div class="logRow">
      ${seat < 0 ? '' : memberFace(entry.name, seat)}
      <div>${entry.name ? '<b>' + esc(entry.name) + '</b>' : ''}<span>${esc(entry.text)}</span></div>
    </div>`)
  }
  for (const feed of feeds) {
    const offset = feed.scrollTop
    const height = feed.scrollHeight
    feed.innerHTML = rows.join('')
    if (offset > 0) feed.scrollTop = offset + feed.scrollHeight - height
  }
}
function lobby() {
  if (r.imposterLobby) return imposterLobby()
  let host = r.me === 0
  if (r.quickPair) {
    if (r.names.length === 1)
      return `<section class="lobby"><h3>Waiting for your friend…</h3><p>Open this link on a second phone. ${names[pairGame]} starts when your friend joins.</p>${primary('Copy link', 'copyPair(this)')}</section>`
    return `<section class="lobby">${partyStrip()}${host ? grid() : '<p>Waiting for the party leader…</p>'}</section>`
  }
  const games = !host
    ? '<p>Waiting for the party leader…</p>'
    : r.names.length >= 2
      ? grid()
      : r.rules?.passPlay
        ? primary('Play Imposter', 'pickGame(0)')
        : '<p>Invite a friend to start.</p>'
  return `<section class="lobby">${partyStrip(true)}${games}</section>`
}
function myAction(state) {
  if (
    !state ||
    state.pausedAt != null ||
    state.waiting ||
    state.g < 0 ||
    state.end ||
    state.me < 0
  )
    return ''
  if (state.g === 6 && !state.voteDeadline)
    return state.me === state.guide && state.voted == null ? 'vote' : ''
  if (state.g === 6)
    return state.voted == null &&
      (!state.voteDeadline || gameNow() < state.voteDeadline)
      ? 'vote'
      : ''
  if (state.g === 7) return agentAction(state)
  if (state.g === 8) return lipsAction(state)
  if (state.g === 4)
    return state.answered == null && gameNow() < state.voteDeadline
      ? 'answer'
      : ''
  if (state.g === 0) return ''
  if (state.g === 5) {
    if (!state.clueLocked) return state.me === state.turn ? 'clue' : ''
    return state.me !== state.turn &&
      state.guess == null &&
      gameNow() < state.voteDeadline
      ? 'guess'
      : ''
  }
  return state.me === state.turn ? 'move' : ''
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
    answer: 'Write a short answer',
    move: 'Your turn',
    clue: 'Give a clue out loud, then lock it in',
    guess: 'Guess the secret spot',
    ...agentPrompts,
    ...lipsPrompts,
  }[action]
  $('#turnAnnounce').textContent = message
}
function pauseView() {
  const host = r.me === 0
  const action = host
    ? btn('Resume game', act('resume', r.pausedAt), 'primary resumeGame')
    : `<p>Waiting for ${esc(r.names[0])} to resume.</p>`
  return `<section class="game pauseView">
    <span aria-hidden="true">${art(r.g)}</span>
    <small>${names[r.g]} · Round ${r.round}</small>
    <h3 role="status">Game paused</h3>
    ${action}
  </section>`
}
function render() {
  if (!r) return home()
  app.style.setProperty(
    '--accent',
    colors[r.g] || (r.imposterLobby ? colors[0] : 'var(--signal)'),
  )
  if (r.pausedAt != null) {
    if (r.g === 7) resetCrewInput()
    app.innerHTML = pauseView()
    return
  }
  const content = r.waiting
    ? waitingRoom()
    : r.g < 0
      ? lobby()
      : `<section class="game mode-${r.g}${r.end ? ' ended' : ''}">${[spy, null, null, roulette, brain, wavelength, follow, agent, lips][r.g]()}${r.end ? finish() : ''}</section>`
  const log = $('#sideLog')
  const scroll =
    log?.dataset.session === r.session ? $('#sideFeed')?.scrollTop : 0
  const showLog = r.g >= 0 && !r.waiting
  app.innerHTML =
    header() +
    content +
    (showLog
      ? `<aside id="sideLog" data-session="${esc(r.session)}" aria-label="Turn log">
    <h3>Turn log</h3><div id="sideFeed" tabindex="0"></div>
  </aside>`
      : '')
  updateBadge()
  updateVoteClock()
  refreshLog()
  if (showLog && scroll) $('#sideFeed').scrollTop = scroll
  if (retryCode) connectionStatus(true)
}
function finish() {
  if (r.g === 7 && r.practice)
    return `<div class="finish">${primary(r.crewRounds === 1 ? 'Retry' : 'Play again', "send('next')")}${btn('Pick a game', 'leaveCrew()')}</div>`
  const host = r.me === 0
  if (display)
    return r.g === 3
      ? '<div class="finish"><small>Check your phones</small></div>'
      : ''
  if (r.g === 0 && !r.result.side)
    return host
      ? `<div class="judgeSide"><b>Who won?</b><div class="row">${btn('Crew', act('scoreImposter', 'crew'))}${btn('Imposters', act('scoreImposter', 'spies'))}</div></div>
      <div class="finish">${primary('Deal again', act('next'))}${btn('Rules', "editRules(0,'next')")}</div>`
      : '<small>Waiting for the host to mark the winner</small>'
  const next = !host
    ? '<small>Waiting for the host</small>'
    : r.over
      ? primary('Play again', act('replayGame'))
      : primary(
          r.g === 0 ? 'Deal again' : r.g === 7 ? 'Play again' : 'Next round',
          act('next'),
        )
  const exit =
    host && (r.over || r.g === 7)
      ? r.practice
        ? btn('All games', 'exitRoom()')
        : btn('Lobby', act('lobby'))
      : ''
  return `<div class="finish">${next}${exit}</div>`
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
  const link = location.origin + '/?pair=' + r.code.slice(1)
  return copyRoomLink(button, link)
}
async function copyRoomLink(
  button,
  link = location.origin + '/?join=' + r.code,
) {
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
function entry(join, code = '', error = '') {
  const linked = join && /^[A-Z0-9]{5}$/.test(code)
  const title = linked
    ? 'Join room ' + code
    : join
      ? 'Join a room'
      : 'Host a room'
  show(`<form class="stack" id="roomEntry" data-room="${linked ? code : ''}" onsubmit="event.preventDefault();enter(${join})">
    <h2>${title}</h2>
    <input id="nick" aria-label="Nickname" required maxlength="15" placeholder="Your nickname" value="${esc(localStorage.nick || '')}">
    ${join && !linked ? '<input required id="code" aria-label="Room code" maxlength="5" placeholder="Room code" autocapitalize="characters" value="' + esc(code) + '">' : ''}
    <small id="entryError" role="status">${esc(error)}</small>
    <button class="primary">${join ? 'Join room' : 'Host room'}</button>
    ${!join && url.get('play') === 'friends' ? '<button type="button" onclick="entry(true)">Join with a code</button>' : ''}
    <button type="button" class="cancelEntry" onclick="closeM()">Cancel</button>
  </form>`)
}
function openInvitation(value) {
  const code = value.trim().toUpperCase()
  if (!/^[A-Z0-9]{5}$/.test(code) || !localStorage.nick?.trim()) {
    entry(true, code)
    return
  }
  show(`<div role="status">Joining room ${code}…</div>`)
  send('join', null, code)
}
function enter(join, imposter = false) {
  const name = $('#nick').value.trim()
  if (!name) {
    if ($('#entryError')) $('#entryError').textContent = 'Enter your nickname.'
    return
  }
  localStorage.nick = name
  if ($('#entryError'))
    $('#entryError').textContent = join ? 'Joining…' : 'Opening…'
  send(
    join ? 'join' : 'create',
    imposter ? { imposter: true } : null,
    $('#roomEntry')?.dataset.room || $('#code')?.value.trim().toUpperCase(),
  )
}
function invite() {
  let u = location.origin + '/?join=' + r.code,
    q = qrcode(0, 'M')
  q.addData(u)
  q.make()
  show(
    '<div class="stack"><h3>Room ' +
      r.code +
      '</h3><div id=qr>' +
      q.createSvgTag(4, 4) +
      '</div><div id="inviteRoster">' +
      partyStrip() +
      '</div>' +
      btn('Copy invite link', 'copyRoomLink(this)') +
      btn('Open TV display', "window.open('/?tv=" + r.code + "','_blank')") +
      primary('Done', 'closeM()') +
      '</div>',
  )
}
const tips = [
  [
    'Check your card privately. Imposters get no word and may get a category hint.',
    'Go around the room. Say one clue out loud without saying the word.',
    'Guess out loud. After the reveal, the host marks the winning side. The other side gets a sip prompt.',
  ],
  null,
  null,
  [
    'Two chambers are loaded. A hit means 1 sip. With contracts on, try to get your target hit.',
    'Make one move per turn. No skipping. Reveal one chamber to everyone, peek privately, secretly swap two chambers or rotate right by one or two seats.',
    'The center counts players out of action points. At 3/3 the chambers are revealed and the round ends.',
  ],
  [
    'Fill in the blank and tap Lock it in before time runs out. Chat opens after the reveal.',
    'Exactly two matching answers are safe. A solo answer or a group of three or more gets a drink prompt.',
    'Capitalization, periods and simple plurals don’t matter. The host can merge answers that mean the same thing.',
  ],
  [
    'Only the clue giver sees the target. Say an example out loud without giving away the number, then tap Lock in clue.',
    'Everyone else has 30 seconds to lock in a guess. The target appears when everyone guesses or time runs out.',
    'Land within 3 of the target to stay safe. If everyone who guessed misses, the clue giver also gets a sip prompt.',
  ],
  [
    'Choose the first leader or start at random. The crown moves to the next player each round.',
    'The leader secretly picks A or B with no time limit. Then everyone else guesses what they chose.',
    'Wrong guesses get one optional sip each. If nobody matches, the leader joins in. The reveal lists who drinks.',
  ],
  [
    'Pick a game, build a playlist or choose Mix six. Watch the demo, then tap Ready.',
    'The new games score each team by its average. The final round counts double. Playlists with a classic game use one flag per win instead.',
    'Sip prompts are optional. With collectibles on, grab mugs during a game to give out sips afterwards.',
  ],
  [
    'Find your five words first. Two or three players race the house. Larger groups split into two teams.',
    'Only clue givers see the colors. Give one word and a number. The guessers tap a word to vote. A majority locks it immediately, or the leading pick locks after a short countdown.',
    'You get one bonus guess. A wrong pick ends your turn, and the bomb loses the board. The team with more words wins when time runs out.',
    'Lose a board for 2 sips each. The bomb costs 3 sips each, or 1 shot if enabled. A bonus guess puts 1 sip on the line. Missing a clue deadline costs the giver 1 sip.',
  ],
]

let queue = Promise.resolve(),
  pending = 0,
  actionLock = false,
  lastPoll = 0,
  retryAt = 0,
  retryCode = ''

// Reconnect with a read only. A move, vote or message might have succeeded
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
  const protect = !['poll', 'tv', 'chat', 'lips'].includes(a)
  if (protect && actionLock) return Promise.resolve(false)
  if (protect) actionLock = true
  const nextButton = a === 'next' && r?.g === 6 && $('.finish .primary')
  const nextLabel = nextButton?.textContent
  if (nextButton) {
    nextButton.textContent = 'Dealing…'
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
    moveIndex: r?.g === 3 && protect ? r.log?.length : undefined,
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
  if (s.g === 8 && !s.waiting) return JSON.stringify(lipsState(s))
  // Keep the game mounted when someone's phone goes to sleep.
  let { messages, away, memberIds, waitingNames, ...game } = s
  // A new vote must not replace a choice under someone's finger.
  if (myAction(s) === 'vote') delete game.total
  if (myAction(s) === 'guess') delete game.total
  // Likewise, a rival locking in must not remount a half-written word.
  if (s.g === 7 || myAction(s) === 'answer') {
    delete game.total
    delete game.locked
    delete game.progress
    delete game.myTaps
    delete game.jamUsed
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
        s.g === 3 ||
        r.voteDeadline !== s.voteDeadline
      )
        serverOffset = s.serverTime - (Date.now() + sentAt) / 2
      delete s.serverTime
    }
    lastPoll = Date.now()
    retryAt = 0
    retryCode = ''
    connectionStatus(false)
    // An old room can still be open in another tab after a game retires.
    if (s.left || (s.g >= 0 && !availableGames.includes(s.g))) {
      history.replaceState(null, '', soloTest ? '/?play=solo' : '/')
      if (!soloTest) sessionStorage.removeItem('room')
      r = undefined
      display = false
      chatClose()
      closeM()
      home()
      return true
    }
    if (s.error) {
      if (s.removed) {
        sessionStorage.removeItem('room')
        r = undefined
        chatClose()
        closeM()
        messenger.replaceChildren()
        drafts = {}
        openRole = false
        display = false
        history.replaceState(null, '', '/')
        home()
        updateBadge()
        panel(
          'Removed from room',
          '<div>' + esc(s.error) + '</div>' + primary('All games', 'closeM()'),
        )
        return false
      }
      if (a === 'join' && !r) {
        if (s.error.includes('nickname') || s.error.includes('full')) {
          entry(true, payload.code, s.error)
        } else {
          history.replaceState(null, '', '/')
          entry(true, '', s.error)
        }
        return false
      }
      if (a === 'pair' && $('#pairError')) {
        $('#pairError').textContent = s.error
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
    if (['create', 'join', 'pair'].includes(a)) {
      closeM()
      // Copying the browser address works just like sharing the room QR.
      if (a !== 'pair') history.replaceState(null, '', '/?join=' + s.code)
      sessionStorage.room = s.code
    }
    let old = r,
      changed =
        !old ||
        old.waiting !== s.waiting ||
        old.g !== s.g ||
        old.session !== s.session ||
        old.code !== s.code,
      newRound = changed || old.round !== s.round
    const rosterChanged =
      JSON.stringify(old?.names) !== JSON.stringify(s.names) ||
      JSON.stringify(old?.waitingNames) !== JSON.stringify(s.waitingNames) ||
      JSON.stringify(old?.away) !== JSON.stringify(s.away) ||
      JSON.stringify(old?.memberIds) !== JSON.stringify(s.memberIds)
    let newUI =
      gameState(old) !== gameState(s) ||
      ((s.g < 0 || s.waiting) && rosterChanged)
    if (
      modal.open &&
      ((newRound && $('.confirmKick')) || (s.over && !old?.over))
    )
      closeM()
    // Chat is closed while everyone writes, so bring the cue back into view.
    if ([4, 7, 8].includes(s.g) && newRound && messenger.open) chatClose()
    const animatedMove = [
      'show',
      'peek',
      'swap',
      'double',
      'rotate',
      'guestMove',
    ].includes(a)
    if (changed || s.pausedAt != null) {
      if (s.pausedAt != null) {
        openRole = false
      }
      chatClose()
      closeM()
    } else if (
      newUI &&
      (animatedMove || a === 'vote') &&
      !messenger.open &&
      !modal.open
    )
      await animate(old, s)
    if (visit !== practiceVisit) return false
    if (newRound || old.turn !== s.turn || old.log?.length !== s.log?.length) {
      selected = []
      moveMode = ''
    }
    if (newRound) handoff = ''
    if (newRound || s.cursor !== old?.cursor || s.end) openRole = false
    r = s
    if (rosterChanged) refreshPlayers()
    // Count from the visible handoff, after the previous move's animation.
    if (s.practice && s.g === 3 && s.turn !== s.me) lastPoll = Date.now()
    if (s.g === 5 && !newUI && $('.spotCount'))
      $('.spotCount').textContent = spotCount()
    if (newUI) {
      render()
      syncPrompt()
      if (
        s.g === 6 &&
        !s.waiting &&
        !s.end &&
        s.voteDeadline &&
        (newRound || !old?.voteDeadline)
      ) {
        respond(
          $('.pickReady h3'),
          [
            { transform: 'scale(.92)', opacity: 0.35 },
            { transform: 'scale(1.04)', offset: 0.6 },
            { transform: 'scale(1)', opacity: 1 },
          ],
          350,
        )
      }
      if (s.g === 6 && newRound && ['start', 'practice', 'next'].includes(a))
        dealChoices()
      if (modal.open && $('#passPlay')) updateDealMode()
      updateTurn(old)
    } else if (s.g === 8 && !s.waiting && s.pausedAt == null) {
      lipsFill()
      updateTurn(old)
    }
    if (changed || JSON.stringify(r.messages) !== JSON.stringify(old?.messages))
      digest(changed)
    return true
  } catch (e) {
    if (visit !== practiceVisit) return false
    if (a === 'join' && !r) {
      entry(true, payload.code, 'Couldn’t connect. Tap Join room to retry.')
      return false
    }
    if (a === 'pair' && $('#pairError')) {
      $('#pairError').textContent = 'Couldn’t connect. Tap Join game to retry.'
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
  agentTick()
  lipsTick()
  updateVoteClock()
  if (pending || document.hidden) return
  if (retryCode) {
    if (Date.now() >= retryAt) send(display ? 'tv' : 'poll', null, retryCode)
    return
  }
  if (r?.pausedAt != null) {
    if (!r.practice && Date.now() - lastPoll >= 500)
      send(display ? 'tv' : 'poll')
    return
  }
  if (r?.practice && r.g === 3 && !r.end && r.turn !== r.me) {
    if (!modal.open && Date.now() - lastPoll >= 800) send('guestMove')
    return
  }
  if (
    [4, 5, 6, 7, 8].includes(r?.g) &&
    !r.end &&
    r.voteDeadline &&
    gameNow() >= r.voteDeadline
  ) {
    send(display ? 'tv' : 'poll')
    return
  }
  const interval = [7, 8].includes(r?.g) && !r.waiting && !r.end ? 450 : 850
  if (r && !r.practice && Date.now() - lastPoll >= interval)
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
// An open home tab may predate a release. Recheck it when the user returns,
// without interrupting a room, practice game or an open dialog.
const clientVersion = '__CLIENT_VERSION__'
let checkedHomeAt = 0
async function refreshOldHome() {
  const idle = () =>
    !r && !pending && !document.hidden && !$('dialog[open]') && $('.home')
  if (!idle() || Date.now() - checkedHomeAt < 30000) return
  checkedHomeAt = Date.now()
  try {
    const response = await fetch('/client-version', { cache: 'no-store' })
    if (!response.ok) return
    const latest = await response.text()
    if (
      idle() &&
      /^[a-f0-9]{12}$/.test(latest) &&
      latest !== clientVersion &&
      url.get('v') !== latest
    )
      location.replace('/?' + (soloTest ? 'play=solo&' : '') + 'v=' + latest)
  } catch {
    // An offline home screen can stay open until the next visit.
  }
}
window.addEventListener('pageshow', (event) => {
  if (event.persisted) refreshOldHome()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (r?.g === 7) resetCrewInput()
    if (openRole) {
      openRole = false
      render()
    }
    return
  }
  if (!r) refreshOldHome()
  if (thread && messenger.open) refreshThread()
  if (!pending && r) send(display ? 'tv' : 'poll')
  else tick()
})
app.insertAdjacentHTML('beforebegin', tableArt())
trackChatSize()
const url = new URLSearchParams(location.search),
  pairGame = 3,
  soloTest = url.get('play') === 'solo' && !url.has('join') && !url.has('tv'),
  requestedMascot = url.get('mascot'),
  previewMascot = Object.hasOwn(titleArt, requestedMascot)
    ? requestedMascot
    : null,
  retiredLink = [url.get('game'), url.get('play')].some((slug) =>
    ['wheel', 'duo'].includes(slug),
  ),
  target = [
    'imposter',
    null,
    null,
    'roulette',
    'brain',
    'wavelength',
    'follow',
    'agent',
    'lips',
  ].indexOf(
    (soloTest ? url.get('game') : url.get('play'))
      ?.replace(/^(?:majority|follow-?the-?leader)$/, 'follow')
      .replace(/^loose-?lips$/, 'lips')
      .replace(/^(?:crew(-rush)?|minigames)$/, 'agent'),
  )
home()
if (url.has('tv')) {
  display = true
  send('tv', null, url.get('tv'))
} else if (url.has('join')) openInvitation(url.get('join'))
else if (retiredLink)
  history.replaceState(null, '', soloTest ? '/?play=solo' : '/')
else if (/^[a-f0-9]{32}$/.test(url.get('pair') || '')) pairEntry()
else if (url.get('play') === 'friends') entry(false)
else if (soloTest && target === 7)
  crewPicker(url.get('race') || url.get('mini'))
else if (availableGames.includes(target)) pickGame(target)
// Preview links show the title even when a game is saved in this tab.
else if (sessionStorage.room && !previewMascot && !soloTest)
  send('poll', null, sessionStorage.room)
setInterval(tick, 150)
