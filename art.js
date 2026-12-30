const svg = (content, box = '0 0 200 200') =>
    '<svg viewBox="' + box + '" aria-hidden="true">' + content + '</svg>',
  circle = (x, y, r, c) =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>',
  rot = (d, s) => '<g transform="rotate(' + d + ' 100 100)">' + s + '</g>',
  many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
const star =
  '<path d="M32 36L37 54L53 60L37 65L32 84L26 65L11 60L26 54Z" fill="#fff6df"/>'
function art(g) {
  let a =
    g === 0
      ? '<path fill="#fff6df" d="M39 172L48 111Q50 52 105 52Q163 53 165 124L181 179L148 162L130 184L106 166L78 185L65 167Z"/><path fill="#191523" d="M50 94Q100 72 162 89L159 116Q112 145 98 119Q57 146 50 94Z"/><path d="M67 99L91 106Q74 124 67 99M141 97L116 105Q135 122 141 97" fill="white" stroke="none"/><path d="M40 77L64 67L77 24L103 32L127 21L148 64L177 75Q121 91 40 77Z" fill="#41335f"/><path d="M65 64L146 60" stroke="#ffb954" stroke-width="9"/><path d="M92 144Q103 136 117 144" fill="none"/>'
      : g === 1
        ? rot(
            -20,
            '<rect x="32" y="32" width="99" height="136" rx="13" fill="#80caff"/><path d="M47 60L56 45L65 60L56 75Z" fill="white"/>',
          ) +
          rot(
            10,
            '<rect x="79" y="30" width="98" height="139" rx="12" fill="#fff1ce"/><path fill="#ff625a" d="M124 136L91 93Q87 66 109 71L124 86L138 71Q162 68 157 94Z"/><path d="M91 43H103M153 156H165"/>',
          )
        : g === 2
          ? circle(100, 104, 82, ink) +
            circle(100, 100, 82, cream) +
            many(12, (i) =>
              rot(
                30 * i,
                '<path d="M100 100L81 32Q100 26 119 32Z" fill="' +
                  ['#ff7069', '#b994ff', '#94eacb'][i % 3] +
                  '"/>' +
                  circle(100, 24, 2, ink),
              ),
            ) +
            circle(100, 100, 20, cream) +
            circle(100, 100, 9, ink) +
            '<path d="M80 10H120L100 50Z" fill="#ff625c"/>'
          : g === 4
            ? '<path fill="#ff9fc4" d="M12 176Q2 98 56 96Q106 98 98 176Z"/><path fill="#94eacb" d="M102 176Q94 98 144 96Q198 98 188 176Z"/><path d="M36 128V135M66 128V135M134 128V135M164 128V135M41 151Q52 160 63 151M137 151Q148 160 159 151" fill="none"/><path fill="#fff6df" d="M62 74Q36 70 44 46Q46 22 74 27Q90 6 114 20Q142 12 150 36Q172 52 148 70Q130 84 100 77Q80 84 62 74Z"/><path d="M75 57H125" stroke-width="8"/>' +
              circle(62, 87, 4, cream) +
              circle(138, 87, 4, cream)
          : circle(100, 109, 80, ink) +
            circle(100, 100, 80, cream) +
            circle(100, 100, 69, '#514971') +
            many(7, (i) =>
              rot(
                (i * 360) / 7,
                circle(100, 53, 18, ink) +
                  circle(
                    100,
                    52,
                    13,
                    [1, 4].includes(i) ? '#ffbf44' : '#2e293e',
                  ) +
                  circle(100, 52, 6, [1, 4].includes(i) ? '#ff776a' : ink),
              ),
            ) +
            circle(100, 100, 19, cream) +
            circle(100, 100, 8, ink)
  return svg(
    '<g stroke="' +
      ink +
      '" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">' +
      a +
      (g === 4 ? '' : rot(77, star) + rot(258, star)) +
      '</g>',
  )
}
