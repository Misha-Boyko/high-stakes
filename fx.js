// Impact effects for the big moment in each game. Everything lives in a layer
// that ignores taps, so an effect can never block a move or a new round.
const gold = ['#ffd068', '#fff3c4', '#ffb13d'],
  party = ['#d4ff61', '#8fd3ff', '#ff9188', '#ffd068', '#bfa7ff'],
  blood = ['#ff4b42', '#ff9188', '#ffb954', '#fff3c4']
let bits = [],
  fxFrame = 0,
  fxTime = 0
function fxReady() {
  return (
    !!document.body.animate &&
    !document.hidden &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}
function fxLayer() {
  let layer = $('#fx')
  if (!layer) {
    layer = document.createElement('div')
    layer.id = 'fx'
    layer.setAttribute('aria-hidden', 'true')
    layer.innerHTML = '<canvas></canvas>'
    document.body.append(layer)
  }
  return layer
}
function fxPoint(target) {
  const box = target?.getBoundingClientRect?.()
  return box?.width
    ? { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    : { x: innerWidth / 2, y: innerHeight * 0.45 }
}
function fxPiece(className, style, frames, options) {
  const el = document.createElement('div')
  el.className = className
  Object.assign(el.style, style)
  fxLayer().append(el)
  const done = () => el.remove()
  el.animate(frames, { fill: 'both', ...options }).finished.then(done, done)
  return el
}
function burst(target, { count = 60, colors = party, speed = 760, coin } = {}) {
  const { x, y } = fxPoint(target)
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const v = speed * (0.25 + Math.random() * 0.75)
    bits.push({
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - speed * 0.35,
      size: 5 + Math.random() * 7,
      turn: Math.random() * 6,
      spin: (Math.random() - 0.5) * 16,
      life: 0.9 + Math.random() * 0.7,
      color: colors[i % colors.length],
      coin,
    })
  }
  // A long night of jackpots must not slow down an old phone.
  bits = bits.slice(-220)
  if (fxFrame) return
  const canvas = fxLayer().querySelector('canvas')
  const scale = Math.min(2, devicePixelRatio || 1)
  canvas.width = innerWidth * scale
  canvas.height = innerHeight * scale
  const pen = canvas.getContext('2d')
  if (!pen) {
    bits = []
    return
  }
  fxTime = performance.now()
  fxFrame = requestAnimationFrame(function draw(now) {
    const dt = Math.max(0, Math.min(0.034, (now - fxTime) / 1000))
    fxTime = now
    pen.setTransform(scale, 0, 0, scale, 0, 0)
    pen.clearRect(0, 0, innerWidth, innerHeight)
    bits = bits.filter((b) => (b.life -= dt) > 0 && b.y < innerHeight + 30)
    for (const b of bits) {
      b.vx *= 1 - 1.5 * dt
      b.vy = b.vy * (1 - 1.1 * dt) + 1500 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.turn += b.spin * dt
      const flip = Math.cos(b.turn)
      pen.globalAlpha = Math.min(1, b.life * 3)
      pen.setTransform(scale, 0, 0, scale, b.x * scale, b.y * scale)
      pen.fillStyle = b.color
      if (b.coin) {
        pen.beginPath()
        pen.ellipse(0, 0, Math.abs(flip) * b.size + 1, b.size, 0, 0, 7)
        pen.fill()
      } else {
        pen.rotate(b.turn)
        pen.fillRect(-b.size / 2, -b.size * flip, b.size, b.size * 2 * flip)
      }
    }
    pen.globalAlpha = 1
    fxFrame = bits.length ? requestAnimationFrame(draw) : 0
  })
}
function shockwave(target, color) {
  const { x, y } = fxPoint(target)
  fxPiece(
    'fxRing',
    { left: x + 'px', top: y + 'px', borderColor: color },
    [
      { transform: 'translate(-50%,-50%) scale(.1)', opacity: 1 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 },
    ],
    { duration: 620, easing: 'cubic-bezier(.1,.7,.3,1)' },
  )
}
// One soft pulse. Never strobe.
function flash(color, strength = 0.4) {
  fxPiece(
    'fxFlash',
    { background: color },
    [{ opacity: strength }, { opacity: 0 }],
    {
      duration: 420,
      easing: 'ease-out',
    },
  )
}
function shake(power = 8) {
  const steps = 9
  app.animate(
    Array.from({ length: steps + 1 }, (_, i) => {
      const left = power * (1 - i / steps) ** 1.5
      const side = i % 2 ? 1 : -1
      return {
        transform: `translate(${side * left}px,${(i % 3) * left * 0.45 - left * 0.4}px) rotate(${side * left * 0.05}deg)`,
      }
    }),
    { duration: 430 },
  )
}
function slam(text, color, note = '') {
  document.querySelectorAll('.fxSlam').forEach((el) => el.remove())
  const size = Math.min(23, 165 / Math.max(5, text.length))
  const el = fxPiece(
    'fxSlam',
    { color, fontSize: `min(${size}vw, 24vh, 150px)` },
    [
      { transform: 'scale(3.2) rotate(-13deg)', opacity: 0, offset: 0 },
      { transform: 'scale(.92) rotate(-5deg)', opacity: 1, offset: 0.13 },
      { transform: 'scale(1.04) rotate(-5deg)', opacity: 1, offset: 0.2 },
      { transform: 'scale(1) rotate(-5deg)', opacity: 1, offset: 0.78 },
      { transform: 'scale(1.12) rotate(-5deg)', opacity: 0, offset: 1 },
    ],
    { duration: 1350, easing: 'linear' },
  )
  el.textContent = text
  if (note) {
    const small = document.createElement('small')
    small.textContent = note
    el.append(small)
  }
}
function buzz(pattern) {
  if (!display) navigator.vibrate?.(pattern)
}
function boom(volume = 0.25) {
  if (!sound || !ac) return
  const now = ac.currentTime
  const drum = ac.createOscillator(),
    drumGain = ac.createGain()
  drum.frequency.setValueAtTime(165, now)
  drum.frequency.exponentialRampToValueAtTime(38, now + 0.35)
  drumGain.gain.setValueAtTime(volume, now)
  drumGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45)
  drum.connect(drumGain).connect(ac.destination)
  drum.start()
  drum.stop(now + 0.46)
  const noise = ac.createBufferSource(),
    noiseGain = ac.createGain()
  noise.buffer = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate)
  const data = noise.buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
  noiseGain.gain.value = volume * 0.7
  noise.connect(noiseGain).connect(ac.destination)
  noise.start()
}
function fanfare() {
  ;[523, 659, 784, 1047].forEach((note, i) =>
    setTimeout(() => tone(note, 0.22, 0.05), i * 85),
  )
}

const impacts = {
  jackpot(text, note, at) {
    flash('#ffd068', 0.5)
    shake(13)
    shockwave(at, '#ffd068')
    burst(at, { count: 130, colors: gold, speed: 1050, coin: true })
    slam(text, '#ffd068', note)
    buzz([40, 40, 40, 40, 160])
    boom()
    fanfare()
  },
  win(text, note, at) {
    flash('#d4ff61', 0.28)
    shake(7)
    shockwave(at, '#d4ff61')
    burst(at, { count: 90 })
    slam(text, '#d4ff61', note)
    buzz([30, 40, 90])
    fanfare()
  },
  cash(text, note, at) {
    shockwave(at, '#ffd068')
    burst(at, { count: 36, colors: gold, speed: 620, coin: true })
    slam(text, '#d4ff61', note)
    buzz(35)
    tone(880, 0.2, 0.05)
  },
  bang(text, note, at) {
    flash('#ff3b30', 0.55)
    shake(18)
    for (const spot of [at].flat()) {
      shockwave(spot, '#ff9188')
      burst(spot, { count: 60, colors: blood, speed: 980 })
    }
    slam(text, '#ff6a60', note)
    buzz([180, 50, 90])
    boom(0.4)
  },
  lose(text, note) {
    flash('#ff3b30', 0.3)
    shake(10)
    slam(text, '#ff9188', note)
    buzz(110)
    boom(0.2)
  },
  thud(text, note, color = '#fff9ec') {
    shake(5)
    slam(text, color, note)
    buzz(40)
    boom(0.12)
  },
}
// A missing canvas or a blocked vibration must never lose a server update.
function impact(kind, ...details) {
  if (!fxReady()) return
  try {
    impacts[kind](...details)
  } catch (error) {
    console.warn('Skipped effect', error)
  }
}

function wheelImpact(s, spin) {
  const at = $('.wheelPointer')
  const kind = s.wheelKinds[spin.k]
  if (kind)
    return impact(
      'thud',
      { dare: 'Dare!', wild: 'Wild!', forfeit: 'Penalty!' }[kind],
      '',
      kind === 'forfeit' ? '#8fe0dc' : '#ffb27a',
    )
  if (/^Jackpot/.test(spin.s)) return impact('jackpot', 'Jackpot!', '+$400', at)
  if (spin.s === '+$200') return impact('cash', '+$200', '', at)
  if (spin.s === '−$100') return impact('lose', '−$100')
  if (spin.s === 'Extra pass')
    return impact('cash', spin.cashedIn ? '+$100' : '+1 pass', '', at)
  impact('thud', 'Swapped!', '', '#8fd3ff')
}
function wheelWinner(s) {
  const high = Math.max(...s.score)
  const winners = s.names.filter((_, i) => s.score[i] === high)
  if (winners.length > 1) return impact('thud', 'Tie game!')
  const neutral = display || s.sharedWheel
  if (neutral || s.score[s.me] === high)
    return impact('jackpot', neutral ? winners[0] : 'You win!', cash(high))
  impact('thud', winners[0], 'wins with ' + cash(high))
}
function rouletteImpact(old, s) {
  const seat = (j) => $(`.cylinder .seat[data-index="${j}"] b`)
  if (s.end) {
    const { hits } = s.result
    const at = hits.map(seat)
    if (display || hits.includes(s.me))
      return impact('bang', 'Bang!', display ? '' : 'You got hit', at)
    impact('bang', 'Bang!', 'You survived', at)
    return
  }
  if (s.log.length <= old.log.length) return
  // Only a public reveal is an event for the whole table.
  const line = s.ownMove?.line ?? s.log[0]
  if (!line?.includes(' · Revealed ')) return
  const found = s.public.findIndex(
    (v, j) => v === true && old.public[j] !== true,
  )
  if (found < 0 || !fxReady()) return
  impact('thud', 'Loaded!', '', '#ff9188')
  burst(seat(found), { count: 26, colors: blood, speed: 520 })
}
function majorityImpact(s) {
  // Finishing early ends the game without counting a vote.
  if (s.over || !s.result) return
  const { counts, w } = s.result
  if (w < 0)
    return impact('thud', counts.includes(0) ? 'No split!' : 'Dead even!')
  const at = document.querySelectorAll('.duel button')[w]
  const solo = counts[w] === 1
  if (display || s.voted == null)
    return impact('cash', (w ? 'B' : 'A') + ' wins!', '', at)
  if (s.voted !== w) return impact('lose', pointCount(-s.result.loss))
  impact(
    solo ? 'jackpot' : 'win',
    '+' + pointCount(s.result.award),
    solo ? 'Solo win' : '',
    at,
  )
}
function brainImpact(s) {
  if (s.coop) {
    if (s.over) return impact('lose', 'Game over!')
    const matched = s.result.groups.some((g) => g.seats.length === 2)
    return matched
      ? impact(
          'win',
          'Match!',
          s.coop.streak > 1 ? s.coop.streak + ' in a row' : '',
        )
      : impact('lose', 'Miss!')
  }
  if (s.over)
    return s.winner === s.me || display
      ? impact(
          'jackpot',
          display ? s.names[s.winner] : 'You win!',
          cash(s.score[s.winner]),
        )
      : impact('thud', s.names[s.winner], 'wins the game')
  if (display) return impact('thud', 'Pens down!')
  const mine = s.result.groups.find((g) => g.seats.includes(s.me))
  if (mine?.pay === 300) return impact('win', '+$300', 'Same brain')
  if (mine?.pay) return impact('cash', '+' + cash(mine.pay), 'Too obvious')
  impact('thud', mine ? 'Nobody!' : 'Too slow!')
}
function spotImpact(s) {
  const { awards, guesses } = s.result
  const at = $('.needle')
  // On TV, and for the clue giver, the closest guess is the moment.
  const watching = display || s.me === s.turn
  if (!watching && guesses[s.me] == null) return impact('thud', 'Too slow!')
  const best = watching
    ? Math.max(...awards.filter((_, j) => j !== s.turn))
    : awards[s.me]
  if (best === 3) return impact('win', 'Spot on!', '+3 pts', at)
  if (best) return impact('cash', 'Close!', '+' + pointCount(best), at)
  impact('lose', 'Way off!')
}
// Fire once, only for a phone that watched this round finish.
function momentImpact(old, s) {
  if (!old || old.session !== s.session || old.round !== s.round || old.end)
    return
  if (s.g === 3) return rouletteImpact(old, s)
  if (!s.end) return
  if (s.g === 0) {
    const { spies } = s.result
    impact(
      'bang',
      spies.length > 1 ? 'Imposters!' : 'Imposter!',
      spies.map((j) => s.names[j]).join(' & '),
      $('.game .roleIcon'),
    )
  }
  if (s.g === 1) majorityImpact(s)
  if (s.g === 4) brainImpact(s)
  if (s.g === 5) spotImpact(s)
  if (s.g === 6) agentImpact(s)
}
