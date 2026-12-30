// The sector labels remain fixed to their centers, independent of disc rotation.
function wheelLabels(items, kinds = [], penalty = null) {
  const titles = {
    '+$200': '+$200',
    '−$100': '−$100',
    'Swap scores with the next player': 'SWAP',
    'Extra pass': '+1 PASS',
    'Jackpot +$400': '$400',
    forfeit: penalty?.label ?? 'PENALTY',
    dare: 'DARE',
    wild: 'WILD',
  }
  return items.map((item, i) => titles[kinds[i] || item] || 'DARE')
}

function wheelGlyph(name) {
  if (name === '$400')
    return '<path d="M-8 -5L-4 0L0 -6L4 0L8 -5L6 4H-6Z" fill="#fff4aa"/><path d="M-5.5 6H5.5"/>'
  if (name.includes('$'))
    return '<rect x="-8" y="-5" width="16" height="10" rx="2" fill="#fff9ec"/><circle r="2.8" fill="currentColor"/><path d="M-5.4 0h.2M5.4 0h-.2"/>'
  if (name === 'SWAP')
    return '<path d="M-7 -2.8H7L3 -6.5M7 2.8H-7L-3 6.5" stroke-width="2.6"/>'
  if (name === 'PRAISE')
    return '<path d="M0 6C-2 4-8 0-8-4C-8-8-3-9 0-5C3-9 8-8 8-4C8 0 2 4 0 6Z" fill="#ff958a"/>'
  if (name === 'MIRROR')
    return '<ellipse cy="-2.5" rx="5.4" ry="5.8" fill="#fff9ec"/><path d="M-2 -2l2 -2M0 3.5V7" stroke-width="2.1"/>'
  if (name === 'DOUBLE')
    return '<path d="M-9-5L-2-4L-4 5L-9 4ZM9-5L2-4L4 5L9 4Z" fill="#fff9ec"/><path d="M-8 0L-3 1M8 0L3 1M0-7V-5"/>'
  if (name === 'SIP TAX' || name === 'PENALTY')
    return '<path d="M-5 -3H5L4 6H-4Z" fill="#fff9ec"/><path d="M-6 -3H6M0 -3L2 -7H5M-3 1H3"/>'
  if (name.includes('PASS'))
    return '<path d="M-7 -5L0 0L-7 5ZM0 -5L7 0L0 5Z" fill="currentColor"/>'
  if (name === 'DARE')
    return '<path d="M1 -7L-6 1L-1 1L-3 7L6 -2H1L3 -7Z" fill="#fff9ec"/>'
  return '<path d="M0 -7L2 -2L7 0L2 2L0 7L-2 2L-7 0L-2 -2Z" fill="#fff9ec"/><path d="M6 -6V-3M4.5 -4.5H7.5"/>'
}

function disc(items, landed = -1, kinds, resting = 0, penalty = null) {
  const n = items.length
  if (!n) return ''
  const labels = wheelLabels(items, kinds, penalty)
  const step = 360 / n
  const size = n <= 3 ? 1.26 : n <= 6 ? 1.1 : n <= 8 ? 1 : 0.7
  const polar = (degrees, radius) => [
    100 + radius * Math.sin((degrees * Math.PI) / 180),
    100 - radius * Math.cos((degrees * Math.PI) / 180),
  ]
  const start = landed >= 0 ? landed : resting
  const palette = [
    '#64e4bf',
    '#ff7365',
    '#73b5ff',
    '#bea3ff',
    '#ffe2ac',
    '#ff965b',
    '#ff8eba',
    '#ffbd50',
  ]
  const tones = {
    '+$200': 0,
    '−$100': 1,
    SWAP: 2,
    '+1 PASS': 3,
    forfeit: 4,
    DARE: 5,
    WILD: 6,
    $400: 7,
  }
  const wedges = labels
    .map((name, j) => {
      const angle = (j - start) * step
      const color = palette[tones[kinds[j] === 'forfeit' ? 'forfeit' : name]]
      const shape =
        n === 1
          ? circle(100, 100, 90, color)
          : `<path fill="${color}" stroke="${ink}" stroke-width="1.8" d="M100 100L${polar(angle - step / 2, 90)}A90 90 0 0 1 ${polar(angle + step / 2, 90)}Z"/>`
      const width = name.length === 3 ? 24 : name.length === 4 ? 31 : 35
      return `<g class="wedge${j === landed ? ' landed' : ''}" data-slice="${j}">${shape}
      ${rot(angle, '<path d="M77 18L81 28L84 16.5Z" fill="#fff9ec" opacity=".51" pointer-events="none"/>')}
      <g transform="translate(${polar(angle, n <= 3 ? 54 : n <= 6 ? 57 : 60)}) scale(${size})">
        <g class="wheelLabel" style="transform-origin:0 0;transform-box:view-box" fill="${ink}">
          <g transform="translate(0 -8)" color="${ink}" stroke="${ink}" fill="none" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${wheelGlyph(name)}</g>
          <text x="0" y="12" text-anchor="middle" font-family="Big, sans-serif" font-size="15" textLength="${width}" lengthAdjust="spacingAndGlyphs">${name}</text>
        </g>
      </g>
    </g>`
    })
    .join('')
  // Print the shading once over the whole drum, clear of the rotating labels.
  const shading =
    `<defs><pattern id="wheelDots" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="1.5" cy="1.5" r=".67" fill="${ink}"/></pattern></defs>` +
    `<g fill="none" pointer-events="none"><circle cx="100" cy="100" r="27" stroke="url(#wheelDots)" stroke-width="18" opacity=".26"/><circle cx="100" cy="100" r="87.3" stroke="${ink}" stroke-width="4.5" opacity=".16"/></g>`
  const peg =
    circle(100, 6, 3.8, ink) +
    circle(100, 6, 2.75, '#ffad35') +
    `<path d="M97.35 6.6A2.75 2.75 0 0 1 102.6 5.2Q101 7.5 97.35 6.6" fill="${cream}"/>`
  const pegs = many(n, (j) => rot((j + 0.5) * step, peg))
  const plate =
    circle(100, 100, 100, ink) +
    circle(100, 100, 98.5, cream) +
    circle(100, 100, 92.5, ink) +
    wedges +
    shading +
    pegs
  const hub =
    `<circle cx="100" cy="102.5" r="19" fill="${ink}" opacity=".28"/>` +
    circle(100, 100, 19, ink) +
    circle(100, 100, 16, '#ffba50') +
    '<path d="M85 105A16 16 0 0 0 116 100Q106 116 85 105" fill="#de782e"/>' +
    circle(100, 100, 11.5, ink) +
    circle(100, 100, 9, cream) +
    circle(100, 100, 5.5, ink)
  const pointer =
    `<path d="M85 8Q83 2 90 2H110Q117 2 115 8L102 25Q100 28 98 25Z" fill="#ff7365" stroke="${ink}" stroke-width="2.6"/>` +
    '<path d="M109 3.3L113.7 5.2L113.6 7.5L101 24.4Q100 26 99 24.4L97.2 22Z" fill="#ce3447"/>' +
    `<path d="M88.2 6.7Q88 5.6 90.5 5.6H97" stroke="${cream}" stroke-width="1.6" fill="none" stroke-linecap="round"/>` +
    circle(100, 10, 4.1, ink) +
    circle(100, 10, 2.2, cream)
  return `<div class="dial spinWheel"><div id="disc">${svg(plate)}</div><div class="wheelHub">${svg(hub)}</div><div class="wheelPointer">${svg(pointer)}</div></div>`
}
