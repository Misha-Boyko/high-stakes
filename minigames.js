// This order also controls the solo picker and tour. Existing rooms keep
// their original numeric game IDs across releases.
const partyPicks = [22, 16, 12, 15]
const phoneGames = [...partyPicks, 23, 24]
const newRaces = [29, 26, 28, 25, 27]
const games3D = [...newRaces, 19, 21, 20]
const partyOptions = [...phoneGames, ...games3D]
// Earlier prototypes stay behind the solo testing link.
const miniOrder = [...partyOptions, 8, 17, 7, 10, 13, 11, 9, 18, 14]
const needs3D = (k) => games3D.includes(k)
const flatGames = miniOrder.filter((k) => !needs3D(k))
// Older practice rooms save the tour length. Each tour has a distinct size.
const botTours = [
  miniOrder,
  flatGames,
  partyPicks,
  phoneGames,
  newRaces,
  games3D,
]
const tourFor = (mix, flat) =>
  flat ? flatGames : (botTours[mix - 1] ?? miniOrder)
const allowedPicks = (list) => {
  const cards = Array.isArray(list)
    ? partyOptions.filter((k) => list.includes(k))
    : []
  return cards.length ? cards : partyPicks
}
const miniScore = (k, value) =>
  k === 22 ? value + ' left' : k === 23 ? String(value) : value + '%'
