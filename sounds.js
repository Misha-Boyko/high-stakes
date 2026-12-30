function tone(freq = 500, d = 0.06, amp = 0.04) {
  if (!sound || !ac) return
  let o = ac.createOscillator(),
    g = ac.createGain()
  o.frequency.value = freq
  g.gain.value = amp
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d)
  o.connect(g)
  g.connect(ac.destination)
  o.start()
  o.stop(ac.currentTime + d)
}
document.addEventListener('pointerdown', () => {
  if (!sound) return
  if (window.AudioContext && !ac) ac = new AudioContext()
  ac?.resume()
  tone(460, 0.04)
})
// One short response to a local gesture. Never schedule on room updates.
function respond(element, frames, duration, delay = 0) {
  if (
    !element?.animate ||
    document.hidden ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return
  element.animate(frames, {
    duration,
    delay,
    fill: 'backwards',
    easing: 'cubic-bezier(.18,.7,.27,1)',
  })
}
function dealChoices() {
  document
    .querySelectorAll('.mode-1 .duel button, .mode-6 .duel button')
    .forEach((card, i) => {
      respond(
        card,
        [
          {
            opacity: 0.45,
            transform: 'perspective(800px) rotateY(' + (i ? -10 : 10) + 'deg)',
          },
          { opacity: 1, transform: 'perspective(800px) rotateY(0deg)' },
        ],
        245,
        i * 45,
      )
    })
}
// Only the board is busy during a reveal. Chat and the menu remain available.
async function animate(old, s) {
  const layer = $('.game')
  if (
    !layer?.animate ||
    document.hidden ||
    old.round !== s.round ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return
  const play = [null, animateMajority, animateWheel, animateRoulette][s.g]
  if (!play) return
  layer.inert = true
  try {
    await play(old, s)
  } catch (error) {
    // Losing an animation must never discard a valid move from the server.
    console.warn('Skipped animation', error)
  } finally {
    layer.inert = false
  }
}
