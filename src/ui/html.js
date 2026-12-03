// Text shown in the HUD may carry a little markup (<b>, <kbd>, a coloured route dot). Building,
// stop and shop names inside it come from the map data, which strangers typed into OpenStreetMap,
// so nothing else is ever let through to the page.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const TAGS = new Set(['B', 'I', 'EM', 'STRONG', 'SMALL', 'KBD', 'SPAN', 'BR']);
// the only inline style the game's own text uses: a route colour on a name or its dot
const COLOUR_ONLY = /^\s*(?:color|background)\s*:\s*#[0-9a-f]{3,8}\s*;?\s*$/i;
let tpl = null;

function clean(node) {
  for (const el of [...node.children]) {
    if (!TAGS.has(el.tagName)) {
      el.replaceWith(document.createTextNode(el.textContent));
      continue;
    }
    for (const a of [...el.attributes]) {
      if (a.name === 'class' || (a.name === 'style' && COLOUR_ONLY.test(a.value))) continue;
      el.removeAttribute(a.name);
    }
    clean(el);
  }
}

/** `html` with everything but a few inline formatting tags reduced to plain text. */
export function safeHtml(html) {
  const s = String(html ?? '');
  if (!/[<&]/.test(s)) return s;
  tpl ??= document.createElement('template'); // inert: nothing in it loads or runs
  tpl.innerHTML = s;
  clean(tpl.content);
  return tpl.innerHTML;
}
