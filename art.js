const svg = (content, box = '0 0 200 200') =>
    '<svg viewBox="' + box + '" aria-hidden="true">' + content + '</svg>',
  circle = (x, y, r, c) =>
    '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>',
  rot = (d, s) => '<g transform="rotate(' + d + ' 100 100)">' + s + '</g>',
  many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')

// Small ink accents are part of the illustrations, so they scale with the art.
function glint(x, y, size, color = cream) {
  return `<path transform="translate(${x} ${y}) scale(${size})" d="M-11 1Q-2-1 0-15Q2-2 11-1Q2 1 0 15Q-2 3-11 1Z" fill="${color}" stroke-width="3.5"/>`
}

function imposterArt() {
  return `<g transform="rotate(-9 100 100)">
    <path fill="#8e7bca" d="M42 120L26 159L45 155L28 184L73 167L61 125Z"/>
    <path fill="${cream}" d="M40 169Q52 143 49 114C44 68 76 50 103 51C146 51 156 85 156 109Q157 151 179 174L147 164L134 185L109 168L86 184L71 164L47 178L52 162Z"/>
    <path fill="#c5b2e8" stroke="none" d="M52 98Q83 80 151 87Q154 134 172 169L143 149L133 174L113 161L90 176L105 151L93 145Q124 149 128 124L117 105L60 124Z"/>
    <path fill="#8172b1" stroke="none" d="M53 109L75 128L52 123ZM127 119L151 99L149 124L135 142Z"/>
    <path fill="${ink}" d="M50 90L155 87L155 108L146 111Q132 135 104 119Q77 137 59 114L50 112Z"/>
    <path fill="#fffaf0" stroke="none" d="M62 96L95 109Q72 126 62 96M112 109L144 96Q133 126 112 109"/>
    <path fill="#ffc84e" d="M87 135Q98 144 116 133Q107 151 97 144Z" stroke-width="3.5"/>
    <path fill="#d45d56" d="M150 106Q175 106 187 96L182 111L186 115Q170 121 150 112Z M152 108Q173 114 186 133L174 129L172 140L150 113Z" stroke-width="4"/>
    <path d="M61 140l-3 9m9-9l-2 5m76-13l3 12" stroke-width="2.7" opacity=".55"/>
    <g transform="rotate(6 98 58)">
      <path fill="#8560cc" d="M49 76L58 32Q61 16 76 19L103 27L132 17Q142 14 145 27L158 76Z"/>
      <path stroke="none" fill="#433264" d="M110 32L142 24L155 71L100 73L122 44L89 35Z"/>
      <path d="M67 40L70 31L88 35" fill="none" stroke="#d9bdff" stroke-width="5"/>
      <path fill="#fff1cf" d="M116 61L124 32L149 39L142 69Z" stroke-width="3.7"/>
      <path fill="${ink}" stroke="none" d="M134 40Q144 55 134 52L135 56L127 54L131 51Q120 50 134 40"/>
      <path fill="#ffaf43" d="M53 54Q95 64 152 53L157 72L51 72Z" stroke-width="4"/>
      <path fill="#52398a" d="M22 75Q80 55 177 75L189 88Q118 101 18 85Z"/>
      <path d="M32 78Q75 69 114 74" stroke="#c19bff" stroke-width="3" fill="none"/>
    </g>
  </g>${glint(27, 57, 0.92)}${glint(164, 21, 0.6, '#f9bb54')}`
}

function majorityArt() {
  return `<g transform="rotate(-17 81 105)">
    <rect x="24" y="28" width="103" height="143" rx="12" fill="#436aa5"/>
    <rect x="23" y="23" width="103" height="143" rx="11" fill="#7ac9fa"/>
    <path d="M34 32H112M31 55V40M31 61v4" stroke="#d7f3ff" stroke-width="3" fill="none"/>
    <path fill="#245b9a" stroke-width="4" d="M77 55L103 95L77 134L51 95Z"/>
    <path fill="#b6eeff" stroke="none" d="M77 61L77 95H56Z"/>
    <path fill="${ink}" stroke="none" d="M43 38L52 51L43 64L34 51Z"/>
    <path d="M35 151L43 142M42 153L49 145" stroke-width="2.4"/>
  </g>
  <g transform="rotate(14 129 105)">
    <rect x="74" y="34" width="105" height="142" rx="11" fill="#bf826b"/>
    <rect x="73" y="29" width="105" height="142" rx="11" fill="${cream}"/>
    <path d="M77 156L171 43L175 125L151 168H92Z" fill="#f4d9af" stroke="none"/>
    <path d="M82 63V41H108M128 39H158" stroke="white" stroke-width="3" fill="none"/>
    <path fill="#ff5b56" d="M125 133C110 119 88 109 90 89C93 72 111 67 125 82C147 58 175 87 154 108Z"/>
    <path d="M125 82L117 97L131 100L125 115L135 112L125 133" fill="none" stroke-width="4"/>
    <path d="M99 91Q99 82 109 82" fill="none" stroke="#ffd7af" stroke-width="4"/>
    <path fill="#dc3740" stroke="none" d="M90 61Q73 43 86 45L90 48L94 45Q107 43 90 61ZM160 141Q178 159 164 157L160 154L156 157Q143 159 160 141Z"/>
    <path d="M82 156L88 148M88 157L95 148M96 156L99 152" fill="none" opacity=".6" stroke-width="2"/>
  </g>${glint(24, 147, 1.05)}${glint(142, 16, 0.78, '#ffbc45')}`
}

function wheelArt() {
  const paints = ['#ff6358', '#ffbe49', '#56c9a3', '#66518d']
  const sectors = many(12, (i) =>
    rot(
      i * 30,
      `<path d="M100 100L82 33Q100 28 118 33Z" fill="${paints[i % 4]}" stroke-width="3.5"/>
    <path d="M88 38L91 49L94 37Z" fill="white" opacity=".38" stroke="none"/>` +
        '<circle cx="100" cy="25" r="2.7" fill="#100f1a" stroke="none"/>' +
        (i % 3 === 0
          ? `<path fill="#fff1cf" stroke-width="1.5" d="M100 39L103 45L109 46L104 51L105 58L100 54L95 58L96 51L91 46L97 45Z"/>`
          : ''),
    ),
  )
  return `<g transform="rotate(12 100 100)">
    ${circle(100, 108, 81, '#c1774e')}
    ${circle(100, 100, 81, cream)}
    ${sectors}
    <path d="M23 85A78 78 0 0 1 72 28M152 42L160 50" stroke="white" stroke-width="4" fill="none"/>
    ${circle(100, 100, 20, '#ffba50')}
    ${circle(100, 100, 11, cream)}
    ${circle(100, 100, 4, ink)}
    <path d="M84 10L119 10Q125 10 122 17L104 47Q101 53 97 47L80 16Q77 10 84 10Z" fill="#ff5759"/>
    <path d="M88 17H106" stroke="#ffa959" stroke-width="3"/>
    ${circle(101, 24, 4.8, cream)}
    </g>
    <g stroke-width="3" fill="none" stroke="#fff1cf"><path d="M16 67Q28 36 66 20M155 179Q182 161 188 136M171 177L181 167"/></g>
    ${glint(169, 41, 0.93)}${glint(32, 163, 0.7, '#ffca58')}`
}

function rouletteArt() {
  const chambers = many(7, (i) => {
    const brass = i === 1 || i === 4
    const shell = brass
      ? circle(100, 52, 15.3, '#ffad38') +
        circle(100, 51, 12.6, '#ffd271') +
        '<path d="M91 49Q94 40 103 42" stroke="#fff4be" fill="none" stroke-width="3"/>' +
        circle(100, 52, 5.4, '#d36235')
      : circle(100, 52, 15, ink) +
        '<path d="M88 50A13 13 0 0 1 107 41Q92 42 95 60Z" fill="#414361" stroke="none"/>'
    return rot(
      (i * 360) / 7,
      `<g stroke-width="2.6">
      ${circle(100, 51, 19.5, '#abc1c0')}${circle(100, 52, 17, '#484562')}${shell}
    </g>`,
    )
  })
  return `<g transform="rotate(-18 100 100)">
    <path d="M17 84V111C18 211 184 217 183 111V84Z" fill="#373451"/>
    <path d="M26 109V142M36 120V155M58 148V172M133 145V177M165 123V159" fill="none"/>
    <path d="M65 152V173M73 154V177M158 135V162" stroke="#71728d" stroke-width="3.5"/>
    <g transform="translate(0 2) scale(1 .89)">
      ${circle(100, 100, 83, '#ffefc8')}
      ${circle(100, 100, 76, '#626584')}
      <path d="M27 92Q27 45 90 28L150 48L58 145L31 123Z" fill="#96a5b1" stroke="none"/>
      <path fill="#3d3d5c" d="M174 94Q176 158 100 175L65 164L147 66Z" stroke="none"/>
      ${chambers}
      ${circle(100, 100, 22, cream)}
      ${circle(100, 100, 13, '#797e91')}
      <path d="M94 105L106 95" fill="none" stroke-width="6"/>
      <path d="M26 88Q33 47 67 34M76 30L88 27" fill="none" stroke="white" stroke-width="4"/>
    </g>
  </g>
  ${glint(42, 39, 1.08)}${glint(163, 151, 0.74, '#ffbd50')}`
}

function sameBrainArt() {
  // Both reels land on the same thought.
  const reel = `<g stroke-width="4">
    <rect x="0" y="0" width="64" height="65" rx="6" fill="${cream}"/>
    <path fill="#d9b797" stroke="none" d="M3 4H61V13Q32 8 3 13ZM3 54Q32 61 61 54V61H3Z"/>
    <path d="M19 34Q35 29 38 13Q49 24 44 42" fill="none" stroke-width="3.6"/>
    <path fill="#5adaa4" d="M36 17Q20 8 14 21Q29 27 36 17Z" stroke-width="3"/>
    <circle cx="20" cy="39" r="11" fill="#ff5249"/>
    <circle cx="44" cy="43" r="11" fill="#ff5249"/>
    <path d="M14 38L17 35M38 42L41 39" fill="none" stroke="#fff6d8" stroke-width="3"/>
  </g>`
  return `<g transform="rotate(-6 132 103)" stroke-width="5.8">
    <path fill="#ff89ac" d="M58 87Q34 61 62 44Q63 20 91 24Q111 1 133 20Q160 5 174 31C204 28 208 61 198 77Z"/>
    <path fill="#d34772" stroke="none" d="M53 60Q71 72 83 55Q93 73 116 54Q133 64 155 58Q174 72 198 48L194 80H59Z"/>
    <path d="M62 44Q78 39 84 54M91 24Q86 41 103 39Q118 38 115 55M133 20Q128 36 141 43Q147 48 143 55M174 31Q156 31 159 47M180 52Q195 48 200 60" fill="none" stroke-width="5"/>
    <path d="M73 36L80 31M101 26Q110 17 119 22M144 26Q154 21 162 28" fill="none" stroke="#ffe3cd" stroke-width="5"/>
    <path fill="#d89346" d="M208 112H231L245 62L257 65L243 135H208Z"/>
    ${circle(251, 58, 17, '#ff564b')}
    <path d="M241 56Q242 49 249 48" fill="none" stroke="${cream}" stroke-width="4"/>
    <rect x="189" y="94" width="42" height="54" rx="12" fill="#efa849"/>
    <path fill="#83284b" d="M54 61H196L218 75Q224 79 224 90V161Q224 178 208 178H58Z"/>
    <path fill="#ee4b43" d="M54 61H188Q203 61 203 76V164Q203 178 189 178H54Q38 178 38 162V77Q38 61 54 61Z"/>
    <path fill="#a32c46" stroke="none" d="M41 142L198 107V164Q198 175 187 175H54Q41 175 41 162Z"/>
    <path d="M48 83V76Q48 69 56 69H82M94 69H99" fill="none" stroke="${cream}" stroke-width="4"/>
    <rect x="50" y="75" width="141" height="81" rx="10" fill="#ffbf53" stroke-width="4"/>
    <g transform="translate(56.5 83)">${reel}</g>
    <g transform="translate(120.5 83)">${reel}</g>
    <path d="M37 104L50 115L37 126ZM205 104L191 115L205 126Z" fill="#ffca55" stroke-width="3.5"/>
    <path d="M85 168H155" stroke-width="7"/>
    <path d="M86 173H153" stroke="#f7985b" stroke-width="2.6"/>
    <g fill="#ffda8c" stroke="none"><circle cx="58" cy="166" r="3.8"/><circle cx="182" cy="166" r="3.8"/></g>
    </g>
    <path d="M21 61L10 52M33 48L26 30M203 14L211 5M214 27L229 19" stroke="${cream}" stroke-width="5" fill="none"/>
    ${glint(24, 129, 1.2, '#ffbb47')}${glint(242, 168, 1.15)}${glint(52, 27, 0.78)}`
}

function art(g) {
  const illustration = [
    imposterArt,
    majorityArt,
    wheelArt,
    rouletteArt,
    sameBrainArt,
  ][g]()
  return svg(
    `<g stroke="${ink}" stroke-width="5.2" stroke-linejoin="round" stroke-linecap="round">${illustration}</g>`,
    g === 4 ? '0 0 280 200' : undefined,
  )
}

// Large single-ink drawings bleed off the edges of the table. Each lives
// in its own corner so the center is clear in portrait and in landscape.
function tableArt() {
  const glass = `
    <path d="M35 68Q100 45 164 72L142 165Q100 185 53 166Z"/>
    <ellipse cx="99" cy="71" rx="64" ry="16"/>
    <path d="M44 105Q99 128 156 104M50 144Q104 169 148 147M65 162Q91 171 126 163M62 118L66 138M134 121L130 144"/>
    <path d="M67 105L76 86L100 93L102 100L93 123Q90 127 85 124L67 119Q61 117 67 105ZM76 107L83 98M106 107L114 88L138 92L140 97L134 117L128 123L111 118M115 107L118 100"/>
    <path d="M126 79L159 16L166 20L136 72"/>
    <path d="M32 68Q1 46 20 22C41 -2 79 17 68 49M31 56Q9 41 29 27Q51 16 59 42M39 40L30 23M23 44L39 40L52 27M39 40L36 53"/>
    <path stroke-width="3" d="M21 101L29 123M28 136L36 154M177 81L172 105M70 134L72 141M76 133L78 141M82 134L83 140M6 77Q-1 85 6 90Q16 88 12 80Z"/>
  `
  const die = `<path d="M11 38L46 17Q52 13 60 17L94 36Q100 39 99 47L95 89Q95 95 89 98L54 114Q48 117 41 113L9 92Q4 89 5 82L6 45Q6 40 11 38ZM8 40L48 62L97 39M48 62L46 111"/>
    <g fill="currentColor" stroke="none">
      <ellipse cx="51" cy="37" rx="8.5" ry="5.7"/>
      <ellipse cx="18" cy="59" rx="4.7" ry="6"/><ellipse cx="27" cy="75" rx="4.7" ry="6"/><ellipse cx="36" cy="93" rx="4.7" ry="6"/>
      <ellipse cx="60" cy="68" rx="4.7" ry="6"/><ellipse cx="84" cy="56" rx="4.7" ry="6"/><ellipse cx="71" cy="75" rx="4.7" ry="6"/>
      <ellipse cx="60" cy="93" rx="4.7" ry="6"/><ellipse cx="84" cy="82" rx="4.7" ry="6"/>
    </g>`
  const dice = `<g transform="translate(5 -2) rotate(-16 52 65)">${die}</g>
    <g transform="translate(98 80) rotate(18 52 65) scale(.85)">${die}</g>
    <path d="M27 122L18 145M39 129L35 141M150 49L166 33M157 61L184 54M56 172L86 163M77 179L110 173"/>`
  const hand = `
    <g transform="rotate(-18 69 85)">
      <path d="M22 153V39Q22 29 31 29H103M39 141L49 141"/>
      <path d="M41 45L34 64M41 45L48 64M37 57H45"/>
      <path d="M41 71L33 83L41 94L49 83Z" fill="currentColor"/>
    </g>
    <g transform="rotate(12 119 103)">
      <rect x="62" y="20" width="110" height="154" rx="13"/>
      <path d="M80 37L74 55M80 37L87 55M76 49H84M154 157L148 139M154 157L161 139M150 145H158"/>
      <path d="M117 61C106 77 84 86 88 104Q93 120 112 111L104 127L130 126L121 111Q141 122 147 106C152 88 128 77 117 61Z" fill="currentColor"/>
    </g>
    <path d="M28 179L44 164M39 186L48 173M169 28L180 17M181 39L196 32"/>`
  const ball = `
    <path d="M30 90C58 2 202 33 170 136C143 220-3 193 30 90Z"/>
    <path d="M48 90Q65 57 94 59M44 103L43 111M75 166Q137 185 158 119M149 120L144 130M134 143L124 150"/>
    <g transform="rotate(19 86 100)">
      <circle cx="83" cy="98" r="38"/>
      <path d="M72 85C72 69 96 69 96 85C96 99 69 95 69 110C69 127 99 127 98 110C98 96 72 99 72 85Z"/>
    </g>
    <path d="M18 104L13 121M26 158L42 174M29 48L9 34M47 33L40 9M160 46L175 32M174 60L194 53"/>`
  return (
    '<aside class="tableArt" aria-hidden="true">' +
    [glass, dice, hand, ball]
      .map((shape) =>
        svg(
          `<g fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${shape}</g>`,
        ),
      )
      .join('') +
    '</aside>'
  )
}
