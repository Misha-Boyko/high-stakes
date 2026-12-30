// Keep the board and header mounted while choosing. Replace only the fixed action strip.
function choose(j) {
  if (actionLock || myAction(r) !== 'move') return
  if (moveMode === 'swap' && j !== selected[0]) {
    selected = [selected[0], j]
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
function rouletteActions() {
  const budget = r.credit[r.me]
  const price = (a, text, cost, note, action = act(a, selected)) =>
    cost > budget
      ? ''
      : btn(
          `${text} ${cash(cost)}${note ? '<small>' + note + '</small>' : ''}`,
          action,
          'move-' + a,
        )
  const arrow = '<span class="toBoard" aria-hidden="true">↑</span>'
  let prompt, buttons
  const cancel = iconBtn('Cancel selection', closeIcon, 'startMove()')
  if (moveMode === 'rotate') {
    prompt = 'Rotate clockwise'
    buttons = price('rotate', '1 step', 2) + price('double', '2 steps', 3)
  } else if (moveMode === 'swap') {
    const ready = selected.length === 2
    prompt = ready
      ? selected.map(chamberName).join(' ↔ ')
      : 'Tap the second chamber ' + arrow
    buttons = ready
      ? price('swap', 'Confirm swap', 4)
      : '<small class="swapSource">Swap · ' +
        chamberName(selected[0]) +
        ' · $4</small>'
  } else if (selected.length) {
    prompt =
      selected[0] === r.me
        ? 'Choose your move'
        : 'Choose a move for ' + chamberName(selected[0])
    buttons =
      price('peek', 'Peek', 2, 'Only you') +
      price('show', 'Reveal', 1, 'Everyone') +
      price('swap', 'Swap', 4, 'Pick another', "startMove('swap')")
  } else {
    prompt = 'Tap a chamber ' + arrow
    buttons =
      budget >= 2
        ? primary('Rotate ↻', "startMove('rotate')")
        : '<small>Reveal for $1</small>'
  }
  const choosing = selected.length || moveMode
  return `<div class="movePrompt${choosing ? '' : ' moveStart'}"><p role="status">${prompt}</p>${choosing ? cancel : ''}</div><div class="row">${buttons}</div>`
}
function roulette() {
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
      const cls = [
        'seat',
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
      const state = value == null ? 'Hidden' : value ? 'Loaded' : 'Clear'
      const label =
        name +
        ' · ' +
        state +
        (personal ? ' · Private' : '') +
        (r.end ? '' : ' · ' + cash(r.credit[j]))
      return `<${tag} data-index="${j}" class="${cls}" aria-label="${label}" style="top:${50 - 31 * Math.cos(angle)}%;left:${50 + 31 * Math.sin(angle)}%" ${mine ? 'aria-pressed="' + selected.includes(j) + '" onclick="choose(' + j + ')"' : ''}>
      <b>${value == null ? '?' : value ? '✹' : '✓'}</b>
      <span><em>${name}</em>${r.end ? '' : '<i class="' + (r.credit[j] < 2 ? 'low' : '') + '">' + cash(r.credit[j]) + '</i>'}</span>
    </${tag}>`
    })
    .join('')
  const hits = r.end
    ? r.result.hits.map((j) => esc(r.names[j])).join(' & ')
    : ''
  const remaining = r.credit[r.me]
  const active = r.end
    ? 'Hit · ' + hits
    : (remaining === 0 ? '$0 left · ' : '') +
      esc(r.names[r.turn]) +
      ' is choosing'
  const title = turnLabel('Your turn · ' + cash(remaining ?? 0), active)
  const target =
    r.target == null
      ? ''
      : `<div class="fact target"><small>Secret target</small><b>${esc(r.names[r.target])}</b></div>`
  const own = r.public[r.me] ?? r.private?.[r.me]
  const facts =
    display || r.end
      ? target
      : `<div class="fact ${own == null ? '' : own ? 'danger' : 'clear'}"><small>Your chamber</small><b>${own == null ? '? Unknown' : own ? '✹ Loaded' : '✓ Clear'}</b></div>${target}`
  const threshold = n === 2 ? 1 : 3
  const center = r.end
    ? '<b>BANG</b>'
    : '<b class="lamps" aria-hidden="true">' +
      many(
        threshold,
        (i) => '<i class="' + (i < zero ? 'lit' : '') + '"></i>',
      ) +
      '</b><small aria-label="' +
      zero +
      ' of ' +
      threshold +
      ' players are broke">broke</small>'
  const board = `<div class="dial chamber cylinder"><div id="disc">${revolverFace(n)}</div><div class="hub">${center}</div>${seats}</div>${display ? '<div class="legend"><span>? Hidden</span><span>✓ Clear</span><span>✹ Loaded</span></div>' : ''}`
  const warning =
    zero === threshold - 1 && mine && remaining <= 4
      ? 'Spending your last dollar ends the round.'
      : ''
  const log = r.log.length
    ? r.ownMove
      ? esc(r.ownMove.line) +
        (r.ownMove.value == null
          ? ''
          : r.ownMove.value
            ? ' · Loaded'
            : ' · Clear')
      : esc(r.log[0])
    : n === 2
      ? 'One is loaded. The first player at $0 ends the round.'
      : 'Two are loaded. The round ends when three players hit $0.'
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
        : `<p>Contract ${r.result.hits.includes(r.target) ? 'won · +1' : 'missed'}</p>`)
    : mine
      ? `<div class="moves">${rouletteActions()}</div>`
      : `<p class="status">${log}</p>`
  const note = mine ? `<p class="status">${warning || log}</p>` : ''
  return `${title}${board}<div class="facts">${facts}</div><div class="moveStage">${stage}</div>${note}`
}

// A flat, inked cylinder to match the rest of the artwork. Player names never rotate.
function revolverFace(n) {
  const flutes = many(n, (j) =>
    rot(
      (360 * (j + 0.5)) / n,
      '<path d="M84 2Q86 27 100 27Q114 27 116 2Z" fill="' +
        ink +
        '"/><path d="M91 9Q93 20 100 20Q107 20 109 9" fill="none" stroke="#7d70ad" stroke-width="2" stroke-linecap="round"/>',
    ),
  )
  const slots = many(n, (j) =>
    rot(
      (j * 360) / n,
      circle(100, 38, 23, ink) +
        circle(100, 38, 20.5, '#fff1ce') +
        circle(100, 38, 17.5, ink),
    ),
  )
  return svg(
    circle(100, 100, 98, ink) +
      circle(100, 100, 95.5, '#fff1ce') +
      circle(100, 100, 90, ink) +
      circle(100, 100, 87.5, '#5a4f86') +
      '<path d="M22 73A83 83 0 0 1 127 22" fill="none" stroke="#8f81c4" stroke-width="4" stroke-linecap="round"/>' +
      flutes +
      slots +
      circle(100, 100, 32, ink) +
      circle(100, 100, 29.5, '#ffcf64') +
      circle(100, 100, 25, ink),
  )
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
    const loaded = s.ownMove?.value ?? s.public[j] ?? s.private[j]
    board.classList.add('in-motion')
    run(
      symbol,
      [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(90deg)' }],
      145,
    )
    await Promise.all(animations)
    seats[j].classList.remove('sel', 'hiddenChamber')
    seats[j].classList.add(loaded ? 'hot' : 'safe')
    symbol.textContent = loaded ? '✹' : '✓'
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
  } else if (event.startsWith('Swapped ')) {
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) {
        if (event !== 'Swapped ' + s.names[a] + ' & ' + s.names[b]) continue
        const p = seats[a].getBoundingClientRect(),
          q = seats[b].getBoundingClientRect()
        const dx = q.left - p.left,
          dy = q.top - p.top
        for (const [j, sign] of [
          [a, 1],
          [b, -1],
        ]) {
          const move = (x, y, scale) =>
            'translate(' +
            sign * x +
            'px,' +
            sign * y +
            'px) scale(' +
            scale +
            ')'
          run(
            seats[j].querySelector('b'),
            [
              { transform: move(0, 0, 1) },
              {
                transform: move(
                  dx * 0.5 - dy * 0.24,
                  dy * 0.5 + dx * 0.24,
                  1.06,
                ),
                boxShadow: '0 0 0 3px #ffcd78,0 0 18px #ffbd5caa',
              },
              { transform: move(dx, dy, 1) },
            ],
            duration,
          )
        }
        tone(430, 0.13, 0.04)
      }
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
