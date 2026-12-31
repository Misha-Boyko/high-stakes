// Shared by the room worker and the browser, including the lobby.
const maxPlayers = 8

// Stable room IDs keep existing links, replays and rooms working.
const partyPicks = [22, 16, 12, 15, 27]
const extraSeconds = [
  45,
  44,
  42,
  45,
  42,
  42, // team races
  100,
  80,
  90,
  85,
  85,
  75,
  95,
  75,
  90,
  90, // word and precision games
  80,
  80,
  80,
  80, // duels
]
const extraPicks = extraSeconds.map((_, i) => 30 + i)
const extraDuels = [46, 47, 48, 49]
const allPicks = [...partyPicks, ...extraPicks]
const isExtra = (k) =>
  Number.isInteger(k) && k >= 30 && k < 30 + extraSeconds.length
const needs3D = (k) =>
  k === 27 || (isExtra(k) && k < 36) || [46, 47, 49].includes(k)
const phoneGames = partyPicks.filter((k) => !needs3D(k))
const allowedPicks = (list) => {
  const cards = Array.isArray(list)
    ? [...new Set(list.filter((k) => allPicks.includes(k)))]
    : []
  return cards.length ? cards : partyPicks
}
const miniScore = (k, value) =>
  k === 22 || k === 27 ? value + ' left' : value + '%'
