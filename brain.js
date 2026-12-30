// Same Brain. Everyone fills the same blank and hopes to match one person.
let brainDraft = '',
  brainRound = '',
  brainShown = '',
  mergeSeat = null
const hasWord = (text) => /[\p{L}\p{N}]/u.test(text)
const isCoop = () => r.g === 4 && !!r.coop

function lockWord() {
  if (myAction(r) !== 'answer') return
  const word = $('#brainWord').value.trim()
  if (!hasWord(word)) return notice('Write a word first.')
  return send('answer', word)
}

// Safari can pan the page without resizing its layout for the keyboard.
// Only the writing screen follows that smaller viewport.
function fitBrainForm() {
  const field = document.activeElement
  if (field?.id !== 'brainWord' || !window.visualViewport) return
  const { height, offsetTop } = window.visualViewport
  const game = field.closest('.mode-4')
  game.style.setProperty('--writing-height', height + 'px')
  game.style.setProperty('--writing-offset', offsetTop + 'px')
  game.classList.toggle('compactWord', height < 320)
}
window.visualViewport?.addEventListener('resize', fitBrainForm)
window.visualViewport?.addEventListener('scroll', fitBrainForm)

function cueCard() {
  const [before, after] = r.cue.split('_').map((s) => esc(s.trim()))
  return `<h3 class="cue" aria-label="${before} blank ${after}">${before} <i></i> ${after}</h3>`
}
function brainHeader() {
  if (r.end) return ''
  const status =
    display || r.answered != null
      ? `${r.total} of ${r.names.length} locked in`
      : '<span class="now">Write one word</span>'
  const timer =
    '<b></b><span class="timeTrack" aria-hidden="true"><i></i></span>'
  return `<div class="turn"><div class="voteStatus"><div class="voteState">${status}</div><div class="voteTimer" role="timer">${timer}</div></div></div>`
}
function brainWriting() {
  if (!display && r.answered == null)
    return `<form class="brainForm" onsubmit="event.preventDefault();lockWord()">
      <input id="brainWord" aria-label="Your word" aria-describedby="wordHint" placeholder="Your word" maxlength="20" autocomplete="off" autocapitalize="off" enterkeyhint="send" value="${esc(brainDraft)}" oninput="brainDraft=this.value" onfocus="fitBrainForm()">
      <button class="primary">Lock it in</button>
    </form><p class="brainTip" id="wordHint">Match exactly one other person.<small>${isCoop() ? 'Different words count as a miss.' : 'Solo or 3+? Drink. Pairs are safe.'} Drinks are optional.</small></p>`
  const seats = r.names
    .map((name, j) => {
      const done = r.locked.includes(j)
      return `<span class="${done ? 'in' : ''}">${done ? '✓ ' : ''}${esc(name)}</span>`
    })
    .join('')
  return `${display ? '' : `<p class="myWord">You wrote <b>${esc(r.answered)}</b></p>`}<div class="lockedIn">${seats}</div>`
}
function brainVerdict() {
  const { result, me, over, winner } = r

  const mine = result.groups.find((g) => g.seats.includes(me))
  const safe = mine?.seats.length === 2
  const title = display
    ? 'Round results'
    : !mine
      ? 'No answer'
      : safe
        ? 'You’re safe!'
        : r.brainShot
          ? 'Take a shot'
          : 'Drink'
  const reason = !mine
    ? 'Time ran out'
    : safe
      ? 'Matched ' + esc(r.names[mine.seats.find((j) => j !== me)])
      : mine.seats.length === 1
        ? 'Only you'
        : mine.seats.length + ' matched'
  if (isCoop()) {
    const { matches, streak, misses } = r.coop
    return [
      title,
      over
        ? `Game over · ${matches} matched · Best streak ${r.brainBest}`
        : `Streak ${streak} · ${misses} of 3 misses`,
    ]
  }
  if (over)
    return [
      title,
      (winner === me ? 'You win!' : esc(r.names[winner]) + ' wins!') +
        ' · ' +
        pointCount(r.score[winner]),
    ]
  if (Math.max(...r.score) >= r.goal)
    return [title, 'Tiebreaker · Play another round']
  if (display) return [title, 'Pairs are safe · Drinks are optional']
  return [
    title,
    reason + (safe ? ' · +' + pointCount(mine.pay) : mine ? ' · Optional' : ''),
  ]
}
function brainReveal() {
  const { groups, missed, merged } = r.result
  const canMerge = !display && r.me === 0 && groups.length > 1
  const id = r.session + '.' + r.round
  const fresh = brainShown !== id
  brainShown = id
  const [title, detail] = brainVerdict()
  const rows = groups
    .map((g, k) => {
      const tag = canMerge ? 'button' : 'div'
      const who = g.seats.map((j) => (j === r.me ? 'You' : esc(r.names[j])))
      const cls = [
        'brainRow',
        g.seats.length === 2 && 'matched',
        g.seats.includes(r.me) && 'myRow',
      ]
        .filter(Boolean)
        .join(' ')
      const verdict =
        g.seats.length === 2 ? 'Safe' : r.brainShot ? 'Shot' : 'Drink'
      return `<${tag} class="${cls}" style="--row:${k}" ${canMerge ? `data-seat="${g.seats[0]}" aria-pressed="false" onclick="pickMerge(${g.seats[0]})"` : ''}><span><strong>${g.words.map(esc).join(' / ')}</strong><small>${who.join(', ')}</small></span><b>${verdict}</b></${tag}>`
    })
    .join('')
  const none = missed.length
    ? `<small>No answer · ${missed.map((j) => esc(r.names[j])).join(', ')}</small>`
    : ''
  const tools =
    canMerge || (merged && r.me === 0 && !display)
      ? `<div class="mergeTools"><small id="mergeHint">${canMerge ? 'Same word? Tap two answers to merge them.' : ''}</small>${merged ? btn('Undo merges', act('unmerge'), 'quiet') : ''}</div>`
      : ''
  return `<div class="outcome" role="status"><h3>${title}</h3><p>${detail}</p></div><div class="brainRows${fresh ? ' fresh' : ''}">${rows}${none}</div>${tools}`
}
function pickMerge(seat) {
  if (actionLock) return
  if (mergeSeat != null && mergeSeat !== seat) {
    const pair = [mergeSeat, seat]
    mergeSeat = null
    return send('merge', pair)
  }
  mergeSeat = mergeSeat === seat ? null : seat
  for (const row of document.querySelectorAll('.brainRow'))
    row.setAttribute(
      'aria-pressed',
      String(Number(row.dataset.seat) === mergeSeat),
    )
  $('#mergeHint').textContent =
    mergeSeat == null
      ? 'Same word? Tap two answers to merge them.'
      : 'Tap the answer that means the same.'
}
function brain() {
  const id = r.session + '.' + r.round
  if (brainRound !== id) {
    brainRound = id
    brainDraft = ''
  }
  mergeSeat = null
  return brainHeader() + cueCard() + (r.end ? brainReveal() : brainWriting())
}
