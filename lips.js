// Loose Lips. The server in lips.mjs runs the race. This file builds each board
// once, then updates it in place, so a rival's tap never eats your own or
// clears a half-written clue.
const lipsCrews = ['Gold', 'Blue']
let lipsDraft = '',
  lipsMine,
  lipsHeard = '',
  lipsSeen = 0
const lipsTeam = () => (display ? -1 : r.team[r.me])
const lipsName = (t) => (t === 1 && r.coop ? 'The house' : lipsCrews[t])
const lipsGiving = (s = r) => !display && s.giver.includes(s.me)
// Everything else changes in place.
const lipsState = (s) =>
  s.end
    ? s
    : {
        g: s.g,
        session: s.session,
        round: s.round,
        board: s.board,
        phase: s.phase,
        pausedAt: s.pausedAt,
        waiting: s.waiting,
        giver: s.giver,
        names: s.names,
        practice: s.practice,
        me: s.me,
      }
function lipsAction(s) {
  if (s.phase !== 'board') return ''
  const c = s.crews[s.team[s.me]]
  if (lipsGiving(s)) return c.state === 'clue' ? 'lipsGive' : ''
  return c.state === 'guess' && s.canGuess ? 'lipsPick' : ''
}
const lipsPrompts = {
  lipsGive: 'Type a clue for your crew',
  lipsPick: 'Tap the words your clue fits',
}

function lipsTap(cell) {
  const c = r.crews[lipsTeam()]
  if (r.phase !== 'board' || !r.canGuess || c?.state !== 'guess') return
  const vote = lipsMine === cell ? null : cell
  lipsMine = vote
  tone(vote == null ? 330 : 620, 0.06, 0.04)
  lipsFill()
  send('lips', { board: r.board, n: c.n, got: c.got, vote })
}
async function lipsSend(count) {
  const field = $('#lipsWord')
  const submitted = field.value.trim()
  let word = submitted
  // On a keyboard, "breakfast 2" and Enter is quickest.
  const typed = word.match(/^(.*?)\s*([1-4])$/)
  if (typed) {
    word = typed[1]
    count ??= Number(typed[2])
  }
  if (!word) return notice('Type a clue first.')
  if (!count) return notice('How many words does it fit? Tap a number.')
  if (
    await send('lips', {
      board: r.board,
      n: r.crews[lipsTeam()].n,
      word,
      count,
    })
  ) {
    if ($('#lipsWord') === field && field.value.trim() === submitted) {
      lipsDraft = ''
      field.value = ''
    }
  }
}

// Phones shrink the page for the keyboard, or cover it. Fit what's left.
function fitLips() {
  const game = $('.game.mode-8')
  if (!game || !window.visualViewport) {
    document.body.classList.remove('lipsTyping')
    return
  }
  const typing = document.activeElement?.id === 'lipsWord' && innerWidth < 700
  document.body.classList.toggle('lipsTyping', typing)
  document.body.style.setProperty('--lips-view', visualViewport.height + 'px')
  document.body.style.setProperty('--lips-top', visualViewport.offsetTop + 'px')
}
window.visualViewport?.addEventListener('resize', fitLips)
window.visualViewport?.addEventListener('scroll', fitLips)
document.addEventListener('focusin', fitLips)
document.addEventListener('focusout', () => setTimeout(fitLips))

const lipsDots = (t) =>
  `<span class="lipWins" aria-label="${r.wins[t]} of ${r.goal} boards">${many(r.goal, (k) => `<i class="${k < r.wins[t] ? 'on' : ''}"></i>`)}</span>`
function lipsBoardView() {
  const roster = (t) =>
    r.names
      .map((name, i) =>
        r.team[i] === t ? (i === r.me ? 'You' : esc(name)) : null,
      )
      .filter(Boolean)
      .join(' · ')
  const crew = (t) =>
    `<div class="lipCrew crew-${t}" data-crew="${t}"><div class="lipName"><b>${lipsName(t)}</b>${lipsDots(t)}<span class="lipMembers">${roster(t)}</span><span class="lipLeft"></span></div><div class="lipClue"></div><span class="lipTime" aria-hidden="true"><i></i></span></div>`
  const tiles = r.cards
    .map(
      (word, k) =>
        `<button class="lipCard" onclick="lipsTap(${k})"><span class="${word.length > 7 ? 'long' : ''}">${word}</span><em></em></button>`,
    )
    .join('')
  const form = lipsGiving()
    ? `<form class="lipForm" onsubmit="event.preventDefault();lipsSend()">
        <input id="lipsWord" aria-label="Your clue" placeholder="One-word clue" maxlength="22" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="send" value="${esc(lipsDraft)}" oninput="lipsDraft=this.value">
        <div class="lipCount" role="group" aria-label="Send. How many words does it fit?">${[1, 2, 3, 4].map((n) => `<button type="button" onpointerdown="event.preventDefault()" onclick="lipsSend(${n})" aria-label="Send for ${n}">${n}</button>`).join('')}</div>
      </form>`
    : ''
  const mine = Math.max(0, lipsTeam())
  return `<div class="lipTop">${crew(mine)}<b class="lipClock" role="timer"></b>${crew(1 - mine)}</div>
    <div class="lipBoard">${tiles}</div>
    <div class="lipFoot"><p class="lipSay" role="status"></p>${form}${display || form ? '' : btn('We’re done', `lipsTap(-1)`, 'lipPass')}</div>`
}
const lipsHow = {
  bomb: (w) => `${lipsName(1 - w)} hit the bomb`,
  gift: (w) => `${lipsName(1 - w)} found the last word for them`,
  found: (w) => `${lipsName(w)} found every word`,
  time: () => 'Time’s up. Most words found wins.',
}
function lipsRest() {
  const { winner, why } = r.last
  const title =
    winner < 0
      ? 'Dead heat!'
      : `${lipsName(winner)} wins ${r.end ? 'the match' : 'the board'}!`
  const penalty = r.last.bombShot
    ? '1 shot'
    : why === 'bomb'
      ? '3 sips'
      : '2 sips'
  const losingTeam = 1 - winner
  const drinks =
    winner >= 0 && r.lipsDrinks && r.team.includes(losingTeam)
      ? `<span class="sipBubble">${lipsName(losingTeam)} · ${penalty} each · Optional</span>`
      : ''
  const tiles = r.cards
    .map(
      (word, k) =>
        `<div class="lipCard is-${r.colors[k]}${r.opened[k] == null ? ' missed' : ''}"><span class="${word.length > 7 ? 'long' : ''}">${word}</span></div>`,
    )
    .join('')
  const next = r.end
    ? ''
    : r.me === 0 && !display
      ? primary('Deal the next board', `send('lips',{board:r.board,deal:true})`)
      : ''
  return `<div class="outcome"><h3>${title}</h3><p>${winner < 0 ? 'Nobody gets the board.' : lipsHow[why](winner)}</p>${drinks}</div>
    <div class="lipScore">${[0, 1].map((t) => `<span class="crew-${t}"><b>${lipsName(t)}</b>${lipsDots(t)}</span>`).join('')}</div>
    <div class="lipBoard small">${tiles}</div>
    ${r.end ? '' : `<div class="lipFoot">${next}<small class="lipNext"></small></div>`}`
}
function lips() {
  const id = r.session + '.' + r.round + '.' + r.board
  if (lipsHeard.split('/')[0] !== id) {
    lipsMine = undefined
    lipsDraft = ''
    lipsHeard = id + '/'
    lipsSeen = r.feed.at(-1)?.id ?? 0
  }
  if (r.phase === 'rest') {
    document.body.classList.remove('lipsTyping')
    return lipsRest()
  }
  queueMicrotask(() => {
    if (r?.g !== 8 || r.phase !== 'board' || r.pausedAt != null) return
    lipsFill()
    // A computer is ready to type at once. A phone keyboard waits for a tap.
    if (lipsGiving() && matchMedia('(pointer: fine)').matches && !modal.open)
      $('#lipsWord')?.focus({ preventScroll: true })
  })
  return lipsBoardView()
}
// What you should be doing right now.
function lipsLine() {
  const t = lipsTeam()
  if (t < 0)
    return r.coop
      ? 'Beat the house to five words'
      : 'First crew to find all five words wins'
  const c = r.crews[t]
  if (lipsGiving()) {
    if (c.queue) return `Next up: ${esc(c.queue.word)} ${c.queue.count}`
    return c.state === 'clue'
      ? '★ Your words. Avoid the bomb.'
      : 'They’re guessing. Write the next one.'
  }
  if (c.state === 'clue')
    return `${esc(r.names[r.giver[t]])} is thinking of a clue`
  if (!r.canGuess) return 'You’ve seen the colors, so sit this one out'
  if (c.got >= c.clue.count) return 'One bonus guess. Pick a word or stop here.'
  const left = c.clue.count - c.got
  return `Tap ${left} word${left === 1 ? '' : 's'} for ${esc(c.clue.word)}`
}
function lipsFill() {
  if (r?.g !== 8 || r.phase !== 'board' || !$('.lipBoard button')) return
  const set = (el, html) => {
    if (el && el.dataset.now !== html) {
      el.dataset.now = html
      el.innerHTML = html
      return true
    }
  }
  const team = lipsTeam()
  const mine = r.crews[team]
  // A new clue or an opened word clears your pick.
  const key = mine?.n + '.' + mine?.got
  if (mine && lipsHeard.split('/')[1] !== key) {
    lipsHeard = lipsHeard.split('/')[0] + '/' + key
    lipsMine = undefined
  }
  document.querySelectorAll('.lipCrew').forEach((el) => {
    const t = Number(el.dataset.crew)
    const c = r.crews[t]
    set(el.querySelector('.lipLeft'), r.remaining[t] + ' left')
    const text = !c.state
      ? '<small>Finds a word every 24 seconds</small>'
      : c.clue
        ? `<strong class="${c.clue.word.length > 10 ? 'lipLong' : ''}">${esc(c.clue.word)}</strong><b>${c.got >= c.clue.count ? '+1' : c.clue.count - c.got}</b>`
        : c.state === 'guess'
          ? '<small>Guessing…</small>'
          : `<small>${esc(r.names[r.giver[t]])} is typing…</small>`
    if (set(el.querySelector('.lipClue'), text) && c.clue && !c.got) {
      respond(
        el.querySelector('strong'),
        [
          { transform: 'scale(1.7)', opacity: 0 },
          { transform: 'scale(1)', opacity: 1 },
        ],
        260,
      )
      if (t === team) {
        buzz(40)
        tone(880, 0.14, 0.05)
      }
    }
    el.classList.toggle('bonus', !!c.clue && c.got >= c.clue.count)
  })
  document.querySelectorAll('.lipCard').forEach((el, k) => {
    const by = r.opened[k]
    const picks = (t) =>
      Object.entries(r.crews[t].votes ?? {})
        .filter(([j, v]) => v === k && !(t === team && Number(j) === r.me))
        .map(([j]) => [t, Number(j)])
    const own = lipsMine === undefined ? mine?.votes?.[r.me] : lipsMine
    const fans = by == null ? [...picks(0), ...picks(1)] : []
    if (by == null && own === k) fans.unshift([team, r.me])
    const kind = by == null ? r.colors?.[k] : r.shown[k]
    const lead = [0, 1].filter((t) => by == null && r.crews[t].lead === k)
    el.className = [
      'lipCard',
      kind == null ? '' : 'is-' + kind,
      by == null ? 'shut' : 'open',
      kind === team && by == null ? 'ours' : '',
      fans.length ? 'picked' : '',
      ...lead.map((t) => 'fuse fuse-' + t),
    ].join(' ')
    el.setAttribute('aria-pressed', String(own === k && by == null))
    const status =
      kind == null
        ? ''
        : kind === 3
          ? 'Bomb'
          : kind === 2
            ? 'Neutral'
            : lipsName(kind)
    el.setAttribute(
      'aria-label',
      [r.cards[k], status, by != null ? 'Opened' : '']
        .filter(Boolean)
        .join(', '),
    )
    el.disabled = by != null || !r.canGuess || mine?.state !== 'guess'
    set(
      el.querySelector('em'),
      fans
        .map(
          ([t, j]) =>
            `<i class="crew-${t}">${esc([...r.names[j]][0].toUpperCase())}</i>`,
        )
        .join(''),
    )
  })
  const pass = $('.lipPass')
  if (pass) {
    pass.hidden = !(r.canGuess && mine.state === 'guess' && mine.got)
    const n = Object.values(mine.votes ?? {}).filter((v) => v === -1).length
    set(pass, 'Stop here' + (n ? ` · ${n}` : ''))
    pass.classList.toggle('picked', lipsMine === -1)
  }
  set($('.lipSay'), lipsLine())
  lipsTick()
  lipsEvents()
}
function lipsTick() {
  if (r?.g !== 8 || r.waiting || r.pausedAt != null || r.end) return
  const secs = (at) => Math.max(0, (at - gameNow()) / 1000)
  if (r.phase === 'rest') {
    const next = $('.lipNext')
    if (next) next.textContent = `Next board in ${Math.ceil(secs(r.until))}`
    return
  }
  const clock = $('.lipClock')
  if (!clock) return
  const left = Math.ceil(secs(r.until))
  const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  if (clock.textContent !== text) clock.textContent = text
  clock.classList.toggle('hurry', left <= 20)
  document.querySelectorAll('.lipCrew').forEach((el) => {
    const c = r.crews[el.dataset.crew]
    if (!c.state) return
    const share = Math.min(1, secs(c.until) / c.secs)
    el.querySelector('.lipTime i').style.transform = `scaleX(${share})`
    el.classList.toggle('hurry', secs(c.until) <= 5)
  })
}
// One effect for each thing that has happened since we last looked.
function lipsEvents() {
  const team = lipsTeam()
  for (const e of r.feed) {
    if (e.id <= lipsSeen) continue
    lipsSeen = e.id
    const at =
      e.cell == null ? null : document.querySelectorAll('.lipCard')[e.cell]
    const ours = e.t === team || team < 0
    respond(
      at,
      [{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0)' }],
      240,
    )
    if (['right', 'bonus'].includes(e.kind)) {
      if (ours) {
        tone(740, 0.1, 0.05)
        tone(1110, 0.2, 0.04)
      }
      if (e.kind === 'bonus') notice(lipsName(e.t) + ' got a bonus word!')
    } else if (e.kind === 'rival' && ours) {
      buzz([50, 40, 50])
      tone(180, 0.3, 0.06)
      notice('That one was theirs!')
    } else if (e.kind === 'nobody' && ours) {
      tone(220, 0.2, 0.05)
      notice('Nobody’s word. Turn over.')
    } else if (e.kind === 'late' && ours)
      notice(e.state === 'clue' ? 'Time is up for that clue.' : 'Out of time!')
  }
}
function lipsRules(options) {
  const choice = (label, id, values, current) =>
    `<label class="bar rule">${label}<select id="${id}">${values.map(([n, text]) => `<option value="${n}" ${n === current ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`
  return (
    `<small>${r.names.length < 4 ? 'Play as one crew and beat the house to five words.' : 'Two crews race on the same board. One player on each types one-word clues, the rest tap.'} A board takes about two minutes.</small>` +
    choice(
      'Boards to win',
      'boards',
      [1, 2, 3].map((n) => [n, n]),
      options.boards ?? 2,
    ) +
    `<label class="bar rule">Drink prompts<input type="checkbox" id="lipsDrinks" onchange="document.getElementById('bombRule').hidden=!this.checked" ${options.lipsDrinks === false ? '' : 'checked'}></label>
    <div id="bombRule" ${options.lipsDrinks === false ? 'hidden' : ''}>
    <label class="bar rule">Bomb replaces sips with 1 shot<input type="checkbox" id="lipsBombShot" ${options.lipsBombShot ? 'checked' : ''}></label>
    <small>Lose a board · 2 sips each. Hit the bomb · 3 sips each or 1 shot. A bonus guess puts 1 sip on the line. All optional.</small></div>`
  )
}
