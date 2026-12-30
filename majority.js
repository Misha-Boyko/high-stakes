function majorityScore() {
  if (display) return ''
  const score = r.score[r.me]
  return `<div class="majorityScore" role="status" aria-atomic="true">
    <span>Your points</span><strong>${score < 0 ? '−' + Math.abs(score) : score}</strong>
  </div>`
}

function voteHeader() {
  const score = majorityScore()
  if (r.end) return `<div class="turn">${score}${majoritySplit(r.result)}</div>`
  const timed = r.voteDeadline != null && r.voteSeconds > 0
  const timer = timed
    ? '<b></b><span class="timeTrack" aria-hidden="true"><i></i></span>'
    : 'No time limit'
  return `<div class="turn">${score}<div class="voteStatus">
    ${display ? `<div class="voteState">${r.total} of ${r.names.length} votes</div>` : ''}
    <div class="voteTimer" role="timer">${timer}</div>
  </div></div>`
}

// Reuse the room tick. Changing the clock must never remount a choice.
function updateVoteClock() {
  if (
    ![1, 4].includes(r?.g) ||
    r.end ||
    r.voteDeadline == null ||
    !r.voteSeconds
  )
    return
  const timer = $('.game .voteTimer')
  if (!timer) return
  const remaining = r.voteDeadline - gameNow()
  if (remaining <= 0) {
    $('.game .voteStatus').textContent =
      r.g === 4 ? 'Time’s up' : 'Voting closed'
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

const drinkName = (cost) => (cost === 5 ? 'Shot' : 'Sip')

function drinkOffer() {
  const offer = r.incomingDrink
  if (!offer || display) return ''
  const clear = act('clearDrink', offer.round)
  return `<div class="drinkOffer">
    <span role="status"><b>${drinkName(offer.cost)} from ${esc(r.names[offer.from])}</b><small>Optional · Any drink</small></span>
    ${btn('Got it', clear)}
  </div>`
}

function confirmTally() {
  panel(
    'Finish game?',
    '<small>' +
      (r.end ? '' : 'The open vote won’t count. ') +
      'Everyone will see their own final tally. No more points can be spent.</small>' +
      primary('Show final tally', "closeM();send('finishMajority')") +
      btn('Keep playing', 'closeM()'),
  )
}

function finalTally() {
  const rounds =
    r.completedRounds + (r.completedRounds === 1 ? ' round' : ' rounds')
  const title = display ? 'Final tally' : 'Your final tally'
  const head = `${art(1)}<h3>${title}</h3>`
  if (display)
    return `<div class="finalTally">${head}<p>${rounds} played · Check your phones</p></div>`
  const points = r.score[r.me]
  const count = (value, name) =>
    `<div><strong>${value}</strong> ${name}${value === 1 ? '' : 's'}</div>`
  const totals = count(r.tally.shots, 'shot') + count(r.tally.sips, 'sip')
  return `<div class="finalTally" role="status">
    ${head}<p>${pointCount(points)} · ${rounds}</p>
    <div class="drinkTotals" role="group" aria-label="Optional drinks">${totals}</div>
    <small>${points < 0 ? 'Below zero counts double · −5 per shot, −1 per sip' : points < 2 ? 'No drinks this time' : '10 per shot, then 2 per sip'}${points < 0 || points >= 2 ? '<br>Optional · Any drink' : ''}</small>
  </div>`
}

function majorityFinish() {
  if (display) return ''
  const { me, sentDrinks, drinkTargets } = r
  if (r.over) {
    const options =
      me === 0
        ? primary('Play again', act('replayMajority')) +
          (r.practice
            ? btn('All games', 'exitRoom()')
            : btn('Lobby', act('lobby')))
        : '<small>Waiting for the party leader</small>'
    return `<div class="finish">${options}</div>${drinkOffer()}`
  }
  const last = r.round >= r.voteRounds
  const next =
    me === 0 ? primary(last ? 'Final tally' : 'Next round', act('next')) : ''
  const available = !!drinkTargets?.length
  const sent = !!sentDrinks?.length
  const balance = r.score[me]
  let drinks = ''
  if (available || (!sent && balance < 1)) {
    drinks = btn(
      `${sent ? 'Send more' : 'Send sips'}<small>1 pt each</small>`,
      'pickDrink(1)',
      'sendSips',
      !available,
    )
    if (!sent)
      drinks += btn(
        'Send shot<small>5 pts</small>',
        'pickDrink(5)',
        'sendShot',
        !available || balance < 5,
      )
  }
  const waiting = next
    ? ''
    : `<small>${last ? 'Waiting for the final tally' : 'Waiting for the next round'}</small>`
  return `<div class="finish roundActions">${drinks}${next || (!drinks ? waiting : '')}</div>${drinkOffer()}`
}

function pickDrink(cost) {
  const targets = r.drinkTargets
  const shot = cost === 5
  if (
    !targets?.length ||
    r.score[r.me] < cost ||
    (shot && r.sentDrinks?.length)
  )
    return
  const choices = targets
    .map(
      (i) =>
        `<label><input type="${shot ? 'radio' : 'checkbox'}" name="recipient" value="${i}" onchange="enableDrinks()"><span>${esc(r.names[i])}</span></label>`,
    )
    .join('')
  panel(
    shot ? 'Send a shot' : 'Send sips',
    `<div id="drinkPicker" data-cost="${cost}">
    <div class="pickerSummary">${majorityScore()}<b id="drinkBalance" aria-live="polite"></b></div>
    <div class="drinkTargets">${choices}</div>
    ${btn('', `sendDrink(${cost})`, shot ? 'giveShot' : 'giveSip', true)}
    <small>${shot ? 'One shot for one person.' : 'One sip per person.'} Drinks are optional.</small>
  </div>`,
  )
  enableDrinks()
}

function drinkSelection() {
  return Array.from(
    document.querySelectorAll('#drinkPicker input:checked'),
    (el) => Number(el.value),
  )
}

function enableDrinks() {
  const balance = r.score[r.me]
  const shot = $('#drinkPicker').dataset.cost === '5'
  const options = document.querySelectorAll('#drinkPicker input')
  // A friend can receive another player's offer while this picker is open.
  for (const option of options) {
    const taken = !r.drinkTargets?.includes(Number(option.value))
    option.closest('label').hidden = taken
    if (taken) option.checked = false
  }
  const count = drinkSelection().length
  for (const option of options)
    option.disabled = !shot && !option.checked && count >= balance
  $('#drinkBalance').textContent = r.drinkTargets?.length
    ? count
      ? count + ' selected'
      : shot
        ? 'Pick one friend'
        : 'Pick friends'
    : 'Everyone has an offer'
  const confirm = $('#drinkPicker button')
  confirm.disabled = shot
    ? count !== 1 || balance < 5 || !!r.sentDrinks?.length
    : !count || count > balance
  confirm.textContent = shot
    ? 'Send shot · 5 pts'
    : count > 1
      ? `Send ${count} sips · ${pointCount(count)}`
      : 'Send sip · 1 pt'
}

function sendDrink(cost) {
  const targets = drinkSelection()
  if (actionLock || !targets.length || (cost === 5 && targets.length !== 1))
    return
  if (targets.some((i) => !r.drinkTargets?.includes(i))) return enableDrinks()
  closeM()
  return send('giveDrink', {
    to: targets.length === 1 ? targets[0] : targets,
    cost,
  })
}

function majorityOutcome() {
  const { result, voted } = r
  const { counts, w, award, loss } = result
  const winners = w < 0 ? 0 : counts[w]
  const crowd = Math.max(...counts)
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
      ? 'No points this round'
      : 'Minority +' +
        pointCount(award) +
        (loss ? ' · Majority ' + pointCount(-loss) : '')
  else if (r.sentDrinks?.length) {
    const [first] = r.sentDrinks
    const sent =
      r.sentDrinks.length === 1
        ? drinkName(first.cost) + ' sent to ' + esc(r.names[first.to])
        : r.sentDrinks.length + ' sips sent'
    summary = `<span class="drinkSent">${sent}</span>`
  } else if (voted == null) summary = 'No vote · No change'
  else {
    const delta = win
      ? `<b class="wonVote">+${pointCount(award)}</b>`
      : loss
        ? `<b class="lostVote">${pointCount(-loss)}</b>`
        : 'No change'
    summary = `You picked ${voted ? 'B' : 'A'} · ${delta}`
  }
  return `<div class="outcome" role="status"><h3>${verdict}</h3><p>${summary}</p></div>`
}

function majority() {
  if (r.over) return finalTally()
  const { voted, end } = r
  const instruction =
    voted == null
      ? 'Pick the smaller side'
      : `${voted ? 'B' : 'A'} locked · ${r.total} of ${r.names.length} voted`
  const cards = r.q
    .map((text, j) =>
      btn(
        `<strong>${j ? 'B' : 'A'}</strong><span>${esc(text)}</span>`,
        act('vote', j),
        voted === j ? 'picked' : '',
        display || end || voted != null,
      ),
    )
    .join('')
  const feedback = end
    ? majorityOutcome()
    : `<div class="voteHelp"><b>${instruction}</b><small class="voteRules"><span>Minority <b class="wonVote">+2</b></span><span>Majority <b class="lostVote">−1</b></span></small></div>`
  return `${voteHeader()}<div class="duel">${cards}</div>${feedback}${end ? '' : drinkOffer()}`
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
  const bar = $('.mode-1 .voteStatus')
  if (!bar || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const cards = document.querySelectorAll('.mode-1 .duel button')
  cards.forEach((card, j) => {
    card.disabled = true
    card.classList.toggle('picked', s.voted === j)
  })
  cards[s.voted]?.classList.add('localVote')
  tone(580, 0.09, 0.04)
  if (!s.end) {
    const status = $('.mode-1 .voteHelp > b')
    if (status) status.textContent = 'Vote locked'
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
