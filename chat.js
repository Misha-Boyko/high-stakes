let swipeThreads = [],
  chatAnchor
let thread = '',
  drafts = {},
  readIds = new Set(),
  roomRead = '',
  recipients = [],
  savedTitles = new Set()
const threadId = (ids) =>
  [...new Set([...ids, r.me])].sort((a, b) => a - b).join(',')
const members = (id) =>
  id
    .split(',')
    .map(Number)
    .filter((j) => j !== r.me)
const threadName = (id) =>
  members(id)
    .map((j) => esc(r.names[j]))
    .join(', ')
const unread = (m) => m.i !== r.me && !readIds.has(m.id)
function totalUnread() {
  return r?.messages?.filter(unread).length || 0
}
function updateBadge() {
  let n = totalUnread(),
    badge = $('#badge')
  let inside = $('#insideCount')
  const label = n ? n + ' unread message' + (n === 1 ? '' : 's') : ''
  for (const count of [badge, inside]) {
    if (!count) continue
    const value = n > 9 ? '9+' : n ? String(n) : ''
    if (count.textContent !== value) count.textContent = value
    const name = count === badge ? 'Chat' : 'Chats'
    count.parentElement.setAttribute(
      'aria-label',
      label ? name + ', ' + label : name,
    )
  }
  document.title = (n ? '(' + n + ') ' : '') + 'High Steaks'
}
function digest(changed) {
  if (display || r.g < 0) {
    updateBadge()
    return
  }
  if (changed) {
    thread = ''
    drafts = {}
    savedTitles = new Set()
    roomRead = 'read.' + r.code + '.' + (r.session || r.g)
    readIds = new Set(JSON.parse(localStorage.getItem(roomRead) || '[]'))
  }
  if (messenger.open) {
    if (thread) {
      refreshThread()
      updateSwipeThreads()
    } else if ($('#conversations')) listRows()
  }
  updateBadge()
}
function avatar(id) {
  let list = members(id),
    j = list[0]
  return `<span class="avatar" style="--av:${[...colors, '#abcdff', '#efaeda', '#c4f290'][j]}">${list.length === 1 ? esc([...r.names[j]][0].toUpperCase()) : icon('M8 12a4 4 0 1 1 .1 0M1 21c0-9 14-9 14 0M15 5a4 4 0 0 1 0 7M17 15q5 1 5 6')}</span>`
}
// Keep the composer inside the *visible* area as iOS pans for its keyboard.
// Neither visiting nor sending to a thread should trigger keyboard focus.
function fitChat() {
  if (!messenger.open) return
  const vv = window.visualViewport
  const visible = vv?.height || innerHeight
  const lift = Math.max(0, innerHeight - visible - (vv?.offsetTop || 0))
  messenger.classList.toggle('compactChat', visible < 310)
  messenger.classList.toggle('tinyChat', visible < 215)
  messenger.style.setProperty('--visible', visible + 'px')
  messenger.style.setProperty('--lift', lift + 'px')
  messenger.classList.toggle(
    'raised',
    lift > 60 || (visible < 450 && document.activeElement?.id === 'body'),
  )
}
function inbox() {
  if (r.names.length === 2) return openChat(threadId([1 - r.me]))
  const targets = new Set(r.messages.filter(unread).map((m) => threadId(m.to)))
  openChat(targets.size === 1 ? [...targets][0] : '')
}
function trackChatSize() {
  window.visualViewport?.addEventListener('resize', fitChat)
  window.visualViewport?.addEventListener('scroll', fitChat)
  window.addEventListener('resize', fitChat)
  messenger.addEventListener('focusin', fitChat)
  messenger.addEventListener('focusout', () => requestAnimationFrame(fitChat))
  messenger.addEventListener('close', () => {
    if (messenger.open) return
    chatAnchor?.disconnect()
    swipeThreads = []
    messenger.replaceChildren()
  })
  // Tapping anywhere in the history dismisses the soft keyboard.
  messenger.addEventListener('click', (e) => {
    if (e.target.closest('#bubbles') && document.activeElement?.id === 'body')
      $('#body').blur()
  })
}
function updateChatTurn() {
  const reminder = $('#returnToGame')
  if (!reminder) return
  const active = !!myAction(r)
  reminder.hidden = false
  reminder.classList.toggle('active', active)
  reminder.textContent = active ? 'Your turn · Back to game' : 'Back to game'
}
function changePane(html) {
  chatAnchor?.disconnect()
  if (document.activeElement?.matches('input')) document.activeElement.blur()
  messenger.innerHTML =
    html +
    '<button id="returnToGame" class="liveTurn" onclick="chatClose()" hidden></button>'
  updateChatTurn()
  if (!messenger.open) messenger.showModal()
  // Keep focus on a non-editable landmark even when iOS restores form focus.
  const heading = messenger.querySelector('.bar')
  heading.tabIndex = -1
  heading.focus({ preventScroll: true })
  fitChat()
}
function chatClose() {
  messenger.close()
  thread = ''
}
function openChat(id = '', direction = 0) {
  if (!messenger.open || !thread || !id) swipeThreads = []
  thread = id
  if (id) return conversation(direction)
  changePane(`<div class="bar"><h3>Chats</h3>${iconBtn('Close chat', closeIcon, 'chatClose()')}</div>
 <div id="conversations"></div>${r.names.length > 2 ? btn('New group', 'createGroup()', 'newGroup') : ''}`)
  listRows()
}
function listRows() {
  const inbox = $('#conversations')
  // Sort by recent messages when opened. Keep each row in place while reading.
  const existing = new Map(
    [...inbox.children].map((el) => [el.dataset.thread, el]),
  )
  let ids = [
    ...new Set([
      ...existing.keys(),
      ...r.messages
        .slice()
        .reverse()
        .map((m) => threadId(m.to)),
      ...savedTitles,
      ...r.names
        .map((_, j) => (j === r.me ? '' : threadId([j])))
        .filter(Boolean),
    ]),
  ]
  for (const id of ids) {
    let msgs = r.messages.filter((m) => threadId(m.to) === id),
      last = msgs.at(-1),
      n = msgs.filter(unread).length
    let snippet = last
      ? (last.i === r.me
          ? 'You: '
          : members(id).length > 1
            ? esc(r.names[last.i]) + ': '
            : '') + esc(last.body)
      : members(id).length > 1
        ? 'New group'
        : ''
    const row = existing.get(id) ?? document.createElement('button')
    if (!row.parentElement) {
      row.dataset.thread = id
      row.onclick = () => openChat(id)
      inbox.append(row)
    }
    row.className = 'threadRow' + (n ? ' unread' : '')
    row.innerHTML = `${avatar(id)}<span class="preview"><b>${threadName(id)}</b>${snippet ? '<small>' + snippet + '</small>' : ''}</span>${n ? '<b class="counter">' + n + '</b>' : ''}`
  }
}
function backToInbox() {
  return btn('Chats<span id="insideCount"></span>', 'openChat()', 'back')
}
function createGroup() {
  thread = ''
  recipients = []
  changePane(`<div class="bar">${backToInbox()}<h3>New group</h3>${iconBtn('Close chat', closeIcon, 'chatClose()')}</div>
 <small>Select at least two people.</small>
 <div class="recipientList">${r.names.map((name, j) => (j === r.me ? '' : `<label class="threadRow">${avatar(threadId([j]))}<span class="preview">${esc(name)}</span><input type="checkbox" value="${j}" onchange="updateSelection()"></label>`)).join('')}</div>
 <button id="makeGroup" class="primary" onclick="openGroup()" disabled>Create group</button>`)
  updateBadge()
}
function updateSelection() {
  recipients = [...messenger.querySelectorAll('input:checked')].map((t) =>
    Number(t.value),
  )
  $('#makeGroup').disabled = recipients.length < 2
  $('#makeGroup').textContent = recipients.length
    ? 'Create group (' + recipients.length + ')'
    : 'Create group'
}
function openGroup() {
  if (recipients.length >= 2) {
    let id = threadId(recipients)
    savedTitles.add(id)
    openChat(id)
  }
}
// Maintain a stable order across replies, so swiping back returns to the same chat.
function updateSwipeThreads() {
  if (!thread || !messenger.open) return
  swipeThreads = [
    ...new Set([
      ...swipeThreads,
      thread,
      ...r.messages
        .slice()
        .reverse()
        .map((m) => threadId(m.to)),
      ...savedTitles,
    ]),
  ]
  const hint = $('#swipeHint')
  if (hint)
    hint.textContent =
      swipeThreads.length > 1
        ? 'Swipe chats · ' +
          (swipeThreads.indexOf(thread) + 1) +
          ' / ' +
          swipeThreads.length
        : ''
}

function listenForSwipes(list) {
  let origin = null
  list.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0]
      origin =
        e.touches.length === 1 && t.clientX > 20 && t.clientX < innerWidth - 20
          ? { x: t.clientX, y: t.clientY, at: e.timeStamp }
          : null
    },
    { passive: true },
  )
  list.addEventListener('touchcancel', () => {
    origin = null
  })
  list.addEventListener(
    'touchend',
    (e) => {
      const start = origin
      origin = null
      if (
        !start ||
        !list.isConnected ||
        e.touches.length ||
        swipeThreads.length < 2 ||
        e.timeStamp - start.at > 650
      )
        return
      const touch = e.changedTouches[0]
      const dx = touch.clientX - start.x
      if (
        Math.abs(dx) < 55 ||
        Math.abs(dx) < 1.7 * Math.abs(touch.clientY - start.y)
      )
        return
      const direction = dx < 0 ? 1 : -1
      const index =
        (swipeThreads.indexOf(thread) + direction + swipeThreads.length) %
        swipeThreads.length
      if (e.cancelable) e.preventDefault()
      openChat(swipeThreads[index], direction)
    },
    { passive: false },
  )
}

function conversation(direction = 0) {
  changePane(`<div class="bar chatTop">${backToInbox()}<div class="personTitle"><span class="chatNames">${threadName(thread)}</span><small>${members(thread).length === 1 ? 'Private message' : 'Private group'}</small></div>${iconBtn('Close chat', closeIcon, 'chatClose()')}</div>

 <div id="swipeHint"></div><div id="bubbles" role="log" aria-label="Conversation"></div>
 <form id="composer" onsubmit="event.preventDefault();postMessageHere()"><input aria-label="Message" placeholder="Message" id="body" oninput="drafts[thread]=this.value" autocomplete="off" enterkeyhint="send" maxlength="220" required><button class="primary">Send</button></form>`)
  $('#body').value = drafts[thread] || ''
  updateSwipeThreads()
  refreshThread(true)
  const list = $('#bubbles')
  listenForSwipes(list)
  if (direction && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    list.animate?.(
      [
        { transform: 'translateX(' + direction * 22 + 'px)', opacity: 0.5 },
        { transform: 'translateX(0)', opacity: 1 },
      ],
      { duration: 160, easing: 'ease-out' },
    )
  }
  list.addEventListener('scroll', () => {
    if (
      list.scrollHeight - list.scrollTop - list.clientHeight < 44 &&
      r.messages.some((m) => threadId(m.to) === thread && unread(m))
    )
      refreshThread()
  })
  if (window.ResizeObserver) {
    const anchor = new ResizeObserver(() => {
      if (!list.isConnected) {
        anchor.disconnect()
        return
      }
      if (list.dataset.pin !== 'off') list.scrollTop = list.scrollHeight
    })
    list.addEventListener('scroll', () => {
      list.dataset.pin =
        list.scrollHeight - list.scrollTop - list.clientHeight < 44
          ? 'on'
          : 'off'
    })
    chatAnchor = anchor
    anchor.observe(list)
  }
}
function refreshThread(force = false) {
  const list = $('#bubbles')
  if (!list || !thread) return
  let msgs = r.messages.filter((m) => threadId(m.to) === thread)
  let last = msgs.at(-1)
  let nearBottom = list.scrollHeight - list.clientHeight - list.scrollTop < 44
  if (force || list.dataset.last !== last?.id) {
    list.innerHTML =
      msgs
        .map(
          (m) =>
            `<div class="bubble ${m.i === r.me ? 'mine' : ''}">${m.i !== r.me && members(thread).length > 1 ? '<small>' + esc(r.names[m.i]) + '</small>' : ''}${esc(m.body)}</div>`,
        )
        .join('') ||
      '<small class="empty">Only this conversation’s members can read messages here.</small>'
    list.dataset.last = last?.id || ''
    if (force || nearBottom || last?.i === r.me)
      list.scrollTop = list.scrollHeight
  }
  if (
    !document.hidden &&
    (force ||
      nearBottom ||
      list.scrollHeight - list.scrollTop - list.clientHeight < 44) &&
    msgs.some(unread)
  ) {
    for (let m of msgs) readIds.add(m.id)
    localStorage.setItem(roomRead, JSON.stringify([...readIds].slice(-160)))
  }
  updateBadge()
}
async function postMessageHere() {
  const id = thread,
    input = $('#body'),
    body = input.value.trim()
  if (!body || !id) return
  input.value = ''
  drafts[id] = ''
  let ok = await send('chat', { to: members(id), body, session: r.session })
  if (!ok && !drafts[id]) {
    drafts[id] = body
    if (id === thread && $('#body') && !$('#body').value)
      $('#body').value = body
  }
}
