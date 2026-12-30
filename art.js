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
          : g === 5
            ? rot(
                -12,
                '<rect x="18" y="62" width="92" height="92" rx="18" fill="#fff6df"/>' +
                  circle(44, 88, 7, ink) +
                  circle(64, 108, 7, ink) +
                  circle(84, 128, 7, ink),
              ) +
              rot(
                14,
                '<rect x="98" y="42" width="84" height="84" rx="17" fill="#d4ff61"/>' +
                  circle(121, 65, 6, ink) +
                  circle(159, 65, 6, ink) +
                  circle(121, 103, 6, ink) +
                  circle(159, 103, 6, ink),
              )
            : g === 4
              ? '<path fill="#e9709f" d="M80 150H120L113 184Q100 191 91 183Z"/><path fill="#ff9fc4" d="M100 34Q86 14 65 25Q42 22 37 44Q14 52 20 77Q4 96 18 117Q18 142 42 145Q54 166 78 158Q90 166 100 156Z"/><path fill="#94eacb" d="M100 34Q114 14 135 25Q158 22 163 44Q186 52 180 77Q196 96 182 117Q182 142 158 145Q146 166 122 158Q110 166 100 156Z"/><path d="M100 34V74M100 142V156M62 27Q60 45 76 50M37 46Q46 62 62 58M20 78Q31 86 39 78M43 144Q42 132 54 129M138 27Q140 45 124 50M163 46Q154 62 138 58M180 78Q169 86 161 78M157 144Q158 132 146 129" fill="none"/><path fill="#fff6df" d="M46 91H94Q94 119 70 119Q46 119 46 91ZM106 91H154Q154 119 130 119Q106 119 106 91Z"/><path d="M79 94V102M121 94V102" stroke-width="13"/><path d="M42 91H96M104 91H158" stroke-width="9"/><path d="M80 134Q104 146 124 128" fill="none"/>'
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
      (g > 4 ? '' : rot(77, star) + rot(258, star)) +
      '</g>',
  )
}
