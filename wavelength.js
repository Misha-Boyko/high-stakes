// The slider's draft only lives on this phone. Another player's guess
// updates the count in place without taking the slider out of your hand.
function spotCount() {
  return r.total + ' of ' + (r.names.length - 1) + ' locked'
}
function canRevealSpot() {
  return (
    r.g === 5 &&
    !r.end &&
    r.me === 0 &&
    r.total > 0 &&
    (r.me === r.turn || r.guess != null)
  )
}
function confirmSpotReveal() {
  if (!canRevealSpot()) return closeM()
  panel(
    'Reveal early?',
    '<small>Anyone still guessing will miss this round.</small>' +
      primary('Keep waiting', 'closeM()') +
      btn('Reveal now', "closeM();send('reveal')"),
  )
}
let spotDraft
function tuneSpot(input) {
  const value = input.valueAsNumber
  spotDraft = { session: r.session, round: r.round, value }
  input.closest('.tuner').style.setProperty('--spot', value + '%')
  $('.tuner output').textContent = value
  $('.lockSpot').textContent = 'Lock in ' + value
}
function lockSpot() {
  if (myAction(r) !== 'guess' || !$('#spot')) return
  return send('guess', $('#spot').valueAsNumber)
}
function spectrum(value, editable) {
  const [left, right] = r.scale.map(esc)
  const wave = many(49, (i) => {
    const height = 15 + 54 * Math.abs(Math.cos(i * 0.39) * Math.sin(i * 0.8))
    const x = 4 + 8 * i
    return `M${x} ${40 - height / 2}v${height}`
  })
  const pin =
    value == null
      ? ''
      : `<div class="needle"><output ${editable ? 'for="spot"' : ''}>${value}</output></div>`
  const dots = r.end
    ? r.result.guesses
        .map((guess, j) =>
          guess == null
            ? ''
            : `<i class="spotDot${j === r.me ? ' ownDot' : ''}" style="left:${guess}%"></i>`,
        )
        .join('')
    : ''
  return `<div class="tuner" style="--spot:${value ?? 50}%;--start:${r.guess ?? 50}%">
    <div class="poles"><span>${left}</span><span>${right}</span></div>
    <div class="frequency">
      <svg viewBox="0 0 392 80" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="frequencyColors"><stop stop-color="#6ce6e0"/><stop offset=".5" stop-color="#bf9bff"/><stop offset="1" stop-color="#ff8888"/></linearGradient></defs>
        <g stroke="url(#frequencyColors)" stroke-width="5" stroke-linecap="round"><path d="${wave}"/></g>
      </svg>
      ${dots}${pin}
      ${editable ? `<input id="spot" type="range" min="0" max="100" value="${value}" aria-label="Your guess from ${left} to ${right}" oninput="tuneSpot(this)">` : ''}
    </div>
    <div class="scaleTicks" aria-hidden="true">${[0, 25, 50, 75, 100].map((n) => `<span style="left:${n}%">${n}</span>`).join('')}</div>
  </div>`
}
function spotResults() {
  const { awards, guesses, target } = r.result
  const team = r.names.length === 2
  const order = r.names.map((_, j) => j).filter((j) => j !== r.turn)
  const distance = (j) =>
    guesses[j] == null ? 101 : Math.abs(guesses[j] - target)
  order.sort((a, b) => distance(a) - distance(b))
  const row = (j) => {
    const speaker = j === r.turn
    const label = speaker ? 'Clue · avg' : (guesses[j] ?? 'Missed')
    return `<li class="${j === r.me ? 'ownSpot' : ''}">
      <span>${j === r.me ? 'You' : esc(r.names[j])}</span>
      <b>${label}</b><span>+${pointCount(awards[j])}</span>
    </li>`
  }
  const summary = team
    ? 'Team · ' + pointCount(r.score[0])
    : display
      ? 'Round scores'
      : 'Your total · ' + pointCount(r.score[r.me])
  return `<div class="spotResults">
    <div class="spotSummary"><b>${summary}</b>${r.practice ? `<span>“${esc(r.clue)}”</span>` : ''}</div>
    <ol>${order.map(row).join('')}${team ? '' : row(r.turn)}</ol>
  </div>`
}
function wavelength() {
  if (r.end) {
    const title = r.total ? 'The target' : 'No guesses · No points'
    return `<div class="waveTitle">${title}</div>${spectrum(r.result.target, false)}${spotResults()}`
  }
  const speaker = r.me === r.turn
  const name = esc(r.names[r.turn])
  const locked = r.guess != null
  const interactive = !display && !speaker && !locked && r.clueLocked
  const draft =
    spotDraft?.session === r.session && spotDraft.round === r.round
      ? spotDraft.value
      : 50
  const readout = speaker
    ? r.target
    : display || !r.clueLocked
      ? null
      : (r.guess ?? draft)
  const role = speaker
    ? 'Only you see the target'
    : r.practice
      ? name + '’s clue'
      : !r.clueLocked
        ? 'Listen up'
        : display
          ? 'Guessing open'
          : locked
            ? 'Locked in'
            : 'Your guess'
  const cue = r.practice
    ? `<q>${esc(r.clue)}</q>`
    : speaker
      ? r.clueLocked
        ? 'Clue locked'
        : 'Give a clue out loud'
      : r.clueLocked
        ? `${name}’s clue`
        : `${name} gives the clue`
  let footer
  if (!r.clueLocked) {
    footer = speaker
      ? `<p>Give an example. Keep the number secret.</p>
         ${btn('Lock in clue', act('lockClue'), 'primary lockClue')}
         <small>Starts the ${r.voteSeconds}-second timer</small>`
      : `<p role="status">Waiting for the clue to be locked in.</p>
         <small>You’ll have ${r.voteSeconds} seconds to guess.</small>`
  } else {
    const note = speaker
      ? 'You earn the average score.'
      : display
        ? 'Guess on your phone.'
        : locked
          ? 'Waiting for the other guesses.'
          : 'Guess within ±3 for 3 points.'
    footer = `<p>${note}</p>
      ${interactive ? btn('Lock in ' + readout, 'lockSpot()', 'primary lockSpot') : ''}
      <div class="voteStatus">
        <span class="voteState spotCount" role="status">${spotCount()}</span>
        <div class="voteTimer" role="timer"><b></b><span class="timeTrack" aria-hidden="true"><i></i></span></div>
      </div>`
  }
  return `<div class="waveIntro">
    <div class="waveRole${speaker ? ' secretSpot' : ''}">${role}</div>
    <h3>${cue}</h3>
  </div>
  ${spectrum(readout, interactive)}
  <div class="waveFooter">${footer}</div>`
}
