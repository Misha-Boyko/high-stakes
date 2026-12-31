const S='C:/Users/ericx/AppData/Local/Temp/claude/s/441026375133/scratchpad'
const ed=require(S+'/ed.cjs')
ed('arcade.js',[
["      if (!input.taps) return\n      p.n += input.taps\n      p.kick = 1\n","      if (!input.taps) return\n      p.kick = 1\n      // A mouse clicks faster than a thumb taps. Past this speed the extra\n      // taps do nothing, so phones and computers drill the same.\n      if (run.t < (p.free ?? 0)) return\n      p.free = run.t + 0.14\n      p.n++\n"],
])
ed('worker.mjs',[
["    talkSeconds: [10, 20, 40].includes(v.talkSeconds) ? v.talkSeconds : 20,","    talkSeconds: [10, 15, 30].includes(v.talkSeconds) ? v.talkSeconds : 15,\n    mole: v.mole === 0 ? 0 : 1,"],
])
ed('agent.mjs',[
["// warmup > role > six jobs of (pick > play > reveal > [drink]) > accuse > end\n","// warmup > role > six jobs of (pick > play > reveal > [drink]) > accuse > end\n// The host can turn moles off. Then it's only the games, with no warm-up, roles,\n// captains or accusing.\n"],
["const agentSeconds = { role: 25, pick: 16, reveal: 10, accuse: 30 }","const agentSeconds = { role: 25, pick: 16, reveal: 7, accuse: 30 }"],
["  r.moles = [0, 1].flatMap((t) =>\n    r.sureMoles || Math.random() < 0.6 ? [pick(agentCrew(r, t))] : [],\n  )","  r.moles = [0, 1].flatMap((t) =>\n    r.rules.mole && (r.sureMoles || Math.random() < 0.6)\n      ? [pick(agentCrew(r, t))]\n      : [],\n  )"],
["  r.step = 0\n","  r.step = 0\n  if (!r.rules.mole) return agentNextJob(r)\n"],
["  if (r.job >= agentJobs) return agentPhase(r, 'accuse')\n  r.k = r.lineup[r.job]\n  r.drillers = [null, null]\n","  if (r.job >= agentJobs)\n    return r.rules.mole ? agentPhase(r, 'accuse') : agentFinish(r)\n  r.k = r.lineup[r.job]\n  r.drillers = [null, null]\n  // Without moles, just show the next game for a moment.\n  if (!r.rules.mole) return agentPhase(r, 'pick', 8)\n"],
["  const star = loser < 0 ? null : r.drillers[1 - loser]\n","  // Without a Driller, the winning crew's best player gives.\n  const best = here\n    .filter((j) => r.team[j] === 1 - loser)\n    .sort((a, b) => results[b].score - results[a].score)[0]\n  const star =\n    loser < 0 ? null : r.rules.mole ? r.drillers[1 - loser] : (best ?? null)\n"],
["  for (const j of indices(r.p)) {\n    if (!agentBot(r, j)) continue\n","  for (const j of indices(r.p)) {\n    if (!agentBot(r, j) || !r.rules.mole) continue\n"],
["    r.drillers = r.drillers.map((j, t) => j ?? pick(agentChoices(r, t)))\n","    if (r.rules.mole)\n      r.drillers = r.drillers.map((j, t) => j ?? pick(agentChoices(r, t)))\n"],
["  if (r.phase === 'pick') {\n    const captain","  if (r.phase === 'pick' && r.rules.mole) {\n    const captain"],
["  if (r.phase === 'pick') s.choices","  s.moleOn = !!r.rules.mole\n  if (r.phase === 'pick' && r.rules.mole)\n    s.choices"],
["  if (r.phase !== 'warmup' && !r.end) s.mole","  if (s.moleOn && r.phase !== 'warmup' && !r.end) s.mole"],
])
ed('agent.js',[
["  if (s.phase === 'pick')\n    return s.captains[t]","  if (s.phase === 'pick')\n    return s.moleOn && s.captains[t]"],
["  display ? '' : btn('Check my role'","  display || !r.moleOn\n    ? ''\n    : btn('Check my role'"],
["function agentPickView() {\n  const mine = agentAction(r) === 'pick'\n  const game = arcade[r.k]\n","// Nobody has to press anything after a game. The clock moves everyone on.\nconst agentSkip = (label = 'Skip') =>\n  display || r.mine != null ? '' : btn(label, agentTap(true), 'quiet skip')\nfunction agentPickView() {\n  const mine = agentAction(r) === 'pick'\n  const game = arcade[r.k]\n  const next = `<div class=\"nextUp\">${demoCanvas()}<div><small>Next up</small><h3>${game.name}</h3><p>${game.how}</p></div></div>`\n  if (!r.moleOn)\n    return `${next}${agentColumns((j) => agentRow(j, r.history.length ? 'Average ' + agentAverage(j) : ''))}${agentSkip('Ready')}`\n"],
["    const scores = r.history.map((h) => h.results[j].score)\n    return scores.length\n      ? 'Average ' +\n          Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)\n      : 'Warm-up ' + r.warm[j].score\n","    return r.history.length\n      ? 'Average ' + agentAverage(j)\n      : 'Warm-up ' + r.warm[j].score\n"],
["  return `<div class=\"nextUp\">${demoCanvas()}<div><small>Next up</small><h3>${game.name}</h3><p>${game.how}</p></div></div><p>${line}</p>","  return `${next}<p>${line}</p>"],
["function agentReveal(fresh) {","const agentAverage = (j) =>\n  Math.round(\n    r.history.reduce((sum, h) => sum + h.results[j].score, 0) /\n      r.history.length,\n  )\nfunction agentReveal(fresh) {"],
["r.job === 5 ? `<br>Warm-up","r.job === 5 && r.moleOn ? `<br>Warm-up"],
["  const next =\n    display || r.mine != null\n      ? ''\n      : primary(\n          r.history.at(-1).drinks ? 'Who drinks?' : 'Next',\n          agentTap(true),\n        )\n",""],
["${table}</div>${next}<small class=\"agentWait\"></small>`\n}\n// A break","${table}</div>${agentSkip()}`\n}\n// A break"],
["`<div class=\"glass\" style=\"--av:${playerColor(j)}\"><b>","`<div class=\"glass${j === r.me ? ' own' : ''}\" style=\"--av:${playerColor(j)}\"><b>"],
["  const title =\n    display || own ? 'Drink!' : give === r.me ? 'Hand them out!' : 'You’re safe'\n","  // Every screen names everybody who drinks, so nobody gets away with it.\n  const anyone = sips.some((n) => n)\n  const title = !anyone\n    ? 'Nobody drinks'\n    : loser < 0\n      ? 'Drink!'\n      : `${crews[loser]} drink!`\n  const you =\n    display || !anyone\n      ? ''\n      : own\n        ? `<strong>You: ${sipsText(own)}</strong>`\n        : '<strong>You’re safe</strong>'\n"],
["  const next =\n    display || r.mine != null\n      ? ''\n      : primary(own ? 'Done. Next job' : 'Next job', agentTap(true))\n",""],
["${own === 0 ? ' safe' : ''}\"><h3>${title}</h3>${own ? `<strong>${sipsText(own)}</strong>` : ''}<p>","${anyone ? '' : ' safe'}\"><h3>${title}</h3>${agentGlasses(sips)}${you}<p>"],
["</p></div>${agentGlasses(sips)}${gift}${next}<small>Optional · Any drink · <span class=\"agentWait\"></span></small>","</p></div>${gift}<small>Optional · Any drink</small>${agentSkip()}"],
["  return [title, `${race} · <b>${gain}</b>`]","  return [r.moleOn || !won ? title : 'You win!', `${race} · <b>${gain}</b>`]"],
["  const unmasked = crews\n    .map(","  const unmasked = (r.moleOn ? crews : [])\n    .map("],
["    const note = moles.includes(j)\n      ? 'Mole'\n","    const note = !r.moleOn\n      ? 'Average ' + agentAverage(j)\n      : moles.includes(j)\n      ? 'Mole'\n"],
["${agentRace()}${unmasked}${last}${table}`","${agentRace()}${unmasked}${sips?.some((n) => n) ? `<div class=\"drinkTime\"><h3>Last drinks!</h3>${agentGlasses(sips)}</div>` : ''}${last}${table}`"],
["  if (display)\n    return impact('bang', moles.length ? 'Unmasked!' : 'No moles!', names)\n","  if (display && !s.moleOn)\n    return impact('bang', winner < 0 ? 'Dead heat!' : crews[winner] + ' win!')\n  if (display)\n    return impact('bang', moles.length ? 'Unmasked!' : 'No moles!', names)\n"],
["    '<small>Two crews play six live teamwork games. A mole trips on purpose. With 6 or 7 players each crew has one. With 4 or 5 it might not.</small>' +\n","    '<small>Two crews play six live teamwork games. With moles on, a traitor trips on purpose. With 6 or 7 players each crew has one. With 4 or 5 it might not.</small>' +\n    choice(\n      'Secret moles',\n      'mole',\n      [\n        [1, 'On'],\n        [0, 'Off, just the games'],\n      ],\n      options.mole ?? 1,\n    ) +\n"],
["      'Time to drink and argue',","      'Time to drink',"],
["      [10, 20, 40].map((n) => [n, n + ' sec']),\n      options.talkSeconds ?? 20,","      [10, 15, 30].map((n) => [n, n + ' sec']),\n      options.talkSeconds ?? 15,"],
["      'Driller counts',","      'Driller counts (with moles)',"],
])
ed('app.js',[["Naming your mole at the end pays $200. Drinks are optional.'","Naming your mole at the end pays $200. Moles and drinks can be turned off.'"]])
let c=require('fs').readFileSync('agent.css','utf8')
c+=`
/* Who drinks has to be readable from across the table. */
.drinkTime .glasses {
  margin: 10px 0;
}
.drinkTime .glass b {
  font-size: 24px;
}
.drinkTime .glass.own {
  outline: 4px solid #2b1703;
}
.tv .drinkTime .glass b {
  font-size: 5vh;
}
`
require('fs').writeFileSync('agent.css',c)
ed('agent-test.mjs',[
["for (const id of ['driller', 'talkSeconds', 'agentDrinks'])","for (const id of ['driller', 'talkSeconds', 'agentDrinks', 'mole'])"],
["    else assert.match(solo.$('.drinkTime').textContent, /Drink!|safe|Hand/)\n    solo.$('.game .primary').click()","    else {\n      const { sips } = settings().history.at(-1).drinks\n      assert.equal(\n        solo.w.document.querySelectorAll('.glass').length,\n        sips.filter((n) => n).length,\n        'Every screen names everybody who drinks',\n      )\n    }\n    assert(!solo.$('.game .primary'), 'Nobody has to press a button')\n    solo.$('.skip').click()"],
["console.log('Double Agent crews, secrets, scoring, payouts and timeouts passed')","// With moles off it is only the games: no warm-up, roles, captains or accusing.\ns = await open(6, { mole: 0 })\nassert.equal(s.phase, 'pick')\nassert(!('mole' in s) && !s.moleOn)\nassert.deepEqual(load().moles, [])\nconst phases = new Set()\nfor (let k = 0; k < 40 && !load().end; k++) {\n  phases.add(load().phase)\n  if (load().phase === 'play') {\n    unlock()\n    for (const i of seats()) await act(report(load().team[i] ? 40 : 90), i)\n    const { drinks } = load().history.at(-1)\n    assert.equal(drinks.loser, 1)\n    assert.equal(load().team[drinks.give], 0, 'The best winner gives')\n  } else await ready()\n}\nassert.deepEqual([...phases], ['pick', 'play', 'reveal', 'drink'])\nassert.deepEqual(\n  load().result.pay,\n  load().team.map((t) => (t ? 0 : 300)),\n)\nassert(load().result.sips.every((n) => n === 0))\nconsole.log('Double Agent crews, secrets, scoring, payouts and timeouts passed')"],
])
