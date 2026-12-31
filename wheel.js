// One room time for the throw, the landing, and the next player's controls.
const watchTime = 4200
let landedSpin = null
function isLiveSpin(state) {
  return (
    state.spin?.at && !state.lastPass && gameNow() < state.spin.at + watchTime
  )
}
function advanceWheel() {
  if (!landedSpin || r?.g !== 2 || r.practice || r.sharedWheel || isLiveSpin(r))
    return
  clearLanding()
  updateTurn(null)
}
function watchWheelSpin(state) {
  // Keep the result private until the wheel has actually landed.
  dismissPrompt()
  animateWheel(null, state, true)
    .catch(() => {
      if (state.spin.id === landedSpin?.id) render()
    })
    .finally(() => {
      if (r?.spin?.id === state.spin.id) syncPrompt()
    })
}
function clearLanding() {
  if (!landedSpin) return
  landedSpin = null
  render()
}
function wheelMessage(item, late = false) {
  if (item === 'Extra pass')
    return late ? 'Last turn. You’re safe.' : 'Get one extra pass.'
  if (item === 'Safe') return 'You’re in the clear.'
  if (item === 'Next player sips')
    return 'The next player gets an optional sip.'
  if (item === 'Everyone else sips')
    return 'Everyone except you gets an optional sip.'
  if (item === 'Take a sip') return 'One optional sip.'
  return item
}
function wheelCopy(title, detail) {
  return `<b>${esc(title)}</b><span>${esc(detail)}</span>`
}
function wheelOutcome(state, spin) {
  const seat = spin.player ?? state.names.indexOf(spin.name)
  const actor = seat === state.me && !state.sharedWheel ? 'You' : spin.name
  const kind = state.wheelKinds[spin.k]
  if (spin.penalty)
    return wheelCopy(actor + ' · ' + spin.penalty.title + ' · Optional', spin.s)
  const challenge = { dare: 'Dare', wild: 'Wild', forfeit: 'Penalty' }[kind]
  if (challenge)
    return wheelCopy(actor + ' landed on ' + challenge + ' · Optional', spin.s)
  if (spin.s === 'Next player sips') {
    const next = (seat + 1) % state.names.length
    return wheelCopy(
      actor + ' · Next player',
      (state.me === next && !state.sharedWheel ? 'You' : state.names[next]) +
        ' · 1 optional sip',
    )
  }
  if (spin.s === 'Take a sip')
    return wheelCopy(actor + ' · Sip', '1 optional sip')
  if (spin.s === 'Everyone else sips')
    return wheelCopy(actor + ' · Safe', 'Everyone else · 1 optional sip')
  if (spin.s === 'Extra pass' && !spin.safe)
    return wheelCopy(actor + ' · Extra pass', 'Use it on a future turn.')
  return wheelCopy(
    actor + ' · Safe',
    spin.safe ? 'Last turn. No pass needed.' : 'Nothing to do this turn.',
  )
}
function previewWedge(index) {
  if (r?.g !== 2 || landedSpin || r.end || actionLock || !r.wheel[index]) return
  $('.wheelInfo').classList.remove('outcomeCopy')
  if (r.wheelKinds[index] === 'forfeit' && r.penalty) {
    $('.wheelInfo').innerHTML = wheelCopy(
      r.penalty.title + ' · Optional',
      r.penalty.text,
    )
    return
  }
  $('.wheelInfo').innerHTML = wheelCopy(
    wheelLabels(r.wheel, r.wheelKinds)[index] + ' · If you land here',
    wheelMessage(
      r.wheel[index],
      r.spinsLeft <= (r.practice ? 1 : r.names.length),
    ),
  )
}
document.addEventListener('click', (event) => {
  const wedge = event.target.closest?.('.spinWheel .wedge')
  if (wedge) previewWedge(Number(wedge.dataset.slice))
})
function wheel() {
  const mine = r.turn === r.me
  const online = !r.sharedWheel && !r.practice
  const done = r.end && !landedSpin
  const active = landedSpin ? landedSpin.name : r.names[r.turn]
  const title = done
    ? 'Round complete'
    : landedSpin
      ? (landedSpin.player === r.me && !r.sharedWheel
          ? 'Your spin'
          : landedSpin.name + '’s spin') +
        ' · ' +
        (8 - r.spinsLeft) +
        ' of 8'
      : mine
        ? 'Your spin'
        : active + ' to spin'
  const top = r.sharedWheel
    ? sharedWheelStatus()
    : done || landedSpin
      ? `<div class="turn">${esc(title)}</div>`
      : turnLabel(esc(title), esc(title))
  if (done) return top + `<p class="wheelRecap">${esc(r.log[0] || '')}</p>`
  const latest = online && r.spin && !r.lastPass
  let info, controls
  if (landedSpin) {
    info = wheelOutcome(r, landedSpin)
    if (online) {
      const next = r.end
        ? 'Final spin'
        : mine
          ? 'You’re up next'
          : esc(r.names[r.turn]) + ' is up next'
      controls = `<small>${next}</small>`
    } else {
      const next = r.end
        ? 'See results'
        : r.sharedWheel
          ? r.names[r.turn] + '’s turn →'
          : 'Continue'
      controls = btn(esc(next), 'clearLanding()', 'primary wheelContinue')
    }
  } else if (mine) {
    const passes = r.passes[r.me]
    info = latest
      ? wheelOutcome(r, r.spin)
      : wheelCopy(
          r.lastPass
            ? r.lastPass.name + ' passed'
            : r.spinsLeft === 1
              ? 'Last spin!'
              : r.spinsLeft + ' spins left',
          'Tap a slice to preview it.',
        )
    controls =
      primary('Spin', act('spin')) +
      (passes
        ? btn('Pass · ' + passes + ' left', act('pass'), 'wheelPass')
        : '')
  } else {
    info = latest
      ? wheelOutcome(r, r.spin)
      : r.log.length
        ? wheelCopy(
            'Last turn · ' +
              r.spinsLeft +
              (r.spinsLeft === 1 ? ' spin left' : ' spins left'),
            r.log[0],
          )
        : wheelCopy('Eight spins', 'Dares refresh when hit.')
    controls = `<small>${r.spinsLeft} ${r.spinsLeft === 1 ? 'spin' : 'spins'} left</small>`
  }
  const items = landedSpin?.before ?? r.wheel
  return (
    top +
    disc(
      items,
      landedSpin?.k,
      r.wheelKinds,
      r.spin?.k,
      landedSpin?.penalty ?? r.penalty,
    ) +
    `<div class="wheelInfo${landedSpin || latest ? ' outcomeCopy' : ''}" role="status">${info}</div><div class="row wheelActions">${controls}</div>`
  )
}

function sharedWheelStatus() {
  const players = r.names
    .map((name, index) => {
      const active = landedSpin
        ? landedSpin.name === name
        : !r.end && index === r.turn
      const caption = esc(name) + (active && !landedSpin ? '’s turn' : '')
      return `<div${active ? ' class="takingSpin" aria-current="step"' : ''}><span>${caption}</span></div>`
    })
    .join('')
  return `<div class="duoPlayers" role="status" aria-atomic="true">${players}</div>`
}

async function animateWheel(old, s, watching = false) {
  const el = $('#disc')
  const spin = s.spin
  if (
    !el?.animate ||
    s.g !== 2 ||
    !spin ||
    (!watching &&
      (old?.g !== 2 ||
        old.spin?.id === spin.id ||
        old.session !== s.session ||
        old.round !== s.round)) ||
    document.hidden ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return
  // A spectator might have missed a turn. Only spin the wheel that was dealt.
  if (
    !watching &&
    (old.wheel.length !== spin.before.length ||
      !spin.before.every((v, i) => v === old.wheel[i]))
  )
    return

  const step = 360 / spin.before.length
  const angle =
    1080 -
    step *
      ((spin.k - (spin.from ?? old?.spin?.k ?? 0) + spin.before.length) %
        spin.before.length)
  const duration = watching ? 2550 : 1780 + angle * 0.42
  const elapsed = watching ? Math.max(0, gameNow() - spin.at) : 0
  if (elapsed >= duration) return
  const dial = el.parentElement
  const pointer = dial.querySelector('.wheelPointer')
  const label = $('.wheelInfo')
  if (label) {
    label.classList.remove('outcomeCopy')
    label.innerHTML = wheelCopy(
      watching && spin.player !== s.me
        ? spin.name + ' is spinning…'
        : 'Spinning…',
      'Watch the red pointer.',
    )
  }
  dial.classList.add('spinning')
  // One continuous throw. Speed rises smoothly, then coasts to zero.
  const sweep = (t) => angle * (1 - (1 + 3 * t) * (1 - t) ** 3)
  // A live disc is rendered at its destination. Animate backwards from that
  // angle, seeking into the same throw on phones that received it later.
  const angles = Array.from(
    { length: 121 },
    (_, i) => sweep(i / 120) - (watching ? angle : 0),
  )
  const frames = (sign) =>
    angles.map((degrees) => ({ transform: `rotate(${degrees * sign}deg)` }))

  // Compute peg times once. Only the slow final pegs deflect the pointer.
  const ticks = []
  for (let arc = step / 2; arc < angle; arc += step) {
    let lo = 0,
      hi = 1
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2
      if (sweep(mid) < arc) lo = mid
      else hi = mid
    }
    ticks.push(hi * duration)
  }
  const flick = [{ offset: 0, transform: 'rotate(0deg)' }]
  const timers = []
  let lastTone = -100
  ticks.forEach((at, i) => {
    if (at > duration * 0.62 && at - ticks[i - 1] > 118) {
      flick.push(
        {
          offset: (at - 32) / duration,
          transform: 'rotate(0deg)',
          easing: 'ease-in-out',
        },
        {
          offset: at / duration,
          transform: 'rotate(-6deg)',
          easing: 'ease-out',
        },
        { offset: (at + 80) / duration, transform: 'rotate(0deg)' },
      )
    }
    if (at <= elapsed || at - lastTone < 66) return
    lastTone = at
    timers.push(
      setTimeout(() => {
        if (el.isConnected && !document.hidden) tone(690, 0.035, 0.028)
      }, at - elapsed),
    )
  })
  const options = { duration, delay: -elapsed, fill: 'forwards' }
  const spinMotion = el.animate(frames(1), options)
  const upright = frames(-1)
  for (const text of el.querySelectorAll('.wheelLabel'))
    text.animate(upright, options)
  const pointerMotion =
    flick.length > 1
      ? pointer?.animate?.(flick, { duration, delay: -elapsed })
      : null
  try {
    await spinMotion.finished
  } catch {
    return
  } finally {
    timers.forEach(clearTimeout)
    pointerMotion?.cancel()
    dial.classList.remove('spinning')
  }
  if (!el.isConnected) return
  if (label) {
    label.classList.add('outcomeCopy')
    label.innerHTML = wheelOutcome(s, spin)
  }
  if (!document.hidden) tone(535, 0.2, 0.047)
}
