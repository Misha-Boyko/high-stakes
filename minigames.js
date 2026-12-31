// This order also controls the solo picker and tour. Existing rooms keep
// their original numeric game IDs across releases.
const partyPicks = [22, 16, 12, 15]
const miniOrder = [...partyPicks, 20, 8, 21, 17, 7, 10, 13, 11, 9, 18, 14, 19]
const needs3D = (k) => k === 19 || k === 20 || k === 21
const flatGames = miniOrder.filter((k) => !needs3D(k))
