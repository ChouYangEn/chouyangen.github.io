// Hand-drawn SVG objects for the desk. Static markup of our own, no data inside; labels are added in HTML by the caller.
const A = '#d9f23a', CREAM = '#f4ebd9', CREAM2 = '#e4d7bf', INK = '#2a1a24', DARK = '#1c1118', SHADOW = 'rgba(0,0,0,.35)';

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" focusable="false">${body}</svg>`;

export const keyboard = () => {
  let keys = '';
  const rows = [[14, 13], [20, 12], [26, 11], [32, 10]];
  rows.forEach(([x0, n], r) => {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * 22, y = 16 + r * 20;
      const hot = r === 2 && i === 9;
      keys += `<rect x="${x}" y="${y}" width="18" height="16" rx="3" fill="${hot ? A : CREAM}" stroke="${SHADOW}" stroke-width=".6"/>`;
    }
  });
  return svg(300, 118, `
    <rect x="2" y="6" width="296" height="108" rx="10" fill="${DARK}"/>
    <rect x="2" y="2" width="296" height="108" rx="10" fill="#3d2a38" stroke="#5b4556" stroke-width="1"/>
    ${keys}
    <rect x="80" y="94" width="140" height="12" rx="3" fill="${CREAM}" stroke="${SHADOW}" stroke-width=".6"/>
    <rect x="14" y="94" width="60" height="12" rx="3" fill="${CREAM2}"/>
    <rect x="226" y="94" width="60" height="12" rx="3" fill="${CREAM2}"/>
    <text x="152" y="63" font-family="IBM Plex Mono, monospace" font-size="7" fill="${INK}" text-anchor="middle">ㄅ</text>`);
};

export const robot = () => svg(170, 190, `
  <line x1="85" y1="8" x2="85" y2="30" stroke="#8a7a86" stroke-width="3"/>
  <circle cx="85" cy="8" r="6" fill="${A}"/>
  <rect x="30" y="30" width="110" height="78" rx="14" fill="#efe4cf" stroke="#b7a893" stroke-width="2"/>
  <rect x="42" y="44" width="86" height="40" rx="8" fill="${DARK}"/>
  <circle cx="68" cy="64" r="7" fill="${A}"/><circle cx="102" cy="64" r="7" fill="${A}"/>
  <rect x="62" y="74" width="46" height="3" rx="1.5" fill="#5f6d20"/>
  <rect x="18" y="112" width="134" height="68" rx="8" fill="#3d2a38" stroke="#5b4556" stroke-width="1.5"/>
  <g fill="${CREAM}">
    <circle cx="40" cy="132" r="6"/><circle cx="64" cy="132" r="6"/><circle cx="88" cy="132" r="6"/><circle cx="112" cy="132" r="6"/><circle cx="136" cy="132" r="6"/>
    <circle cx="40" cy="160" r="6"/><circle cx="64" cy="160" r="6"/><circle cx="88" cy="160" r="6"/><circle cx="112" cy="160" r="6"/><circle cx="136" cy="160" r="6"/>
  </g>
  <path d="M40 132 C40 150 64 142 64 160" fill="none" stroke="${A}" stroke-width="4" stroke-linecap="round"/>
  <path d="M112 132 C112 155 136 145 136 160" fill="none" stroke="#c9574d" stroke-width="4" stroke-linecap="round"/>
  <path d="M88 132 C88 150 88 150 88 160" fill="none" stroke="#8fa7c9" stroke-width="4" stroke-linecap="round"/>
  <rect x="150" y="128" width="8" height="38" rx="2" fill="${DARK}"/>
  <rect x="152" y="134" width="4" height="8" fill="${A}"/>`);

export const pick = () => svg(80, 92, `
  <path d="M40 88 C14 66 2 44 4 22 C6 6 22 2 40 4 C58 2 74 6 76 22 C78 44 66 66 40 88 Z" fill="${A}" stroke="#9fb21c" stroke-width="2"/>
  <path d="M40 76 C22 58 14 42 14 26" fill="none" stroke="#9fb21c" stroke-width="1.5" opacity=".7"/>
  <circle cx="40" cy="30" r="3" fill="#9fb21c"/><circle cx="30" cy="42" r="3" fill="#9fb21c"/><circle cx="50" cy="42" r="3" fill="#9fb21c"/>`);

export const die = () => svg(90, 90, `
  <rect x="6" y="6" width="78" height="78" rx="14" fill="${CREAM}" stroke="#c6b79f" stroke-width="2"/>
  <g fill="#c9574d"><circle cx="26" cy="26" r="6"/><circle cx="64" cy="26" r="6"/><circle cx="45" cy="45" r="6"/><circle cx="26" cy="64" r="6"/><circle cx="64" cy="64" r="6"/></g>`);

export const book = () => svg(110, 140, `
  <rect x="8" y="6" width="94" height="128" rx="4" fill="#5a2a4e"/>
  <rect x="14" y="2" width="94" height="128" rx="4" fill="#7a3a68" stroke="#92507f" stroke-width="1"/>
  <rect x="14" y="2" width="14" height="128" fill="#4a2040"/>
  <rect x="40" y="26" width="56" height="30" fill="${CREAM}"/>
  <rect x="40" y="110" width="56" height="4" fill="${A}"/>`);

export const box = () => svg(120, 110, `
  <path d="M10 36 L60 14 L110 36 L110 92 L60 108 L10 92 Z" fill="#c9a476" stroke="#8a6a44" stroke-width="2"/>
  <path d="M10 36 L60 58 L110 36 M60 58 L60 108" fill="none" stroke="#8a6a44" stroke-width="2"/>
  <path d="M60 58 L60 108" stroke="${A}" stroke-width="4"/>`);

/** Card-catalog drawer. The index cards (.dr-cards) rise and the front (.dr-front) slides when it opens. */
export const drawer = () => svg(230, 110, `
  <rect x="0" y="14" width="230" height="96" rx="4" fill="#2b1526"/>
  <g class="dr-cards">
    <rect x="28" y="2" width="60" height="40" rx="2" fill="${CREAM2}" stroke="#b7a893" stroke-width="1" transform="rotate(-4 58 22)"/>
    <rect x="84" y="0" width="60" height="40" rx="2" fill="${CREAM}" stroke="#b7a893" stroke-width="1"/>
    <rect x="142" y="3" width="60" height="40" rx="2" fill="${CREAM2}" stroke="#b7a893" stroke-width="1" transform="rotate(3 172 23)"/>
    <line x1="92" y1="12" x2="136" y2="12" stroke="#c9574d" stroke-width="1"/>
    <line x1="92" y1="22" x2="128" y2="22" stroke="#8fa7c9" stroke-width="1"/>
  </g>
  <g class="dr-front">
    <rect x="6" y="20" width="218" height="84" rx="3" fill="#5a2a4e" stroke="#7a4a6e" stroke-width="1.5"/>
    <rect x="78" y="32" width="74" height="30" rx="2" fill="${CREAM}" stroke="#b7a893" stroke-width="1"/>
    <rect x="96" y="74" width="38" height="12" rx="6" fill="#d8c79c" stroke="#8a7445" stroke-width="1.5"/>
    <circle cx="96" cy="80" r="3" fill="#8a7445"/><circle cx="134" cy="80" r="3" fill="#8a7445"/>
  </g>`);

/** A schoolbag (backpack). The featured work is inside; shaking it makes things tumble out. */
export const bag = () => svg(160, 190, `
  <path d="M46 40 C40 14 60 6 80 6 C100 6 120 14 114 40" fill="none" stroke="#2f242c" stroke-width="7" stroke-linecap="round"/>
  <path d="M46 40 C40 14 60 6 80 6 C100 6 120 14 114 40" fill="none" stroke="#5a2a4e" stroke-width="3" stroke-linecap="round"/>
  <rect x="14" y="34" width="132" height="150" rx="26" fill="#7a3a68" stroke="#4a2040" stroke-width="2"/>
  <path d="M14 70 h132" stroke="#4a2040" stroke-width="2"/>
  <path d="M28 60 q52 26 104 0" fill="none" stroke="${A}" stroke-width="3" stroke-dasharray="4 4"/>
  <path d="M20 34 h120 a14 14 0 0 1 14 14 v34 q-74 24 -148 0 v-34 a14 14 0 0 1 14 -14 Z" fill="#92507f" stroke="#4a2040" stroke-width="2"/>
  <rect x="34" y="112" width="92" height="60" rx="16" fill="#5a2a4e" stroke="#4a2040" stroke-width="2"/>
  <path d="M34 128 h92" stroke="${A}" stroke-width="3"/>
  <rect x="72" y="76" width="16" height="22" rx="4" fill="#2f242c"/>
  <rect x="66" y="84" width="28" height="6" rx="3" fill="${A}"/>
  <rect x="48" y="138" width="40" height="22" rx="3" fill="${CREAM}" stroke="#b7a893" stroke-width="1" transform="rotate(-4 68 149)"/>
  <text x="68" y="154" font-family="Fraunces, Georgia, serif" font-size="14" text-anchor="middle" fill="#c9574d" transform="rotate(-4 68 149)">★</text>`);

/** The notebook is two layers: the ruled pages underneath, and the cover on top that swings open. */
export const notebookPages = () => svg(150, 190, `
  <rect x="10" y="6" width="134" height="180" rx="8" fill="${DARK}"/>
  <rect x="8" y="4" width="132" height="178" rx="6" fill="${CREAM}" stroke="#d4c6ad" stroke-width="1"/>
  <rect x="8" y="4" width="10" height="178" rx="4" fill="#2f242c"/>
  ${Array.from({ length: 9 }, (_, i) => `<line x1="30" y1="${34 + i * 16}" x2="122" y2="${34 + i * 16}" stroke="#8fa7c9" stroke-width="1"/>`).join('')}
  <line x1="30" y1="22" x2="122" y2="22" stroke="#c9574d" stroke-width="1.2"/>
  <rect x="30" y="150" width="46" height="8" rx="2" fill="${A}"/>`);
export const notebook = () => svg(150, 190, `
  <rect x="6" y="2" width="134" height="180" rx="8" fill="#4a3a46" stroke="#6a5a66" stroke-width="1.5"/>
  <rect x="6" y="2" width="12" height="180" rx="4" fill="#2f242c"/>
  <rect x="110" y="2" width="14" height="180" fill="${A}" opacity=".9"/>
  <rect x="30" y="40" width="66" height="46" rx="2" fill="${CREAM}"/>
  <line x1="38" y1="56" x2="88" y2="56" stroke="#c9574d" stroke-width="1"/>
  <line x1="38" y1="66" x2="80" y2="66" stroke="#8fa7c9" stroke-width="1"/>
  <line x1="38" y1="76" x2="84" y2="76" stroke="#8fa7c9" stroke-width="1"/>`);

export const folder = () => svg(220, 160, `
  <path d="M8 24 h70 l14 -14 h120 a8 8 0 0 1 8 8 v130 a8 8 0 0 1 -8 8 h-204 a8 8 0 0 1 -8 -8 Z" fill="#c9a476"/>
  <rect x="20" y="30" width="186" height="118" fill="${CREAM}" opacity=".95"/>
  <line x1="40" y1="60" x2="160" y2="60" stroke="#8fa7c9" stroke-width="1.5"/>
  <line x1="40" y1="80" x2="140" y2="80" stroke="#8fa7c9" stroke-width="1.5"/>
  <line x1="40" y1="100" x2="150" y2="100" stroke="#8fa7c9" stroke-width="1.5"/>
  <path d="M8 54 h212 v98 a8 8 0 0 1 -8 8 h-196 a8 8 0 0 1 -8 -8 Z" fill="#dbb985" stroke="#a88855" stroke-width="1.5"/>
  <rect x="150" y="124" width="52" height="16" rx="2" fill="${A}"/>`);

export const sheet = () => svg(130, 160, `
  <rect x="6" y="8" width="118" height="148" fill="${CREAM}" stroke="#d4c6ad" stroke-width="1"/>
  <line x1="22" y1="40" x2="108" y2="40" stroke="#c9574d" stroke-width="1"/>
  <line x1="22" y1="60" x2="100" y2="60" stroke="#8fa7c9" stroke-width="1"/>
  <line x1="22" y1="80" x2="106" y2="80" stroke="#8fa7c9" stroke-width="1"/>
  <line x1="22" y1="100" x2="90" y2="100" stroke="#8fa7c9" stroke-width="1"/>
  <circle cx="65" cy="12" r="8" fill="#c9574d"/><circle cx="62" cy="9" r="3" fill="#ffb8a8"/>`);

export const mug = () => svg(96, 96, `
  <ellipse cx="46" cy="52" rx="38" ry="38" fill="${DARK}" opacity=".35"/>
  <circle cx="44" cy="46" r="36" fill="${CREAM}" stroke="#c6b79f" stroke-width="2"/>
  <circle cx="44" cy="46" r="28" fill="#3a2418"/>
  <ellipse cx="40" cy="42" rx="10" ry="5" fill="#5a3a28" opacity=".8"/>
  <path d="M78 36 a12 12 0 0 1 0 24" fill="none" stroke="${CREAM}" stroke-width="8"/>`);

export const pencil = () => svg(200, 26, `
  <rect x="24" y="6" width="150" height="14" fill="${A}"/>
  <rect x="24" y="6" width="150" height="4" fill="#eaff8a" opacity=".6"/>
  <rect x="160" y="4" width="20" height="18" rx="2" fill="#c9574d"/>
  <rect x="150" y="5" width="12" height="16" fill="#9a9a9a"/>
  <path d="M24 6 L4 13 L24 20 Z" fill="#e4c38a"/><path d="M10 11 L4 13 L10 15 Z" fill="${INK}"/>`);

export const idcard = () => svg(190, 120, `
  <rect x="2" y="10" width="186" height="108" rx="8" fill="${DARK}" opacity=".5"/>
  <rect x="0" y="4" width="186" height="108" rx="8" fill="${CREAM}" stroke="#d4c6ad" stroke-width="1"/>
  <rect x="0" y="4" width="186" height="16" rx="8" fill="#3a1730"/>
  <rect x="0" y="14" width="186" height="6" fill="#3a1730"/>
  <rect x="78" y="0" width="30" height="10" rx="3" fill="#8a7a86"/>
  <line x1="92" y1="0" x2="92" y2="-30" stroke="#8a7a86" stroke-width="3"/>
  <line x1="90" y1="54" x2="170" y2="54" stroke="#c9574d" stroke-width="1.5"/>
  <line x1="90" y1="66" x2="150" y2="66" stroke="#8fa7c9" stroke-width="1"/>
  <line x1="90" y1="76" x2="160" y2="76" stroke="#8fa7c9" stroke-width="1"/>
  <rect x="90" y="88" width="40" height="10" rx="2" fill="${A}"/>`);

/** Desk lamp in two parts around the pivot (110,120): the stand with its switch, and the head that swings with its light. */
export const lampBase = () => svg(220, 260, `
  <ellipse cx="110" cy="248" rx="30" ry="9" fill="#1c1118"/>
  <rect x="106" y="120" width="8" height="126" fill="#2f242c"/>
  <circle cx="110" cy="120" r="7" fill="#3d2a38" stroke="#5b4556" stroke-width="1.5"/>
  <rect x="98" y="204" width="24" height="14" rx="4" fill="#3d2a38" stroke="#5b4556" stroke-width="1"/>
  <circle class="lamp-led" cx="110" cy="211" r="3.5" fill="${A}"/>`);
export const lampGlow = () => svg(220, 260, `
  <defs><linearGradient id="lampglow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe6b0" stop-opacity=".34"/><stop offset=".65" stop-color="#ffe6b0" stop-opacity=".06"/><stop offset="1" stop-color="#ffe6b0" stop-opacity="0"/></linearGradient></defs>
  <path d="M42 72 L78 72 L460 900 L-340 900 Z" fill="url(#lampglow)"/>`);
export const lampHead = () => svg(220, 260, `
  <path class="hit" d="M110 120 C80 100 60 70 60 40" fill="none" stroke="#2f242c" stroke-width="8" stroke-linecap="round"/>
  <path class="hit" d="M20 40 L100 40 L80 72 L40 72 Z" fill="#3d2a38" stroke="#5b4556" stroke-width="1.5"/>
  <path class="lamp-bulb" d="M42 70 L78 70 L74 74 L46 74 Z" fill="#ffe6b0"/>`);

/** Which drawing a project gets: by slug first, then by category. */
export function shapeFor(project) {
  const bySlug = { shunda: 'keyboard', synox: 'robot', guitar: 'pick' };
  const byCategory = { product: 'box', tool: 'box', library: 'book', play: 'die' };
  return bySlug[project.slug] ?? byCategory[project.category] ?? 'box';
}
export const shapes = { keyboard, robot, pick, die, book, box, drawer, notebook, notebookPages, bag, folder, sheet, mug, pencil, idcard, lampBase, lampHead, lampGlow };
