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
    'Follow the Leader',
    'Double Agent',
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
  'Guess their pick',
  'Find the mole',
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
        const needsFour = r && r.names.length < 4 && g === 7
        const subtitle = needsFour
          ? '4+ players'
          : needsThird
            ? '3+ players'
            : r && g === 0
              ? 'Out loud'
              : modes[g]
        return `<button ${needsThird || needsFour ? 'disabled' : ''} class="tile tile-${g}" style="--c:${colors[g]}" onclick="pickGame(${g})">${art(g)}<span class="tileText"><strong>${names[g]}</strong><small>${subtitle}</small></span></button>`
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
    ${soloTest ? '<div class="soloFooter"><span>Solo test · Pick a game</span><a href="/?play=friends">Play with friends</a></div>' : primary(icon('M12 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0M1 21c0-8 14-8 14 0M16 4a4 4 0 0 1 0 8M18 15q5 1 5 6') + 'Play with friends', 'friends()')}
  </div>`
}
function friends(game = -1) {
  preferredGame = game
  panel(
    names[game] || 'Play with friends',
    (game === 2 || game < 0
      ? primary('Two players · One phone', "editRules(2, 'duo')")
      : '') +
      btn(
        'Host a room',
        'entry(false)',
        game !== 2 && game >= 0 ? 'primary' : '',
      ) +
      btn('Join with a code', 'entry(true)'),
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
            'Match each other to stay safe. Different answers get an optional drink prompt.',
            'Three misses end the game. Try to beat your best streak.',
          ]
        : tips[g]
    )
      .map((t, i) => `<div class="step"><b>${i + 1}</b><span>${t}</span></div>`)
      .join('') +
      (g === 3
        ? `<small>? Hidden · ✓ Clear · ${cartridge} Loaded<br>Reveal for 1 point or peek privately for 2. Rotate one step for 2 or two steps for 3. Swap two chambers for 4.</small>`
        : '') +
      (g === 1
        ? ''
        : '<small class="pointRules">Drink prompts are optional. At the end, every 10 points counts as a shot, then every 2 left counts as a sip. Negative points count double.</small>') +
      (play
        ? primary('Play', 'launch(' + g + ')')
        : primary('Got it', 'closeM()')),
  )
}
function header() {
  if (r.waiting)
    return `<header><span></span><div class="title"><h2>${names[r.g]}</h2><small>${r.code} · Round ${r.round}</small></div><span></span></header>`
  const roundLabel =
    (r.g === 1 && r.over) || r.finished
      ? 'Game over'
      : 'Round ' +
        r.round +
        ([1, 6].includes(r.g) ? '/' + Math.max(r.round, r.voteRounds) : '')
  const logButton =
    r.g < 0
      ? ''
      : '<button class="turnLogButton" aria-label="Turn log" aria-haspopup="dialog" onclick="turnLog()">Log</button>'
  if (r.practice)
    return `<header><div class="gameTools"><button class="homeShortcut icon" aria-label="All games" onclick="exitRoom()">${icon('M15 5l-7 7 7 7')}</button>${logButton}</div><div class="title"><h2>${names[r.g]}</h2><small>Solo test · ${roundLabel}</small></div>${iconBtn('Game menu', icon('M3 6h18M3 12h18M3 18h18'), 'roomMenu()')}</header>`
  const label =
    r.g < 0 ? (r.quickPair ? 'Play together' : 'Room ' + r.code) : names[r.g]
  const room = r.sharedWheel
    ? 'One phone'
    : r.quickPair
      ? 'Two players'
      : `<button id="queueTag" class="${r.waitingNames?.length ? 'hasQueue' : ''}" aria-label="View players" onclick="playersPanel()">${queueLabel()}</button>`
  const subtitle =
    r.g < 0
      ? ''
      : r.g === 7 && r.phase === 'play'
        ? `<small>${roundLabel}</small>`
        : `<small>${room} · ${roundLabel}</small>`
  const chat =
    !display && !r.sharedWheel && r.g > 0 && (![4, 7].includes(r.g) || r.end)
  return `<header><div class="gameTools">${iconBtn('Game menu', icon('M3 6h18M3 12h18M3 18h18'), 'roomMenu()')}${logButton}</div>
    <div class="title"><h2>${label}</h2>${subtitle}</div>
    ${chat ? '<button id="chat" aria-label="Chat" onclick="inbox()">' + chatIcon + '<span id="badge" aria-live="polite" aria-atomic="true"></span></button>' : '<span></span>'}</header>`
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
    (playing && !r.end && (host || r.sharedWheel)
      ? btn('Pause game', act('pause'), 'pauseGame')
      : '') +
      (!r.practice && !r.sharedWheel
        ? btn(
            'Players · <span id="menuPlayers">' + partyCount() + '</span>',
            'playersPanel()',
          )
        : '') +
      (playing
        ? btn('How to play', 'help(r.g)') +
          (r.g === 1
            ? btn('Leaderboard', 'showMajorityRanks()')
            : btn('Scores', 'historyView()')) +
          btn('Turn log', 'turnLog()')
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
      btn('Sound ' + (sound ? 'on' : 'off'), 'toggle()') +
      (canFinishGame()
        ? btn('Finish game · Final tally', 'confirmTally()')
        : '') +
      (playing && host && r.g === 1 && !r.over && (r.end || r.round > 1)
        ? btn('Finish game', 'confirmTally()')
        : playing && host && !r.sharedWheel && !r.practice
          ? btn(
              (r.g === 1 && r.over) || r.finished
                ? 'Back to lobby'
                : 'End without tally',
              "closeM();send('lobby')",
            )
          : '') +
      btn(
        r.practice || r.sharedWheel ? 'All games' : 'Leave room',
        'exitRoom()',
        'primary',
      ),
  )
}
function exitRoom() {
  if (r?.practice) {
    practiceVisit++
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
  sound = !sound
  roomMenu()
}
function turnLog() {
  panel('Turn log', '<div id="turnFeed" role="log" aria-live="polite"></div>')
  refreshLog()
}
function refreshLog() {
  const feed = $('#turnFeed')
  if (!modal.open || !feed) return
  // A spin is recorded by the server before the wheel stops on the phones.
  const spinning = r.g === 2 && landedSpin && !r.practice && !r.sharedWheel
  const turns = (r.activity ?? []).slice(spinning ? 1 : 0)
  const rows = []
  let round
  function group(n) {
    if (round === n) return
    round = n
    rows.push(`<div class="logRound">Round ${n}</div>`)
  }
  group(r.round)
  if (spinning) rows.push('<p>Wheel spinning…</p>')
  else if (turns[0]?.round !== r.round)
    rows.push(
      '<p>' +
        ([2, 3].includes(r.g)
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
  const offset = feed.scrollTop
  const height = feed.scrollHeight
  feed.innerHTML = rows.join('')
  if (offset > 0) feed.scrollTop = offset + feed.scrollHeight - height
}
function historyView() {
  panel(
    'Scores',
    scoreboard() +
      (r.sharedTallies && !r.finished
        ? r.sharedTallies
            .map(
              ({ now }, j) =>
                `<small>${esc(r.names[j])} · ${drinkCount(now)} this round</small>`,
            )
            .join('')
        : '') +
      (r.end && r.playDrinks && !r.sharedTallies
        ? `<small>Suggested during play · ${drinkCount(r.playDrinks)}</small>`
        : '') +
      (canFinishGame()
        ? primary('Show final tally', "closeM();send('finishGame')")
        : '') +
      (r.result?.contracts
        ?.map(
          (j, k) =>
            `<div class="history">${esc(r.names[k])} targeted ${esc(r.names[j])}${r.result.hits.includes(j) ? ' +1' : ''}</div>`,
        )
        .join('') || '') +
      btn('Turn log', 'turnLog()') +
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
          `<div class="bar line"><span>${esc(r.names[j])}${j === r.me && !r.sharedWheel ? ' (you)' : ''}</span><b>${pointCount(r.score[j])}</b></div>`,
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
  if (state.g === 1 || state.g === 6)
    return state.voted == null &&
      (!state.voteDeadline || gameNow() < state.voteDeadline)
      ? 'vote'
      : ''
  if (state.g === 7) return agentAction(state)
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
    clue: 'Give a clue out loud, then lock it in',
    guess: 'Guess the secret spot',
    ...agentPrompts,
  }[action]
  $('#turnAnnounce').textContent = message
}
function pauseView() {
  const host = r.me === 0 || r.sharedWheel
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
  const ranked = r.g === 1 && !r.waiting
  app.style.setProperty(
    '--accent',
    colors[r.g] || (r.imposterLobby ? colors[0] : 'var(--signal)'),
  )
  if (r.pausedAt != null) {
    app.innerHTML = pauseView()
    return
  }
  const content = r.waiting
    ? waitingRoom()
    : r.g < 0
      ? lobby()
      : r.finished
        ? endScreen()
        : `<section class="game mode-${r.g}${r.end ? ' ended' : ''}">${[spy, majority, wheel, roulette, brain, wavelength, follow, agent][r.g]()}${r.end ? finish() : ''}</section>`
  app.innerHTML = header() + (ranked ? majorityTable(content) : content)
  if (ranked) refreshMajorityRanks()
  updateBadge()
  updateVoteClock()
  refreshLog()
  if (retryCode) connectionStatus(true)
}
function canFinishGame() {
  return (
    r.g >= 0 &&
    r.g !== 1 &&
    !r.finished &&
    r.end &&
    !r.waiting &&
    (r.me === 0 || r.sharedWheel) &&
    (r.g !== 0 || r.result.side) &&
    !landedSpin
  )
}
function drinkCount({ sips, shots }) {
  return (
    [
      shots && (shots === 1 ? '1 shot' : shots + ' shots'),
      sips && (sips === 1 ? '1 sip' : sips + ' sips'),
    ]
      .filter(Boolean)
      .join(' + ') || '0 sips'
  )
}
function endScreen() {
  const host = r.sharedWheel || r.me === 0
  const actions = host
    ? primary('Play again', act('replayGame')) +
      (r.practice || r.sharedWheel
        ? btn('All games', 'exitRoom()')
        : btn('Lobby', act('lobby')))
    : '<small>Waiting for the host</small>'
  return `<section class="game gameTally">${finalTally()}${display ? '' : `<div class="finish">${actions}</div>`}</section>`
}
function finish() {
  if (r.g === 1) return majorityFinish()
  if (r.g === 2 && landedSpin) return ''
  const host = r.sharedWheel || r.me === 0
  if (display)
    return [2, 3].includes(r.g)
      ? '<div class="finish"><small>Check your phones</small></div>'
      : ''
  if (r.g === 0 && !r.result.side)
    return host
      ? `<div class="judgeSide"><b>Who won?</b><div class="row">${btn('Crew', act('scoreImposter', 'crew'))}${btn('Imposters', act('scoreImposter', 'spies'))}</div></div>
      <div class="finish">${primary('Deal again', act('next'))}${btn('Rules', "editRules(0,'next')")}</div>`
      : '<small>Waiting for the host to mark the winner</small>'
  const final = r.over || r.g === 7
  const next = host
    ? final
      ? primary('Final tally', act('finishGame'))
      : primary(r.g === 0 ? 'Deal again' : 'Next round', act('next'))
    : '<small>Waiting for the host</small>'
  const count = r.sharedTallies ? 'Group scores' : drinkCount(r.roundDrinks)
  const note = r.g === 2 ? 'Round' : 'Optional'
  const total = r.sharedTallies
    ? 'View tally'
    : pointCount(r.score[r.me]) + ' ›'
  const status = btn(
    `<b>${count}</b><small>${r.sharedTallies ? '' : note + ' · '}${total}</small>`,
    'historyView()',
    'drinkResult',
  )
  return `<div class="finish">${next}${status}</div>`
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
    'Guess out loud. After the reveal, the host marks the winning side. Each winner earns 1 point.',
  ],
  [
    'Vote in secret. Gain 2 in the minority or lose 1 in the majority. Ties, unanimous votes and missed votes leave scores unchanged.',
    'Between rounds, send a sip for 1 point or a shot for 5. Each friend can receive one offer per round.',
    'At the end, count 1 shot per 10 points, then 1 sip per 2 left. Below zero counts double. For example, −6 and +12 both mean 1 shot and 1 sip. Drinks are optional.',
  ],
  [
    'Start with 1 point. Tap a slice to preview it. Spin for free or spend a pass and 1 point to skip.',
    'All eight slices stay. Land on a dare and it gets a new prompt for the next spin. Dares are optional.',
    'Most points after eight spins wins. A last-turn pass earns 1 point.',
  ],
  [
    'Two chambers are loaded. Score a point for staying clear. With contracts on, score another if your target gets hit.',
    'Make one move per turn. No skipping. Reveal one chamber to everyone, peek privately, swap two players’ chambers or rotate right by one or two seats.',
    'The center counts players out of action points. At 3/3 the chambers are revealed and the round ends.',
  ],
  [
    'Fill in the blank and tap Lock it in before time runs out. Chat opens after the reveal.',
    'Exactly two matching answers are safe and earn 1 point each. Solo or 3+ get an optional drink prompt. Missed answers are neutral.',
    'Capitalization, periods and simple plurals don’t matter. The party leader can merge two answers that mean the same. First to the goal wins.',
  ],
  [
    'Only the clue giver sees the target. Say an example out loud without giving away the number, then tap Lock in clue.',
    'Everyone else has 30 seconds to lock in a guess. The target appears when everyone guesses or time runs out.',
    'Guess within 3 on either side for 3 points. Farther guesses earn 0. The clue giver earns the average points of everyone who guessed. Missed guesses don’t count. Two players share a score.',
  ],
  [
    'One player leads the whole game. The host can choose a leader or let the game pick one.',
    'The leader takes as long as they need to pick A or B in secret. That starts the timer for everyone else to guess.',
    'Your first tap locks in your pick. Each correct guess earns 1 point. The leader earns 1 if anyone matches.',
  ],
  [
    'Check your secret role. Help your crew drill the farthest or quietly hold them back as the mole.',
    'Play six jobs. The captain chooses a Driller whose score counts extra. The last job counts double.',
    'Win 3 points for your crew or 1 for a tie. Identifying the mole earns 2. A false accusation costs 1. A mole who stays hidden and makes their crew lose earns 6.',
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
  const protect = !['poll', 'tv', 'chat'].includes(a)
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
  // Keep the game mounted when someone's phone goes to sleep.
  let { messages, away, memberIds, waitingNames, ...game } = s
  // A new vote must not replace a choice under someone's finger.
  if (myAction(s) === 'vote') delete game.total
  if (myAction(s) === 'guess') delete game.total
  // Likewise, a rival locking in must not remount a half-written word.
  if (s.g === 7 || myAction(s) === 'answer') {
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
    if (s.left) {
      history.replaceState(null, '', '/')
      sessionStorage.removeItem('room')
      r = undefined
      closeM()
      home()
      return true
    }
    if (s.error) {
      if (s.removed) {
        sessionStorage.removeItem('room')
        r = undefined
        landedSpin = null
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
    if (['create', 'join', 'duo', 'pair'].includes(a)) {
      closeM()
      // Copying the browser address works just like sharing the room QR.
      if (a !== 'pair')
        history.replaceState(null, '', a === 'duo' ? '/' : '/?join=' + s.code)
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
      ((newRound && ($('#drinkPicker') || $('.confirmKick'))) ||
        (s.finished && !old?.finished) ||
        (s.g === 1 && s.over && !old?.over))
    )
      closeM()
    // Chat is closed while everyone writes, so bring the cue back into view.
    if ([4, 7].includes(s.g) && newRound && messenger.open) chatClose()
    // A live Wheel spin belongs to the room. Other moves animate locally.
    const liveWheel = s.g === 2 && !s.waiting && !s.practice && !s.sharedWheel
    const watchSpin =
      liveWheel &&
      s.pausedAt == null &&
      (newRound ||
        old?.pausedAt != null ||
        s.spin?.id !== old?.spin?.id ||
        s.spin?.at !== old?.spin?.at) &&
      isLiveSpin(s)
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
    if (changed || s.pausedAt != null) {
      if (s.pausedAt != null) {
        agentPeek = false
        openRole = false
      }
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
    if (s.g === 1 || old?.g === 1) queueDrinkNotices(old, s)
    if (rosterChanged) refreshPlayers()
    // Count from the visible handoff, after the previous move's animation.
    if (s.practice && s.g === 3 && s.turn !== s.me) lastPoll = Date.now()
    if (s.g === 5 && !newUI && $('.spotCount'))
      $('.spotCount').textContent = spotCount()
    if (newUI) {
      render()
      if (watchSpin) watchWheelSpin(s)
      if (
        [1, 6].includes(s.g) &&
        newRound &&
        ['start', 'practice', 'next'].includes(a)
      )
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
  updateVoteClock()
  if (!document.hidden && r?.pausedAt == null) advanceWheel()
  if (pending || document.hidden) return
  if (retryCode) {
    if (Date.now() >= retryAt) send(display ? 'tv' : 'poll', null, retryCode)
    return
  }
  if (r?.pausedAt != null) {
    if (!r.practice && !r.sharedWheel && Date.now() - lastPoll >= 500)
      send(display ? 'tv' : 'poll')
    return
  }
  if (r?.practice && r.g === 3 && !r.end && r.turn !== r.me) {
    if (!modal.open && Date.now() - lastPoll >= 800) send('guestMove')
    return
  }
  if (
    [1, 4, 5, 6, 7].includes(r?.g) &&
    !r.end &&
    r.voteDeadline &&
    gameNow() >= r.voteDeadline
  ) {
    send(display ? 'tv' : 'poll')
    return
  }
  const waitingForSpin = r?.g === 2 && !r.end && !landedSpin && r.turn !== r.me
  const interval =
    waitingForSpin || (r?.g === 7 && !r.waiting && !r.end) ? 450 : 850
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
    'follow',
    'agent',
  ].indexOf(soloTest ? url.get('game') : url.get('play'))
home()
if (url.has('tv')) {
  display = true
  send('tv', null, url.get('tv'))
} else if (/^[a-f0-9]{32}$/.test(url.get('pair') || '')) pairEntry()
else if (url.has('join')) openInvitation(url.get('join'))
else if (url.get('play') === 'duo') send('duo')
else if (url.get('play') === 'friends') entry(false)
else if (target >= 0) pickGame(target)
// Preview links show the title even when a game is saved in this tab.
else if (sessionStorage.room && !previewMascot && !soloTest)
  send('poll', null, sessionStorage.room)
setInterval(tick, 150)
