function voteHeader() {
  if (r.end) return `<div class="turn">${majoritySplit(r.result)}</div>`
  const status = display
    ? `${r.total} of ${r.names.length} votes`
    : r.voted != null
      ? `Vote locked · ${r.total} of ${r.names.length}`
      : '<span class="now">Your vote</span>'
  const timed = r.voteDeadline != null && r.voteSeconds > 0
  const timer = timed
    ? '<b></b><span class="timeTrack" aria-hidden="true"><i></i></span>'
    : 'No time limit'
  return `<div class="turn"><div class="voteStatus">
    <div class="voteState">${status}</div>
    <div class="voteTimer" role="timer">${timer}</div>
  </div></div>`
}

// Reuse the room tick. Changing the clock must never remount a choice.
function updateVoteClock() {
  if (![1, 4].includes(r?.g) || r.end || r.voteDeadline == null || !r.voteSeconds) return
  const timer = $('.game .voteTimer')
  if (!timer) return
  const remaining = r.voteDeadline - gameNow()
  if (remaining <= 0) {
    $('.game .turn').textContent = r.g === 4 ? 'Time’s up' : 'Voting closed'
    document.querySelectorAll('.brainForm > *').forEach((field) => {
      field.disabled = true
    })
    const help = $('.mode-1 .voteHelp')
    if (help) help.textContent = 'Waiting for results…'
    document.querySelectorAll('.mode-1 .duel button').forEach((card) => {
      card.disabled = true
    })
    return
  }
  const seconds = Math.ceil(remaining / 1000)
  const hurry = seconds <= 5
  timer.classList.toggle('hurry', hurry)
  if (hurry && timer.dataset.tick !== String(seconds)) {
    timer.dataset.tick = seconds
    if (!document.hidden) tone(seconds === 1 ? 1100 : 880, 0.06, 0.045)
  }
  const text =
    Math.floor(seconds / 60) +
    ':' +
    String(seconds % 60).padStart(2, '0') +
    ' left'
  const label = timer.querySelector('b')
  if (label.textContent !== text) label.textContent = text
  const share = Math.min(1, remaining / (r.voteSeconds * 1000))
  timer.querySelector('i').style.transform = 'scaleX(' + share + ')'
}

function majoritySplit({ counts, missed = 0 }) {
  const [red, blue] = counts
  if (red + blue === 0)
    return '<div class="voteSplit"><small>Voting closed · No votes</small></div>'
  const share = (100 * red) / (red + blue)
  return `<div class="voteSplit" aria-label="A got ${red} votes, B got ${blue} votes">
    <span>A · ${red}</span>
    <div class="voteBar" aria-hidden="true"><i style="width:${share}%"></i></div>
    <span>B · ${blue}</span>
    ${missed ? `<small>${missed} missed</small>` : ''}
  </div>`
}

function majorityOutcome() {
  const { result, me, voted, score, stake = 100 } = r
  const { counts, w } = result
  const winners = w < 0 ? 0 : counts[w]
  const crowd = Math.max(...counts)
  const pool = winners ? crowd * stake : 0
  const win = voted === w
  let verdict
  if (!crowd) verdict = 'Time’s up!'
  else if (counts[0] + counts[1] === 1) verdict = 'Only one vote!'
  else if (!winners) verdict = counts.includes(0) ? 'Unanimous!' : 'Dead even!'
  else if (display || voted == null)
    verdict = (w ? 'B' : 'A') + (winners === 1 ? ' wins solo!' : ' wins!')
  else if (win)
    verdict = winners === 1 ? 'You won solo!' : 'You beat ' + crowd + '!'
  else verdict = winners === 1 ? 'One got away!' : 'Too popular!'

  let summary
  if (display)
    summary = !winners
      ? 'No money moved'
      : winners === 1
        ? 'One player takes ' + cash(pool)
        : winners + ' players split ' + cash(pool)
  else if (voted == null)
    summary = `No vote · No change · ${cash(score[me])} total`
  else {
    const gain = !winners ? 0 : win ? Math.floor(pool / winners) : -stake
    const delta = gain === 0 ? 'No change' : (gain > 0 ? '+' : '') + cash(gain)
    const color = gain === 0 ? '' : win ? 'wonVote' : 'lostVote'
    summary = `You picked ${voted ? 'B' : 'A'} · <b class="${color}">${delta}</b> · ${cash(score[me])} total`
  }
  return `<div class="outcome" role="status"><h3>${verdict}</h3><p>${summary}</p></div>`
}

function majority() {
  const { voted, end } = r
  const instruction =
    voted == null
      ? 'Pick the smaller side'
      : 'You picked ' + (voted ? 'B' : 'A')
  const longest = Math.max(...r.q.map((text) => text.length))
  const size = longest <= 48 ? ' roomy' : longest > 85 ? ' dense' : ''
  const cards = r.q
    .map((text, j) =>
      btn(
        `<strong>${j ? 'B' : 'A'}</strong><span>${esc(text)}</span>${end ? `<em>${r.result.counts[j]}<small>${r.result.counts[j] === 1 ? 'vote' : 'votes'}</small></em>` : ''}`,
        act('vote', j),
        (voted === j ? 'picked' : '') + (end && r.result.w === j ? ' won' : ''),
        display || end || voted != null,
      ),
    )
    .join('')
  const stake = r.stake ?? 100
  const feedback = end
    ? majorityOutcome()
    : `<div class="voteHelp"><b>${instruction}</b><small>Risk ${cash(stake)} · Win up to ${cash((r.names.length - 1) * stake)} alone</small></div>`
  return `${voteHeader()}<div class="duel${size}">${cards}</div>${feedback}`
}

async function animateMajority(old, s) {
  if (
    old?.g !== 1 ||
    s.g !== 1 ||
    old.voted != null ||
    s.voted == null ||
    old.round !== s.round ||
    old.session !== s.session ||
    document.hidden
  )
    return
  const bar = $('.mode-1 .turn')
  if (!bar || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const cards = document.querySelectorAll('.mode-1 .duel button')
  cards.forEach((card, j) => {
    card.disabled = true
    card.classList.toggle('picked', s.voted === j)
  })
  cards[s.voted]?.classList.add('localVote')
  tone(580, 0.09, 0.04)
  if (!s.end) {
    const status = bar.querySelector('.voteState')
    if (status)
      status.textContent = 'Vote locked · ' + s.total + ' of ' + s.names.length
    await new Promise((done) => setTimeout(done, 190))
    return
  }
  bar.innerHTML = `<div class="voteClock" role="status">
    <svg width="21" height="26" viewBox="0 0 24 30" fill="none" aria-hidden="true">
      <path d="M3 2h18M3 28h18M5 2v4q0 5 7 9q7-4 7-9V2M5 28v-4q0-5 7-9q7 4 7 9v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      <g fill="#ffd068">
        <path class="sandTop" d="M6.7 5h10.6q0 5-5.3 8Q6.7 10 6.7 5"/>
        <path class="sandBase" d="M6.5 26.5H17.5Q17.5 23 12 21Q6.5 23 6.5 26.5"/>
        <path d="M11.5 14h1v11h-1z"/>
      </g>
    </svg>Counting votes…
  </div>`
  await new Promise((done) => setTimeout(done, 600))
  if (!document.hidden && bar.isConnected) tone(820, 0.15, 0.04)
}
