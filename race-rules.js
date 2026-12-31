// Shared by the phone and the room. Only physical control indices travel
// over the network. Progress and mistakes are derived from the same board.
const isRace = (k) => k === 4 || k === 5 || k === 6
const raceSeconds = 16
function raceRead(k, target, taps) {
  const cells = Array(target.length).fill(0)
  let done = 0,
    faults = 0,
    selected = null
  const max = k === 5 ? target.reduce((a, b) => a + b, 0) : target.length
  for (const i of taps) {
    if (
      done === max ||
      !Number.isInteger(i) ||
      i < 0 ||
      i >= (k === 4 ? 8 : target.length)
    )
      return null
    if (k === 4) {
      if (i < 4) {
        if (!cells[i]) selected = i
      } else if (selected != null && !cells[target[i - 4]]) {
        if (target[i - 4] === selected) {
          cells[selected] = 1
          done++
          selected = null
        } else faults++
      }
    } else if (k === 5) {
      if (cells[i] < target[i]) {
        cells[i]++
        done++
      }
    } else if (!cells[i]) {
      if (target[i] === done + 1) {
        cells[i] = 1
        done++
      } else faults++
    }
  }
  return { cells, selected, done, max, faults }
}
