// Keep the board and header mounted while choosing. Replace only the fixed action strip.
function choose(j) {
  if (actionLock || myAction(r) !== 'move') return
  if (moveMode === 'show' || moveMode === 'peek') {
    selected = [j]
    return send(moveMode, selected)
  }
  if (moveMode === 'swap') {
    if (!selected.length) selected = [j]
    else if (j === selected[0]) selected = []
    else selected = [selected[0], j]
  } else {
    moveMode = ''
    selected = selected[0] === j ? [] : [j]
  }
  refreshMoves(j)
}
function startMove(mode = '') {
  if (actionLock || myAction(r) !== 'move') return
  moveMode = mode
  if (mode !== 'swap') selected = []
  refreshMoves()
}
function refreshMoves(tapped) {
  const moves = $('.moves')
  if (!moves) return
  for (const seat of document.querySelectorAll('.cylinder .seat')) {
    const index = Number(seat.dataset.index)
    const picked = selected.includes(index)
    seat.classList.toggle('sel', picked)
    seat.setAttribute('aria-pressed', String(picked))
    if (picked && tapped === index) {
      respond(
        seat.querySelector('b'),
        [
          { boxShadow: 'inset 0 0 0 18px #ffca5840' },
          { boxShadow: 'inset 0 0 0 1px #ffca5800' },
        ],
        230,
      )
    }
  }
  moves.innerHTML = rouletteActions()
  respond(moves.querySelector('.row'), [{ opacity: 0.55 }, { opacity: 1 }], 145)
}
function chamberName(j) {
  return j === r.me ? 'You' : esc(r.names[j])
}

// Rear view inside the cylinder. Shared by the board, the flip and Help.
const cartridge = `<svg class="cartridge" aria-hidden="true" viewBox="0 0 48 48">
  <circle cx="24" cy="24" r="23.3" fill="#b96427" stroke="#351b18" stroke-width="1.4"/>
  <circle cx="24" cy="23" r="22" fill="#ffcf6c"/>
  <path d="M3 23A21 21 0 0 1 35 5" stroke="#fff1b3" stroke-width="2.4" fill="none"/>
  <circle cx="24" cy="24" r="19.6" fill="#e89333" stroke="#723516" stroke-width="1.7"/>
  <path d="M6 23A18 18 0 0 1 40 16L10 35Q6 30 6 23" fill="#ffc655"/>
  <path d="M14 39A18 18 0 0 0 42 21Z" fill="#ffbb46"/>
  <g fill="#7a391b"><circle cx="9" cy="24" r="1.55"/><circle cx="39" cy="24" r="1.55"/></g>
  <g fill="none" stroke="#78371a" stroke-width="1.55" stroke-linejoin="round" stroke-linecap="round">
    <path transform="rotate(-15 24 24)" d="M22.3 6.6V11.2M25.7 6.6V11.2M22.3 8.9H25.7"/>
    <path transform="rotate(15 24 24)" d="M25.6 6.6H22.4V8.9H25.6V11.2H22.4"/>
    <path transform="rotate(26 24 24)" d="M22.5 36.7H25.5V41.3H22.5M23 39H25.5"/>
    <path d="M25.5 36.7H22.5V39H25.5V41.3H22.5"/>
    <path transform="rotate(-26 24 24)" d="M22.5 36.7H25.5L23.8 41.3"/>
  </g>
  <circle cx="24" cy="24" r="10.2" fill="#4a271a" stroke="#ffdf82" stroke-width="1.3"/>
  <circle cx="24" cy="24" r="7.7" fill="#9791a0"/>
  <circle cx="24" cy="23" r="6.7" fill="#e7d9c8"/>
  <path d="M19.6 22Q20.6 18.6 24.5 18.6" stroke="#fffcef" stroke-linecap="round" stroke-width="2.1" fill="none"/>
</svg>`

function chamberMark(value) {
  return value == null ? '?' : value ? cartridge : '✓'
}

// Expire in place so a reveal disappearing never cancels a tap or a swap.
let revealTimer
function expireChambers(updateBoard = true) {
  clearTimeout(revealTimer)
  if (r?.g !== 3 || r.waiting || r.end || r.pausedAt != null) return
  const now = gameNow()
  let next = Infinity
  if (r.ownMove?.until <= now) r.ownMove = { line: r.ownMove.line }
  for (let j = 0; j < r.names.length; j++) {
    let expired = false
    for (const visibility of ['public', 'private']) {
      const times = r[visibility + 'Until']
      if (!times?.[j]) continue
      if (times[j] > now) next = Math.min(next, times[j])
      else {
        r[visibility][j] = null
        times[j] = null
        expired = true
      }
    }
    if (!expired || !updateBoard) continue
    const seat = $('.cylinder .seat[data-index="' + j + '"]')
    if (!seat) continue
    const value = r.public[j] ?? r.private?.[j]
    const personal = r.public[j] == null && value != null
    const label = chamberLabel(j, value, personal)
    seat.setAttribute('aria-label', label)
    seat.title = label
    seat.classList.toggle('personal', personal)
    if (value == null) {
      seat.classList.remove('hot', 'safe', 'fleeting')
      seat.classList.add('hiddenChamber')
      seat.querySelector('b').textContent = '?'
    }
  }
  if (Number.isFinite(next))
    revealTimer = setTimeout(expireChambers, Math.ceil(next - now))
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) expireChambers()
})
function chamberLabel(j, value, personal) {
  const state = value == null ? 'Hidden' : value ? 'Loaded' : 'Clear'
  return (
    (j === r.me ? 'You' : r.names[j]) +
    ' · ' +
    state +
    (personal ? ' · Private' : '') +
    (r.end ? '' : ' · ' + pointCount(r.credit[j]))
  )
}

function rouletteActions() {
  const budget = r.credit[r.me]
  const price = (a, text, cost, note, action = act(a, selected)) =>
    cost > budget
      ? ''
      : btn(
          `${text} <span class="moveCost">${pointCount(cost)}</span>${note ? '<small>' + note + '</small>' : ''}`,
          action,
          'move-' + a,
        )
  const arrow = '<span class="toBoard" aria-hidden="true">↓</span>'
  let prompt, buttons
  const cancel = iconBtn('Cancel selection', closeIcon, 'startMove()')
  if (moveMode === 'show' || moveMode === 'peek') {
    const reveal = moveMode === 'show'
    prompt = reveal ? 'Public reveal · 1 pt · 3s' : 'Private peek · 2 pts · 3s'
    buttons =
      (reveal
        ? 'Tap a chamber to show everyone'
        : 'Tap a chamber. Only you’ll see it') +
      ' ' +
      arrow
  } else if (moveMode === 'rotate') {
    prompt = 'Rotate right ↻'
    buttons = price('rotate', '1 step', 2) + price('double', '2 steps', 3)
  } else if (moveMode === 'swap') {
    if (selected.length === 2) {
      prompt = selected.map(chamberName).join(' ↔ ')
      buttons = price('swap', 'Confirm swap', 4)
    } else {
      prompt = 'Secret swap · 4 pts'
      buttons =
        (selected.length ? 'Tap a second chamber' : 'Tap the first chamber') +
        ' ' +
        arrow
    }
  } else if (selected.length) {
    const j = selected[0]
    prompt = j === r.me ? 'Your chamber' : chamberName(j) + '’s chamber'
    buttons =
      price('show', 'Reveal', 1, 'Public · 3s') +
      price('peek', 'Peek', 2, 'You · 3s') +
      price('swap', 'Secret swap', 4, 'Pick another', "startMove('swap')")
  } else {
    prompt = 'Choose one move'
    const option = (mode, label, cost, note) =>
      btn(
        `${label}<small>${note || pointCount(cost)}</small>`,
        `startMove('${mode}')`,
        'move-' + mode,
        cost > budget,
      )
    buttons =
      option('show', 'Reveal', 1, 'Public · 1 pt') +
      option('peek', 'Peek', 2, 'Private · 2 pts') +
      option('swap', 'Secret swap', 4) +
      option('rotate', 'Rotate ↻', 2, '2–3 pts')
  }
  const choosing = selected.length || moveMode
  return `<div class="movePrompt${choosing ? '' : ' moveStart'}"><p role="status">${prompt}</p>${choosing ? cancel : ''}</div><div class="row">${buttons}</div>`
}
function roulette() {
  expireChambers(false)
  const n = r.names.length
  const mine = myAction(r) === 'move'
  const zero = r.credit.filter((c) => !c).length
  const seats = r.names
    .map((_, j) => {
      const angle = (2 * Math.PI * j) / n
      const value = r.end
        ? r.result.hits.includes(j)
        : (r.public[j] ?? r.private?.[j])
      const personal = !r.end && r.public[j] == null && r.private?.[j] != null
      const until =
        !r.end && Math.max(r.publicUntil?.[j] ?? 0, r.privateUntil?.[j] ?? 0)
      const cls = [
        'seat',
        until && 'fleeting',
        Math.cos(angle) > 0.01 && 'above',
        n >= 7 && j === 2 && 'rightFlank',
        n >= 7 && j === n - 2 && 'leftFlank',
        !r.end && !r.credit[j] && 'emptySeat',
        personal && 'personal',
        j === r.turn && !r.end && 'current',
        j === r.me && 'mineSeat',
        selected.includes(j) && 'sel',
        value === true ? 'hot' : value === false ? 'safe' : 'hiddenChamber',
      ]
        .filter(Boolean)
        .join(' ')
      const tag = mine ? 'button' : 'div'
      const name = chamberName(j)
      const label = esc(chamberLabel(j, value, personal))
      const elapsed = until
        ? '--elapsed:' + Math.min(0, until - gameNow() - 3000) + 'ms;'
        : ''
      return `<${tag} data-index="${j}" class="${cls}" aria-label="${label}" title="${label}" style="${elapsed}top:${50 - 31 * Math.cos(angle)}%;left:${50 + 31 * Math.sin(angle)}%" ${mine ? 'aria-pressed="' + selected.includes(j) + '" onclick="choose(' + j + ')"' : ''}>
      <b>${chamberMark(value)}</b>
      <span><em>${name}</em>${r.end ? '' : '<i>' + r.credit[j] + '</i>'}</span>
    </${tag}>`
    })
    .join('')
  const hits = r.end
    ? r.result.hits.map((j) => esc(r.names[j])).join(' & ')
    : ''
  const remaining = r.credit[r.me]
  const active = r.end
    ? 'Hit · ' + hits
    : (remaining === 0 ? 'Out of points · ' : '') +
      esc(r.names[r.turn]) +
      '’s turn'
  const title = turnLabel('Your turn · ' + pointCount(remaining ?? 0), active)
  const target =
    r.target == null
      ? ''
      : `<small class="target">Secret target · ${esc(r.names[r.target])}</small>`
  const threshold = n === 2 ? 1 : 3
  const progress = `${zero} of ${threshold} players out of action points`
  const center = `<div class="hub" role="progressbar" aria-label="Players out of action points" aria-valuenow="${zero}" aria-valuemin="0" aria-valuemax="${threshold}" title="${progress}">
    <b>${zero}/${threshold}</b>
    <div class="ticks">${many(threshold, (i) => `<i class="${i < zero ? 'filled' : ''}"></i>`)}</div>
  </div>`
  const board = `<div class="dial chamber cylinder"><div id="disc">${revolverFace(n)}</div>${center}${seats}</div>`
  const warning =
    zero === threshold - 1 && mine && remaining <= 4
      ? 'Spend your last point to end the round.'
      : ''
  const log = esc(r.log[0] ?? '')
  const stage = r.end
    ? '<h3>' +
      (display
        ? 'Round over'
        : r.result.hits.includes(r.me)
          ? 'You got hit'
          : 'You survived!') +
      '</h3>' +
      (r.target == null
        ? ''
        : `<p>Contract ${r.result.hits.includes(r.target) ? 'won' : 'missed'}</p>`)
    : mine
      ? `<div class="moves">${rouletteActions()}</div>`
      : `<p class="status">${log}</p>`
  const note =
    mine && (warning || log) ? `<p class="status">${warning || log}</p>` : ''
  const info = r.end ? '' : `<div class="roundInfo">${target}${note}</div>`
  return `${title}<div class="moveStage">${stage}</div>${board}${info}`
}

// The flutes, bevels and extractor follow the cylinder. Player names never rotate.
function revolverFace(n) {
  // Paired stops give the metal hard, illustrated streaks of reflected light.
  const finish = (id, stops) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="0.78" y2="1">` +
    stops
      .map(
        ([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`,
      )
      .join('') +
    '</linearGradient>'
  const defs =
    '<defs>' +
    finish('blued', [
      [0, '#8495b6'],
      [0.25, '#47526e'],
      [0.25, '#37415b'],
      [0.45, '#4b5771'],
      [0.45, '#667897'],
      [0.55, '#495872'],
      [0.55, '#323b55'],
      [0.78, '#24253c'],
      [0.78, '#41455f'],
      [1, '#59617a'],
    ]) +
    finish('trim', [
      [0, '#f8fcff'],
      [0.33, '#8398b3'],
      [0.33, '#35374f'],
      [0.58, '#566080'],
      [0.58, '#daeaff'],
      [0.85, '#7f94b2'],
      [0.85, '#d7e4f3'],
    ]) +
    finish('brass', [
      [0, cream],
      [0.32, '#ffbd50'],
      [0.32, '#bb6430'],
      [0.65, '#ffbd50'],
      [0.65, cream],
      [1, '#e39040'],
    ]) +
    finish('groove', [
      [0, ink],
      [0.6, '#232338'],
      [1, '#525c7c'],
    ]) +
    '<mask id="fluted"><rect width="200" height="200" fill="white"/>' +
    many(n, (j) => rot((360 * (j + 0.5)) / n, circle(100, -4, 13, 'black'))) +
    '</mask></defs>'
  const bevel =
    circle(100, 100, 96.5, ink) +
    circle(100, 100, 95, 'url(#trim)') +
    circle(100, 100, 93.5, ink) +
    circle(100, 100, 92, 'url(#blued)') +
    '<path d="M22 55A90 90 0 0 1 34 39M38 35L42 31" stroke="#d2e0f5" stroke-width="1.5" stroke-linecap="round" fill="none"/>' +
    many(n, (j) =>
      rot(
        (360 * (j + 0.5)) / n,
        '<path d="M87 4Q100 24 113 4M95 12L97 32Q100 36 103 32L105 12" stroke="#a1b3d3" stroke-opacity=".58" stroke-width=".9" fill="url(#groove)"/>' +
          `<path d="M97.5 13L99 31" stroke="${ink}" stroke-width="2"/>` +
          circle(100, 51, 3.2, 'url(#trim)') +
          circle(100, 51, 2.6, ink) +
          '<path d="M98 52L102 50" stroke="#8291af" stroke-width="1.4"/>',
      ),
    )
  const slots = many(n, (j) =>
    rot(
      (j * 360) / n,
      circle(100, 38, 23, ink) +
        circle(100, 38, 21.6, 'url(#trim)') +
        circle(100, 38, 20.2, ink) +
        circle(100, 38, 19.5, 'url(#groove)') +
        circle(100, 38, 17.2, '#0b0a15') +
        '<path d="M87 50A17.5 17.5 0 0 0 113 50" stroke="#b4c9e9" stroke-width="1" opacity=".65" fill="none"/>',
    ),
  )
  const center =
    many(n, (j) =>
      rot(
        (360 * (j + 0.5)) / n,
        `<path fill="url(#brass)" stroke="${ink}" stroke-width="1.5" d="M87 74L97 60H103L113 74L114 85H86Z"/>`,
      ),
    ) +
    circle(100, 100, 32, ink) +
    circle(100, 100, 30.7, 'url(#brass)') +
    circle(100, 100, 29, ink) +
    circle(100, 100, 27.5, 'url(#groove)') +
    circle(100, 100, 24.5, ink) +
    many(n, (j) => rot((j * 360) / n, circle(100, 73.2, 1.1, '#ffbd50')))
  return svg(defs + '<g mask="url(#fluted)">' + bevel + '</g>' + slots + center)
}

async function animateRoulette(old, s) {
  const disc = $('.cylinder #disc')
  if (
    !disc?.animate ||
    old.g !== 3 ||
    s.g !== 3 ||
    old.round !== s.round ||
    old.session !== s.session ||
    s.log.length <= old.log.length ||
    s.log
      .slice(0, s.log.length - old.log.length)
      .some((line) => line.endsWith(' · Secret swap')) ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return
  const board = disc.parentElement
  const seats = Array.from(board.querySelectorAll('.seat'))
  const n = seats.length
  if (n !== s.names.length) return
  const closing = s.end && !old.end
  const event = (s.ownMove?.line ?? s.log[0]).slice(
    s.names[old.turn].length + 3,
  )
  const steps = event === 'Rotated +2' ? 2 : event === 'Rotated +1' ? 1 : 0
  const duration = steps === 2 ? 640 : 510
  const animations = []
  const run = (el, frames, ms, delay = 0) => {
    animations.push(
      el
        .animate(frames, {
          duration: ms,
          delay,
          easing: 'cubic-bezier(.23,.76,.25,1)',
          fill: 'forwards',
        })
        .finished.catch(() => {}),
    )
  }
  if (
    selected.length === 1 &&
    (event === 'Private peek' || event.startsWith('Revealed '))
  ) {
    const j = selected[0]
    const symbol = seats[j].querySelector('b')
    const loaded = s.end
      ? s.result.hits.includes(j)
      : (s.public[j] ?? s.private[j])
    if (loaded == null) return
    board.classList.add('in-motion')
    run(
      symbol,
      [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(90deg)' }],
      145,
    )
    await Promise.all(animations)
    seats[j].classList.remove('sel', 'hiddenChamber')
    seats[j].classList.add(loaded ? 'hot' : 'safe')
    symbol.innerHTML = chamberMark(loaded)
    tone(loaded ? 175 : 580, 0.12, 0.04)
    run(
      symbol,
      [{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0deg)' }],
      215,
    )
  } else if (steps) {
    const angle = (steps * 360) / n
    run(
      disc,
      [
        { transform: 'rotate(0deg)' },
        { transform: 'rotate(' + angle + 'deg)' },
      ],
      duration,
    )
    // Counter-rotate the symbols so a check remains readable as the carrier turns.
    const radius = board.clientWidth * 0.31
    seats.forEach((el, j) => {
      const point = (t) => [
        Math.sin((2 * Math.PI * t) / n) * radius,
        -Math.cos((2 * Math.PI * t) / n) * radius,
      ]
      const [x, y] = point(j)
      const frames = Array.from({ length: 17 }, (_, k) => {
        const [u, v] = point(j + (steps * k) / 16)
        return { transform: 'translate(' + (u - x) + 'px,' + (v - y) + 'px)' }
      })
      run(el.querySelector('b'), frames, duration)
    })
    tone(240, 0.09, 0.045)
    if (steps > 1) setTimeout(() => tone(310, 0.1, 0.04), duration * 0.35)
  }
  if (animations.length) {
    board.classList.add('in-motion')
    await Promise.all(animations)
    tone(170, 0.12, 0.07)
  }
  if (closing && board.isConnected) {
    run(
      board.querySelector('.hub'),
      [
        { opacity: 1 },
        { opacity: 0.3, transform: 'translate(-50%,-50%) scale(.82)' },
        { opacity: 1 },
      ],
      400,
    )
    tone(122, 0.36, 0.05)
    await Promise.all(animations)
  }
}
