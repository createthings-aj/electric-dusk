// Inline SVG icons for menus and the HUD. Stroke icons use currentColor.
const svg = (body: string, solid = false) =>
  '<svg viewBox="0 0 24 24"' + (solid ? ' class="solid"' : '') + ' aria-hidden="true">' + body + '</svg>'

export const elementIcons = [
  // Air: gusts
  svg('<path d="M3 8.5h11.5a3 3 0 1 0-3-3"/><path d="M3 12.5h16a3 3 0 1 1-3 3"/><path d="M3 16.5h7"/>'),
  // Water: drop
  svg('<path d="M12 3c4.2 5 6.3 8.2 6.3 11.2a6.3 6.3 0 0 1-12.6 0C5.7 11.2 7.8 8 12 3z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>'),
  // Earth: peaks
  svg('<path d="M2.5 20 9 8.5l4 6.5 2.5-4L21.5 20z"/><path d="M7.4 11.3 9 13l1.3-1.6"/>'),
  // Fire: flame
  svg('<path d="M12 2.5c.8 3.6 5.8 5.6 5.8 11.3a5.8 5.8 0 0 1-11.6 0c0-2.9 1.6-4.6 2.9-5.8.1 1.9.9 3 2 3.3-.3-3.4.3-6.1.9-8.8z"/>'),
]

export const icons = {
  attack: svg('<path d="M12 2.5 14 9l6.5-1.5L16 12l4.5 4.5L14 15l-2 6.5L10 15l-6.5 1.5L8 12 3.5 7.5 10 9z"/>'),
  super: svg('<path d="M12 2.5l2.9 6.4 7 .7-5.3 4.6 1.6 6.9L12 17.5l-6.2 3.6 1.6-6.9-5.3-4.6 7-.7z"/>'),
  power: svg('<path d="M4.5 5.5 11 12l-6.5 6.5"/><path d="M12.5 5.5 19 12l-6.5 6.5"/>'),
  shield: svg('<path d="M12 2.5 19.5 5.5v6c0 4.8-3.3 8.5-7.5 10-4.2-1.5-7.5-5.2-7.5-10v-6z"/>'),
  surge: svg('<path d="M13.5 2 4 13.5h6.5L9.5 22 20 10h-6.6z"/>', true),
  ko: svg('<path d="M12 2.5 14 9l6.5-1.5L16 12l4.5 4.5L14 15l-2 6.5L10 15l-6.5 1.5L8 12 3.5 7.5 10 9z"/>', true),
  practice: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/>'),
  mouseLeft: svg('<rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 2.5v7.5H6V8.5a6 6 0 0 1 6-6z" fill="currentColor"/>'),
  mouseRight: svg('<rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 2.5v7.5h6V8.5a6 6 0 0 0-6-6z" fill="currentColor"/>'),
  mouse: svg('<rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 2.5v6"/>'),
}

/** Renders a key token as a keycap. LMB, RMB and Mouse become mouse glyphs; '+' becomes a joiner. */
export function keycap(token: string) {
  if (token === '+') return '<span class="plus">+</span>'
  if (token === 'LMB') return '<span class="key" title="Left click">' + icons.mouseLeft + '</span>'
  if (token === 'RMB') return '<span class="key" title="Right click">' + icons.mouseRight + '</span>'
  if (token === 'Mouse') return '<span class="key" title="Mouse">' + icons.mouse + '</span>'
  return '<kbd>' + token + '</kbd>'
}
