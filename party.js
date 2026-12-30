const allCategories = '__CATEGORY_LIST__'
let openRole = false,
  handoff = ''
function optionRow(label, id, values, current) {
  return `<label class="bar rule">${label}<select id="${id}" ${id === 'players' ? 'onchange="updateDealMode()"' : ''}>${values.map((n) => `<option ${n === current ? 'selected' : ''} value="${n}">${n}</option>`).join('')}</select></label>`
}
// One setting covers every game with written prompts.
function spiceRow(current = 1) {
  const choices = ['Clean', 'Mixed', 'Dirty']
    .map(
      (label, n) =>
        `<option value="${n}" ${n === current ? 'selected' : ''}>${label}</option>`,
    )
    .join('')
  return `<label class="bar rule">Humor<select id="spice">${choices}</select></label>`
}
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
function imposterEntry() {
  panel(
    'Imposter',
    `<small>Join on your own phones. Everyone gets a private card and says their clue out loud.</small>
    <form class="stack" id="hostImposter" onsubmit="event.preventDefault();enter(false, true)">
      <input id="nick" aria-label="Nickname" required maxlength="15" placeholder="Your nickname" value="${esc(localStorage.nick || '')}">
      <button class="primary">Host a room</button>
    </form>` + btn('Join with a code', 'entry(true)'),
  )
}

// Only people who joined the room get a row. Extra Pass & Play cards are local.
const activeSize = () => r.humans ?? r.names.length
const partyNames = () =>
  r.names.slice(0, activeSize()).concat(r.waitingNames ?? [])
const partyCount = () => partyNames().length + '/' + (r.quickPair ? 2 : 7)
function waitingRoom() {
  return `<section class="waitingRoom">
    <div class="roleIcon">${art(r.g)}</div>
    <h3 role="status">You’re in next round</h3>
    <p>${r.over ? 'Game over. You’ll join when the next game starts.' : r.end ? 'Round finished. Waiting for ' + esc(r.names[0]) + ' to start the next one.' : 'Keep this open. You’ll join automatically.'}</p>
    ${partyStrip()}
    ${btn('Leave room', "send('leaveQueue')", 'leaveQueue')}
  </section>`
}
function queueLabel() {
  return r.waitingNames?.length ? '+' + r.waitingNames.length + ' next' : r.code
}
function memberFace(name, j) {
  const crown =
    j === 0
      ? '<svg class="leaderCrown" aria-hidden="true" viewBox="0 0 26 21"><path d="M5 18 2 5l7 5 4-8 4 8 7-5-3 13Z" fill="#ffbd50" stroke="#14101d" stroke-width="2.5" stroke-linejoin="round"/></svg>'
      : ''
  return `<span aria-hidden="true" class="avatar" style="--av:${colors[j] || '#b1daff'}">${esc([...name][0].toUpperCase())}${crown}</span>`
}
function memberRole(j) {
  return [
    j === 0 && 'Party leader',
    j === r.me && 'You',
    j >= activeSize() && 'Next round',
    r.away?.[j] && 'Away',
  ]
    .filter(Boolean)
    .join(' · ')
}
function partyStrip(inviteButton = false) {
  const people = partyNames()
    .map((name, j) => {
      const role = memberRole(j)
      const label = esc(name + (role ? ' · ' + role : ''))
      return `<button class="playerChip${j === r.me ? ' mine' : ''}${r.away?.[j] ? ' away' : ''}" aria-label="${label}" title="${label}" onclick="playersPanel()">
      ${memberFace(name, j)}<span class="chipName">${esc(name)}</span>
      ${r.away?.[j] ? '<small>Away</small>' : j >= activeSize() ? '<small class="upNext">Next</small>' : ''}</button>`
    })
    .join('')
  return `<div class="partyStrip">
    <div class="partyBar">
      <button class="partyCount" onclick="playersPanel()" aria-haspopup="dialog">Players <b>${partyCount()}</b></button>
      ${!display ? btn(r.me === 0 ? 'Manage' : 'View all', 'playersPanel()', 'managePlayers') : ''}
      ${inviteButton && !display ? btn('Invite', 'invite()', 'inviteParty') : ''}
    </div>
    <div class="joinedPlayers" aria-live="polite">${people}</div>
  </div>`
}
function playerRows() {
  return partyNames()
    .map((name, j) => {
      const role = memberRole(j)
      return `<div class="memberRow${j === r.me ? ' mine' : ''}">${memberFace(name, j)}
      <div class="memberName"><b>${esc(name)}</b>${role ? '<small>' + role + '</small>' : ''}</div>
      ${r.me === 0 && j > 0 ? `<button class="kick" aria-label="Kick ${esc(name)}" onclick="confirmKick(${j})">Kick</button>` : ''}
    </div>`
    })
    .join('')
}
function playersPanel() {
  panel(
    `Players <span id="partyCount">${partyCount()}</span>`,
    `<div id="playerRows" aria-live="polite">${playerRows()}</div>`,
  )
}
function refreshPlayers() {
  const tag = $('#queueTag')
  if (tag) {
    tag.textContent = queueLabel()
    tag.classList.toggle('hasQueue', !!r.waitingNames?.length)
  }
  if (!modal.open) return
  if ($('#playerRows')) {
    $('#partyCount').textContent = partyCount()
    $('#playerRows').innerHTML = playerRows()
  }
  if ($('#inviteRoster')) $('#inviteRoster').innerHTML = partyStrip()
  if ($('#menuPlayers')) $('#menuPlayers').textContent = partyCount()
}
function confirmKick(j) {
  const id = r.memberIds?.[j]
  if (r.me !== 0 || !id || j === 0) return
  const name = partyNames()[j]
  panel(
    'Kick player?',
    `
    <div class="memberRow${j === r.me ? ' mine' : ''}">${memberFace(name, j)}<b class="memberName">${esc(name)}</b></div>
    <div>They won’t be able to rejoin this room from this browser.</div>
    ${r.g >= 0 && j < activeSize() ? '<b class="gameWarning">This ends the game and takes everyone back to the lobby.</b>' : ''}
    <div class="row kickActions">${btn('Cancel', 'playersPanel()')}<button class="confirmKick">Kick player</button></div>`,
  )
  const button = $('.confirmKick')
  button.onclick = async () => {
    button.disabled = true
    const ok = await send('kick', { id })
    if (ok && modal.open && button.isConnected) closeM()
    button.disabled = false
  }
}
function imposterLobby() {
  const leader = r.me === 0
  const shared = leader && r.rules.passPlay
  const ready = shared || r.humans >= 3
  const action = ready
    ? primary('Deal cards', 'launch(0,r.rules)')
    : primary('Invite players', 'invite()')
  return `<section class="imposterLobby">
    <div class="roleIcon">${art(0)}</div>
    <h3>Imposter</h3>
    ${shared ? '<p>Pass &amp; Play · ' + r.rules.players + ' players</p>' : ''}
    ${partyStrip()}
    ${
      leader
        ? `<small>${shared ? 'Pass your phone around for the private cards.' : ready ? 'Everyone gets a card on their own phone.' : 'You need at least 3 players to deal.'}</small>
        ${action}
        <div class="row">${ready && !shared && r.humans < 7 ? btn('Invite', 'invite()') : ''}${btn('Party rules', 'editRules(0)')}</div>`
        : `<small>Waiting for ${esc(r.names[0])} to deal.</small>`
    }
  </section>`
}

function updateDealMode() {
  const pass = $('#passPlay')
  if (!pass) return
  const count = r.humans ?? r.names.length
  const players = $('#players')
  players.disabled = !pass.checked
  players.closest('label').hidden = !pass.checked
  for (const option of players.options)
    option.disabled = Number(option.value) < count
  if (Number(players.value) < count) players.value = count
  const shared = pass.checked
  const n = shared ? Number(players.value) : r.practice ? 7 : count
  const max = Math.max(1, n - 1)
  const field = $('#imposters')
  for (const option of field.options) {
    option.disabled = option.hidden = Number(option.value) > max
  }
  if (Number(field.value) > max) field.value = max
  const task = $('#applyRules').dataset.task
  const needsPlayers = !shared && n < 3
  $('#modeTip').textContent = shared
    ? 'Everyone takes a turn on the party leader’s phone.'
    : needsPlayers
      ? 'Invite at least 3 players, including yourself. Everyone uses their own phone.'
      : 'All ' + n + ' players get private cards on their own phones.'
  if (task !== 'save')
    $('#applyRules').textContent = needsPlayers
      ? 'Return to lobby'
      : 'Deal cards'
  poolStatus()
}

function partyRules() {
  if (r.me !== 0) return
  panel(
    'Party rules',
    '<small>Only the party leader can change these settings.</small>' +
      names
        .map((title, g) => btn(title, 'editRules(' + g + ', "save")'))
        .join(''),
  )
}
function pickGame(g) {
  if (soloTest && !r) return send('practice', { g })
  if (!r) return g === 0 ? imposterEntry() : friends(g)
  if (r?.g === -1) return editRules(g, 'play')
  return launch(g)
}
function editRules(g, task = 'save') {
  if (r && r.me !== 0 && !r.sharedWheel) return
  if (g === 5) return help(g, task === 'play')
  const options = r?.rules ?? {}
  let content = ''
  if (g === 0) {
    const cats = options.categories || allCategories
    const shared = options.passPlay
    content =
      `<label class="bar rule passSetting">Pass &amp; Play<input id="passPlay" type="checkbox" role="switch" onchange="updateDealMode()" ${shared ? 'checked' : ''}></label>
      <small id="modeTip"></small>` +
      optionRow('Players', 'players', range(3, 7), options.players ?? 7) +
      optionRow('Imposters', 'imposters', range(1, 6), options.imposters ?? 1) +
      `<label class="bar rule">Give Imposters a category hint<input id="hint" type="checkbox" ${options.hint === false ? '' : 'checked'}></label>
   <details class="categories"><summary>Categories <b id="poolSize"></b></summary><div class="row">${btn('All', "filterPool('all')", 'quiet') + btn('Clear', "filterPool('none')", 'quiet') + btn('Shuffle', "filterPool('one')", 'quiet')}</div><div class="categoryGrid">
   ${allCategories.map((s, j) => `<label><input type="checkbox" value="${j}" onchange="poolStatus()" ${cats.includes(s) ? 'checked' : ''}>${esc(s)}</label>`).join('')}</div></details>`
  } else if (g === 1) {
    content =
      '<small>Minority +2 · Majority −1<br>Final tally · 10 points per shot, then 2 per sip. Below zero counts double. Drinks are optional.</small>' +
      optionRow(
        'Rounds',
        'voteRounds',
        [5, 10, 15, 20],
        options.voteRounds ?? 10,
      ) +
      `<label class="bar rule">Voting time<select id="voteSeconds">${[15, 30, 60, 0].map((n) => `<option value="${n}" ${n === (options.voteSeconds ?? 30) ? 'selected' : ''}>${n ? n + ' sec' : 'No time limit'}</option>`).join('')}</select></label>` +
      spiceRow(options.spice)
  } else if (g === 7) {
    content = agentRules(options)
  } else if (g === 6) {
    content =
      '<small>Majority Loses questions. Match the same leader’s pick for 1 point each.</small>' +
      (task === 'play'
        ? `<label class="bar rule">Leader<select id="guideSeat"><option value="-1">Random</option>${r.names.map((name, j) => `<option value="${j}">${esc(name)}${j === r.me ? ' (you)' : ''}</option>`).join('')}</select></label>`
        : '') +
      optionRow(
        'Rounds',
        'followRounds',
        [5, 10, 15],
        options.followRounds ?? 5,
      ) +
      optionRow(
        'Seconds to guess',
        'followSeconds',
        [10, 15, 30, 60],
        options.followSeconds ?? 30,
      ) +
      spiceRow(options.spice)
  } else if (g === 2) {
    content =
      '<small>Start with 1 point. Pass for 1 point. Most points after eight spins wins. A loss suggests 1 optional sip.</small>' +
      optionRow('Starting passes', 'passes', [0, 1, 2], options.passes ?? 1) +
      spiceRow(task === 'duo' ? 0 : options.spice)
  } else if (g === 4) {
    const pair = r.names.length === 2
    content =
      (pair
        ? '<small>Match to stay safe. Different words get an optional drink prompt. Three misses end the game.</small>'
        : '<small>Pairs are safe and earn 1 point each. Solo and 3+ get an optional sip.</small>') +
      `<label class="bar rule">Suggest a shot instead of a sip<input id="brainShot" type="checkbox" ${options.brainShot ? 'checked' : ''}></label>` +
      `<label class="bar rule">Writing time<select id="writeSeconds">${[10, 20, 30, 45, 60].map((n) => `<option value="${n}" ${n === (options.writeSeconds ?? 30) ? 'selected' : ''}>${n} sec</option>`).join('')}</select></label>` +
      spiceRow(options.spice) +
      (pair
        ? ''
        : optionRow('Points to win', 'goal', [3, 5, 8], options.goal ?? 5))
  } else {
    content =
      (r.names.length === 2
        ? '<small>One chamber is loaded. The first player out of points triggers the reveal.</small>'
        : '<small>Two chambers are loaded. The round ends when three players run out of points.</small>') +
      optionRow(
        'Action points per round',
        'credits',
        [6, 10, 14],
        options.credits ?? 6,
      ) +
      `<label class="bar rule">Secret contracts<input id="contracts" type="checkbox" ${options.contracts ? 'checked' : ''}></label><small>A contract earns you a bonus point if your target gets hit.</small>`
  }
  const action =
    task === 'save' ? 'Save rules' : g === 0 ? 'Deal cards' : 'Start game'
  const tip =
    task === 'save' && r?.g === g
      ? '<small>Changes apply next round.</small>'
      : ''
  panel(
    names[g],
    content +
      tip +
      `<button id="applyRules" data-task="${task}" class="primary" onclick="applyRules(${g},'${task}')">${action}</button>`,
  )
  if (g === 0) updateDealMode()
}
function categoryPool() {
  return Array.from(
    modal.querySelectorAll('.categoryGrid input:checked'),
    (e) => allCategories[Number(e.value)],
  )
}
function poolStatus() {
  const pool = categoryPool()
  $('#poolSize').textContent =
    pool.length === allCategories.length
      ? 'All'
      : pool.length === 1
        ? pool[0]
        : pool.length
          ? pool.length + ' selected'
          : 'Choose one'
  $('#applyRules').disabled = !pool.length
}
function filterPool(mode) {
  const choices = modal.querySelectorAll('.categoryGrid input')
  let prior = categoryPool()
  const others = allCategories.filter(
    (c) => prior.length !== 1 || c !== prior[0],
  )
  let chosen = others[Math.floor(Math.random() * others.length)]
  choices.forEach(
    (el, j) =>
      (el.checked =
        mode === 'all' || (mode === 'one' && allCategories[j] === chosen)),
  )
  poolStatus()
}
function applyRules(g, task) {
  const values = {}
  for (let el of modal.querySelectorAll('.rule input, .rule select')) {
    if (!el.disabled)
      values[el.id] = el.type === 'checkbox' ? el.checked : Number(el.value)
  }
  if (g === 0) values.categories = categoryPool()
  closeM()
  if (task === 'duo') return send('duo', { settings: values })
  if (task === 'save') return send('rules', values)
  if (task === 'next') return send('next', { settings: values })
  if (g === 0 && task === 'play' && !values.passPlay && r.humans < 3)
    return send('lobby', { imposter: true, settings: values })
  return launch(g, values)
}
function launch(g, settings) {
  closeM()
  if (!r) return g === 0 ? imposterEntry() : friends(g)
  return send('start', { g, settings })
}
// Keep the secret out of the concealed card, even during a gesture.
// Only a completed swipe or the button's native click reveals it.
let cardStroke
document.addEventListener('pointerdown', (event) => {
  const card = event.target.closest?.('.roleCard:not(.faceUp)')
  if (!card || !event.isPrimary || event.button !== 0 || handoff || actionLock)
    return
  if (event.isTrusted) card.setPointerCapture?.(event.pointerId)
  cardStroke = {
    card,
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    distance: 0,
    bounds: card.getBoundingClientRect(),
  }
})
document.addEventListener('pointermove', (event) => {
  const stroke = cardStroke
  if (!stroke || event.pointerId !== stroke.id) return
  const { card, bounds } = stroke
  const { clientX: x, clientY: y } = event
  stroke.distance += Math.hypot(x - stroke.x, y - stroke.y)
  stroke.x = x
  stroke.y = y
  card.classList.add('rubbing')
  card.style.setProperty('--dust-x', x - bounds.left + 'px')
  card.style.setProperty('--dust-y', y - bounds.top + 'px')
  card.style.setProperty(
    '--dust-radius',
    Math.min(150, 22 + stroke.distance) + 'px',
  )
})
function finishStroke(event) {
  const stroke = cardStroke
  if (!stroke || stroke.id !== event.pointerId) return
  cardStroke = null
  const { card, distance } = stroke
  card.classList.remove('rubbing')
  if (
    event.type !== 'pointerup' ||
    distance < 22 ||
    !card.isConnected ||
    openRole
  )
    return
  // A captured touch may synthesize a click on the old button after pointerup.
  card.addEventListener('click', (e) => e.stopImmediatePropagation(), {
    capture: true,
    once: true,
  })
  flipCard()
}
document.addEventListener('pointerup', finishStroke)
document.addEventListener('pointercancel', finishStroke)
function flipCard() {
  if (
    actionLock ||
    handoff ||
    document.hidden ||
    r?.g !== 0 ||
    r.end ||
    display ||
    !$('.roleCard')
  )
    return
  const focused = document.activeElement === $('.roleCard')
  openRole = !openRole
  render()
  if (openRole)
    respond(
      $('.faceUp strong'),
      [
        { opacity: 0, transform: 'scale(.95)', filter: 'blur(3px)' },
        { opacity: 1, transform: 'scale(1)', filter: 'blur(0)' },
      ],
      220,
    )
  if (focused) $('.roleCard')?.focus({ preventScroll: true })
}
async function passCard() {
  if (actionLock || handoff === 'pending') return
  openRole = false
  handoff = 'pending'
  render()
  const from = r.cursor
  const ok = await send('passCard', from)
  handoff = ok && r?.cursor !== from ? '' : 'retry'
  if (r?.g === 0) render()
}
function revealPrompt() {
  openRole = false
  render()
  panel(
    'Reveal roles?',
    '<p>Everyone will see the word and the Imposters. Finish guessing out loud first.</p>' +
      primary('Reveal now', "closeM();send('reveal')") +
      btn('Keep playing', 'closeM()'),
  )
}
function spy() {
  const local = r.passPlay,
    host = r.me === 0,
    done = local && r.cursor >= r.names.length
  if (local && handoff === 'pending') return '<p role="status">Hiding card…</p>'
  if (local && handoff === 'retry')
    return primary('Retry handoff', 'passCard()')
  const amount = r.count + ' Imposter' + (r.count === 1 ? '' : 's')
  const who = esc(r.names[r.first])
  if (r.end) {
    return `<div class="roleIcon">${art(0)}</div><small>${r.result.spies.length === 1 ? 'Imposter' : 'Imposters'}</small><h3>${r.result.spies.map((j) => esc(r.names[j])).join(' & ')}</h3><p>The word was <b>${esc(r.result.word)}</b>.</p>${r.result.side ? `<b class="sideWin">${r.result.side === 'spies' ? 'Imposters' : 'Crew'} won · +1 pt each</b>` : ''}`
  }
  const lead =
    host && (!local || done)
      ? btn('Reveal roles', 'revealPrompt()', 'reveal')
      : ''
  const talk =
    r.practice && !local
      ? '<div class="talk"><b>Try your private card</b><p>In a group, clues are spoken aloud. Reveal the roles when you’re ready.</p></div>'
      : `<div class="talk"><b>${who} starts</b><p>Give one clue each out loud. Then guess who’s bluffing.</p></div>`
  if (local && !host && !done)
    return `<div class="roleIcon">${art(0)}</div><h3>Pass &amp; Play</h3><p>Check your card on ${esc(r.names[0])}’s phone.</p><small>${r.cursor} of ${r.names.length} cards seen</small>`
  if (display || done)
    return `<div class="roleIcon">${art(0)}</div><small>${amount}</small>${talk}${lead}`
  const player = local ? esc(r.names[r.cursor]) : 'Your card'
  const hidden = `<span class="cardDust" aria-hidden="true"></span><span class="roleIcon">${art(0)}</span><strong>${player}</strong><span>Swipe or tap to reveal</span>`
  const revealed =
    openRole &&
    `<span>${r.secret === 'Imposter' ? 'You’re an' : 'Your word'}</span><strong>${esc(r.secret)}</strong><span>${r.hint ? 'Hint · ' + esc(r.hint) : r.secret === 'Imposter' ? 'Blend in with the others' : 'Keep the word secret'}</span>`
  const card = btn(
    openRole ? revealed : hidden,
    'flipCard()',
    'roleCard ' + (openRole ? 'faceUp' : ''),
  )
  const instructions = local
    ? openRole
      ? primary(
          r.cursor + 1 === r.names.length ? 'Hide and start' : 'Hide and pass',
          'passCard()',
        )
      : `<p>Hand the phone to ${player}.</p>`
    : talk + lead
  return `<small>${local ? r.cursor + 1 + ' / ' + r.names.length + ' · ' : ''}${amount}</small>${card}${instructions}`
}
