// A guide holds the crown for the entire game, independently of who hosts.
function followSummary() {
  const { guide, result, names, me } = r
  if (result.pick == null)
    return ['Time’s up', 'The leader missed the timer. No points.']
  const won =
    result.matches.length && (me === guide || result.matches.includes(me))
  const pick =
    (me === guide ? 'You' : esc(names[guide])) + ' picked ' + 'AB'[result.pick]
  if (!result.matches.length) return [pick, 'Nobody matched this time']
  const winners = [guide, ...result.matches].map((j) =>
    j === me ? 'You' : esc(names[j]),
  )
  return [
    won ? 'You win together! +1' : pick,
    winners.join(', ') + ' · +1 each',
  ]
}

function follow() {
  const { names, guide, me, end, voted, result, total } = r
  const leading = me === guide
  const name = esc(names[guide])
  const locked = display || !myAction(r)
  const choosing = !end && !r.voteDeadline
  const timer = choosing
    ? ''
    : '<div class="voteStatus"><div class="voteTimer" role="timer"><b></b><span class="timeTrack"><i></i></span></div></div>'
  const role = leading ? 'You’re the leader' : 'Leader · ' + name
  const badge = `<div class="followBar"><span>${art(6)}${role}</span>${end ? (display ? '' : `<b>${pointCount(r.score[me])}</b>`) : timer}</div>`
  const [title, detail] = end
    ? followSummary()
    : choosing
      ? leading
        ? [
            'Which would you choose?',
            `Take your time. Your pick starts the ${r.voteSeconds}-second timer.`,
          ]
        : [`${name} is choosing`, 'You can guess once the leader picks.']
      : locked
        ? [
            display
              ? 'Picks are secret'
              : voted == null
                ? 'Time’s up'
                : 'Locked in · ' + 'AB'[voted],
            `${total} of ${names.length} locked in`,
          ]
        : [`What did ${name} pick?`, 'Match the leader to win together.']
  const cards = r.q
    .map((text, i) => {
      const picked = voted === i
      const winning = result?.pick === i
      const label = winning
        ? picked
          ? leading
            ? 'Your pick'
            : 'Match!'
          : 'Leader’s pick'
        : picked
          ? leading
            ? 'Your pick'
            : 'Your guess'
          : ''
      return `<button class="${winning ? 'crowned' : picked ? 'picked' : ''}" ${locked ? 'disabled' : `onclick="${act('vote', i)}"`}><strong>${'AB'[i]}</strong><span>${esc(text)}</span><small>${label}</small></button>`
    })
    .join('')
  return `${badge}<div class="followPrompt" role="status"><h3>${title}</h3><p>${detail}</p></div><div class="duel">${cards}</div>`
}
