// The crown moves clockwise each round. The party host stays in seat zero.
function followSummary() {
  const { losers } = r.result
  const title =
    losers.length === 0
      ? 'No sips'
      : losers.length === 1
        ? '1 sip'
        : '1 sip each'
  const names = losers.map(
    (seat) =>
      `<li class="${seat === r.me ? 'mine' : ''}">${esc(r.names[seat])}</li>`,
  )
  return `<div class="followResult" role="status" aria-atomic="true">
    <h3>${title}</h3>
    ${names.length ? `<ul>${names.join('')}</ul>` : ''}
  </div>`
}

function follow() {
  if (r.end) return followSummary()
  const { names, guide, me, voted, total } = r
  const leading = me === guide
  const name = esc(names[guide])
  const locked = display || !myAction(r)
  const choosing = !r.voteDeadline
  const timer = choosing
    ? ''
    : '<div class="voteStatus"><div class="voteTimer" role="timer"><b></b><span class="timeTrack"><i></i></span></div></div>'
  const role = leading ? 'You’re the leader' : 'Leader · ' + name
  const badge = `<div class="followBar"><span>${art(6)}${role}</span>${timer}</div>`
  const [title, detail] = choosing
    ? leading
      ? [
          'Which would you choose?',
          `Take your time. Your pick starts the ${r.voteSeconds}-second timer.`,
        ]
      : [`${name} is choosing`, 'You can guess once the leader picks.']
    : locked
      ? [
          display
            ? name + ' locked in!'
            : voted == null
              ? 'Time’s up'
              : leading
                ? 'You locked in!'
                : 'Locked in · ' + 'AB'[voted],
          `${total} of ${names.length} locked in`,
        ]
      : [`${name} locked in!`, 'What did they pick? Tap A or B.']
  const cards = r.q
    .map((text, i) => {
      const picked = voted === i
      const label = picked ? (leading ? 'Your pick' : 'Your guess') : ''
      return `<button class="${picked ? 'picked' : ''}" ${locked ? 'disabled' : `onclick="${act('vote', i)}"`}><strong>${'AB'[i]}</strong><span>${esc(text)}</span><small>${label}</small></button>`
    })
    .join('')
  return `${badge}<div class="followPrompt${!choosing && (leading || voted == null) ? ' pickReady' : ''}" role="status"><h3>${title}</h3><p>${detail}</p></div><div class="duel">${cards}</div>`
}
