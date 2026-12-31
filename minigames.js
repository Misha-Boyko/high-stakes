// This order also controls the solo picker and tour. Existing rooms keep
// their original numeric game IDs across releases.
const partyPicks = [22, 16, 12, 15]
// Experimental games can only be reached through solo practice links.
const partyOptions = [...partyPicks, 23, 24]
const miniOrder = [...partyOptions, 20, 8, 21, 17, 7, 10, 13, 11, 9, 18, 14, 19]
const needs3D = (k) => k === 19 || k === 20 || k === 21
const flatGames = miniOrder.filter((k) => !needs3D(k))

const allowedPicks = (list) => {
  const cards = Array.isArray(list)
    ? partyOptions.filter((k) => list.includes(k))
    : []
  return cards.length ? cards : partyPicks
}
const miniScore = (k, value) =>
  k === 22 ? value + ' left' : k === 23 ? String(value) : value + '%'
