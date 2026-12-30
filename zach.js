// Keep a hoof planted while the body goes past it, then swing it forward.
// The far legs are half a stride behind their near-side counterparts.
const zachFeet = [
  [225, 444, 0.5],
  [515, 444, 0.75],
  [151, 454, 0],
  [448, 454, 0.25],
]
const walkTime = 2200
function zachPose(elapsed, distance, exitTime = 0) {
  const leaving = exitTime > 0
  const t = Math.max(0, 1 - elapsed / walkTime, exitTime / 1690)
  // Ease into the stop for one last short step.
  const ramp = 0.22
  const speed = Math.min(1, t / ramp)
  const shift =
    (t < ramp ? (t * t) / (2 * ramp) : t - ramp / 2) / (1 - ramp / 2)
  const x = (leaving ? 1 : -1) * distance * shift
  const stride = Math.max(175, distance / 6)
  const step = x / stride
  const phase = step * Math.PI * 2
  const sway = Math.sin(phase) * speed
  const bounce = 6 * speed * Math.cos(2 * phase)
  const legs = zachFeet.map(([left, ground, offset]) => {
    const p = (((step + offset) % 1) + 1) % 1
    const swing = (p - 0.5) * 2
    const dx =
      speed * stride * (p < 0.5 ? 0.25 - p : -0.25 * Math.cos(Math.PI * swing))
    const lift = p < 0.5 ? 0 : 25 * speed * Math.sin(Math.PI * swing) ** 2
    return `matrix(1 0 ${dx / 125} 1 ${left + dx} ${ground - lift})`
  })
  return {
    x,
    legs,
    done: leaving && t >= 1,
    body: `translate(0 ${bounce}) rotate(${2 * sway} 329 230)`,
    head: `rotate(${-5 * sway} 550 214)`,
    bell: `rotate(${14 * sway} 523 252)`,
    tail: `rotate(${8 * speed * Math.sin(elapsed / 220) + 4 * sway} 107 159)`,
    tag: `rotate(${-2.5 * sway} 294 221)`,
  }
}

const zachSnacks = '__SNACKS__'

function zachSceneContent() {
  const title = '__FEED_TITLE__'
  const art = '__ZACH__'
  const buttons = zachSnacks
    .map(
      ({ name, label, art }) =>
        `<button type="button" class="snack" data-food="${name}" aria-label="Feed Zach ${label.toLowerCase()}">${art}</button>`,
    )
    .join('')
  return `<div class="feedHeading">
    <h2 id="feedTitle"><span class="srOnly">Feed Zach</span>${title}</h2>
    <p id="feedHint" role="status">Tap a snack or drag it to Zach</p>
  </div>
  <div class="pasture">${art}</div>
  <div class="snackTray" role="group" aria-label="Fast food">${buttons}</div>`
}

function snackPosition(button) {
  const box = button.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}

// Keep the real button in the tray for keyboard access. Only its illustration flies.
function liftSnack(dialog, button) {
  const icon = button.querySelector('svg').cloneNode(true)
  icon.classList.add('flyingSnack')
  icon.style.width = button.getBoundingClientRect().width + 'px'
  dialog.append(icon)
  button.classList.add('taken')
  return icon
}

function moveSnack(icon, point, scale = 1, angle = 0) {
  icon.style.transform = `translate3d(${point.x}px,${point.y}px,0) translate(-50%,-50%) rotate(${angle}deg) scale(${scale})`
}

function setupSnacks(dialog, serve) {
  const tray = dialog.querySelector('.snackTray')
  const stage = dialog.querySelector('.pasture')
  let drag,
    suppressClick = false,
    served = false
  function choose(button, point, icon) {
    if (served) return
    served = true
    for (const item of tray.children) item.setAttribute('aria-disabled', 'true')
    dialog.classList.add('serving')
    serve(button, point, icon)
  }
  tray.addEventListener('click', (e) => {
    const button = e.target.closest('.snack')
    if (button && !drag && !(suppressClick && e.detail))
      choose(button, snackPosition(button))
  })
  tray.addEventListener('pointerdown', (e) => {
    const button = e.target.closest('.snack')
    if (!button || served || drag || e.button !== 0 || !e.isPrimary) return
    suppressClick = false
    drag = { button, id: e.pointerId, x: e.clientX, y: e.clientY }
    if (e.isTrusted) button.setPointerCapture?.(e.pointerId)
  })
  tray.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return
    if (!drag.icon && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8)
      return
    drag.icon ??= liftSnack(dialog, drag.button)
    drag.point = {
      x: e.clientX,
      y: e.clientY - (e.pointerType === 'touch' ? 28 : 0),
    }
    moveSnack(drag.icon, drag.point, 1.1, -8)
    suppressClick = true
  })
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return
    const { button, point, icon } = drag
    drag = null
    if (!icon) return
    const box = stage.getBoundingClientRect()
    if (
      e.type === 'pointerup' &&
      e.clientY >= box.top &&
      e.clientY <= box.bottom
    ) {
      choose(button, point, icon)
    } else {
      icon.remove()
      button.classList.remove('taken')
    }
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    tray.addEventListener(event, release)
}

function showZach() {
  if ($('.zachScene')) return
  const dialog = document.createElement('dialog')
  dialog.className = 'zachScene'
  dialog.setAttribute('aria-labelledby', 'feedTitle')
  dialog.setAttribute('aria-describedby', 'feedHint')
  dialog.setAttribute('closedby', 'none')
  dialog.innerHTML = zachSceneContent()
  document.body.append(dialog)

  const part = (s) => dialog.querySelector(s)
  const svg = part('.pasture > svg'),
    cow = part('.walkingZach')
  const legs = [...dialog.querySelectorAll('.leg')]
  const joints = {
    body: part('.cowBody'),
    head: part('.cowNod'),
    tail: part('.tail'),
    bell: part('.cowBell'),
    tag: part('.zachTag'),
  }
  const hint = part('#feedHint')
  const smile = part('.cowSmile')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let raf, timeout, distance, meal, start
  const measure = () => {
    const width = svg.getBoundingClientRect().width || innerWidth
    distance = 368 + (360 * innerWidth) / width
  }
  function finish() {
    cancelAnimationFrame(raf)
    clearTimeout(timeout)
    window.removeEventListener('resize', measure)
    if (dialog.open) dialog.close()
    dialog.remove()
  }
  function chomp() {
    meal.icon?.remove()
    dialog.classList.add('fed')
    hint.textContent = 'Moo!'
    tone(155, 0.14, 0.055)
  }
  function serve(button, point, icon) {
    meal = { point, icon, at: performance.now() }
    if (reduced) {
      button.classList.add('taken')
      chomp()
      timeout = setTimeout(finish, 570)
      return
    }
    const duration = icon ? 320 : 510
    const arrival = Math.max(start + walkTime, meal.at + duration)
    meal.bite = arrival
    meal.flight = arrival - duration
    meal.icon ??= liftSnack(dialog, button)
    moveSnack(meal.icon, point)
    hint.textContent = 'Here you go, Zach!'
    if (raf === null) raf = requestAnimationFrame(frame)
  }
  function toss(time) {
    const { icon, point, flight, bite } = meal
    const t = Math.max(0, Math.min(1, (time - flight) / (bite - flight)))
    const target = snackPosition(smile)
    const arc = Math.sin(t * Math.PI)
    const shrink = Math.max(0, (t - 0.65) / 0.35)
    moveSnack(
      icon,
      {
        x: point.x + (target.x - point.x) * t,
        y:
          point.y +
          (target.y - point.y) * t -
          arc * Math.min(85, innerHeight * 0.13),
      },
      1 + 0.16 * arc - shrink,
      -22 * arc + 12 * t,
    )
    if (time >= bite) chomp()
  }
  function frame(time) {
    const sinceBite = meal ? time - meal.bite : -Infinity
    const pose = zachPose(time - start, distance, Math.max(0, sinceBite - 720))
    if (pose.done) return finish()
    cow.setAttribute('transform', `translate(${pose.x} 0)`)
    legs.forEach((el, i) => el.setAttribute('transform', pose.legs[i]))
    for (const [name, el] of Object.entries(joints))
      el.setAttribute('transform', pose[name])
    if (meal && meal.icon.isConnected) toss(time)
    // Stop drawing once the hooves are planted. Serving a snack resumes the walk.
    raf =
      !meal && time - start >= walkTime ? null : requestAnimationFrame(frame)
  }

  dialog.addEventListener('cancel', (e) => e.preventDefault())
  setupSnacks(dialog, serve)
  dialog.showModal()
  if (reduced) return
  measure()
  window.addEventListener('resize', measure)
  start = performance.now()
  frame(start)
}
