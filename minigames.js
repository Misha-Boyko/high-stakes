// Stable room IDs keep old invites and replay history compatible.
const partyPicks = [22, 16, 12, 15, 27]
const needs3D = (k) => k === 27
const phoneGames = partyPicks.filter((k) => !needs3D(k))
const allowedPicks = (list) => {
  const cards = Array.isArray(list)
    ? partyPicks.filter((k) => list.includes(k))
    : []
  return cards.length ? cards : partyPicks
}
const miniScore = (k, value) =>
  k === 22
    ? value + ' left'
    : k === 27
      ? value + (value === 1 ? ' KO' : ' KOs')
      : value + '%'
