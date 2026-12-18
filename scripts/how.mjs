// "How it works" panel, shared by the product pages (build.mjs) and the intake checkout
// (exported to livevital-intake/assets/how.js by scripts/export_intake.mjs). No dependencies.

export const ICONS = {
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  flow: '<path d="M3 8c3-3 6 3 9 0s6 3 9 0"/><path d="M3 16c3-3 6 3 9 0s6 3 9 0"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  cell: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><circle cx="7.5" cy="8.5" r=".8"/><circle cx="16" cy="16" r=".8"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19 13 11"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  chart: '<path d="M4 20h16"/><path d="M6 16l4-5 3 3 5-7"/>',
  dna: '<path d="M8 3c0 6 8 6 8 12s-8 6-8 6"/><path d="M16 3c0 6-8 6-8 12"/><path d="M9 7h6M9 17h6"/>',
  spray: '<rect x="8" y="10" width="8" height="11" rx="2"/><path d="M10 10V7h4v3M12 7V4M16 4h2M16 6.5l2 1M16 2.5l2-1"/>',
  pill: '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="m9.5 8.5 5 7"/>',
  scale: '<path d="M5 20h14"/><path d="M12 4v16"/><path d="M6 8h12"/><path d="m6 8-3 6h6l-3-6zM18 8l-3 6h6l-3-6z"/>',
  gut: '<path d="M8 3v4a3 3 0 0 0 3 3h2a3 3 0 0 1 0 6h-3a3 3 0 0 0 0 6h6"/>',
  skin: '<path d="M4 9c3-2 5 2 8 0s5-2 8 0"/><path d="M4 15c3-2 5 2 8 0s5-2 8 0"/><circle cx="8" cy="12" r=".8"/><circle cx="16" cy="12" r=".8"/>',
  hair: '<path d="M7 21c0-6 2-10 2-17M12 21c0-6 0-11 0-17M17 21c0-6-2-10-2-17"/>',
};

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// p: { name, image, imageAlt, lines:[3 strings] }  how: { h, intro, cards:[[title, icon] x3] }  src: image URL
export function renderHow(p, how, src, opts) {
  opts = opts || {};
  const icon = (k) => '<svg class="how-ico" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[k] || ICONS.bolt) + "</svg>";
  const cards = how.cards.map((c, i) =>
    '<div class="how-card how-c' + (i + 1) + '">' + icon(c[1]) + "<h3>" + esc(c[0]) + "</h3><p>" + esc(c[2] || p.lines[i] || "") + "</p></div>").join("");
  return '<div class="how' + (opts.compact ? " how-compact" : "") + '">' +
    '<div class="how-head"><div><p class="how-eyebrow">How ' + esc(p.name) + ' works</p><h2 class="how-h">' + esc(how.h) + "</h2></div>" +
    '<p class="how-intro">' + esc(how.intro) + "</p></div>" +
    '<div class="how-grid">' + cards +
    '<div class="how-img"><img src="' + esc(src) + '" alt="' + esc(p.imageAlt || p.name) + '" loading="lazy" width="1024" height="1024"></div></div></div>';
}

export const HOW_CSS = `
.how { --how-card: #E4EBF8; --how-ink: #214574; --how-muted: #4A514A; }
.how-head { display: grid; grid-template-columns: 1.2fr 1fr; gap: 32px; align-items: start; margin-bottom: 28px; }
.how-eyebrow { font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: #4A514A; margin: 0 0 10px; }
.how-h { font-size: clamp(26px, 3.6vw, 38px); line-height: 1.12; font-weight: 400; margin: 0; color: var(--how-ink); max-width: 14em; }
.how-intro { font-size: 15px; line-height: 1.6; color: var(--how-muted); margin: 26px 0 0; max-width: 34em; }
.how-grid { display: grid; grid-template-columns: 1fr 1.05fr 1fr; grid-template-rows: auto auto auto; gap: 18px 28px; align-items: center; }
.how-img { grid-column: 2; grid-row: 1 / span 2; display: flex; justify-content: center; }
.how-img img { width: 100%; max-width: 340px; height: auto; display: block; border-radius: 22px; }
.how-card { background: var(--how-card); border-radius: 16px; padding: 22px 22px 24px; position: relative; }
.how-card h3 { font-size: 16px; font-weight: 600; line-height: 1.3; margin: 12px 0 8px; color: var(--how-ink); text-transform: none; letter-spacing: normal; }
.how-card p { font-size: 14px; line-height: 1.55; margin: 0; color: var(--how-muted); }
.how-ico { width: 22px; height: 22px; fill: none; stroke: var(--how-ink); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; display: block; }
.how-c1 { grid-column: 1; grid-row: 1; align-self: end; }
.how-c2 { grid-column: 3; grid-row: 2; align-self: start; }
.how-c3 { grid-column: 2; grid-row: 3; }
.how-c1::after, .how-c2::before { content: ""; position: absolute; top: 50%; width: 36px; border-top: 1.5px dashed #7597C5; }
.how-c1::after { right: -40px; }
.how-c2::before { left: -40px; }
.how-compact .how-head { grid-template-columns: 1fr; gap: 0; margin-bottom: 20px; }
.how-compact .how-intro { margin-top: 12px; }
.how-compact .how-h { font-size: 24px; }
.how-compact .how-grid { grid-template-columns: .85fr 1fr; gap: 12px 20px; }
.how-compact .how-img { grid-column: 1; grid-row: 1 / span 3; }
.how-compact .how-c1, .how-compact .how-c2, .how-compact .how-c3 { grid-column: 2; grid-row: auto; align-self: stretch; }
.how-compact .how-card { padding: 16px 18px; }
.how-compact .how-card h3 { font-size: 15px; margin: 8px 0 4px; }
.how-compact .how-card p { font-size: 13.5px; }
.how-compact .how-c1::after, .how-compact .how-c2::before { display: none; }
@media (max-width: 560px) {
  .how-compact .how-grid { grid-template-columns: 1fr; }
  .how-compact .how-img { grid-row: auto; order: -1; }
  .how-compact .how-img img { max-width: 200px; }
}
@media (max-width: 820px) {
  .how-head { grid-template-columns: 1fr; gap: 0; }
  .how-intro { margin-top: 12px; }
  .how-grid { grid-template-columns: 1fr; }
  .how-img { grid-column: 1; grid-row: auto; order: -1; }
  .how-img img { max-width: 240px; }
  .how-c1, .how-c2, .how-c3 { grid-column: 1; grid-row: auto; }
  .how-c1::after, .how-c2::before { display: none; }
}

/* Desktop: open callouts with a line and dot pointing at the product (Keeps-style), no card boxes */
@media (min-width: 821px) {
  .how:not(.how-compact) .how-grid { grid-template-columns: 1fr 1.1fr 1fr; grid-template-rows: 1fr 1fr; gap: 110px 0; align-items: center; }
  .how:not(.how-compact) .how-img { grid-column: 2; grid-row: 1 / span 2; }
  .how:not(.how-compact) .how-card { background: none; border: 0; border-radius: 0; padding: 0 0 22px; max-width: 300px; }
  .how:not(.how-compact) .how-ico { display: none; }
  .how:not(.how-compact) .how-card h3 { font-size: 19px; font-weight: 500; margin: 0 0 8px; }
  .how:not(.how-compact) .how-card p { font-size: 15px; }
  .how:not(.how-compact) .how-c1 { grid-column: 1; grid-row: 1; align-self: end; justify-self: start; }
  .how:not(.how-compact) .how-c3 { grid-column: 1; grid-row: 2; align-self: start; justify-self: start; }
  .how:not(.how-compact) .how-c2 { grid-column: 3; grid-row: 1 / span 2; align-self: center; justify-self: end; text-align: right; }
  .how:not(.how-compact) .how-card::after { content: ""; position: absolute; bottom: 0; height: 1px; background: currentColor; opacity: .55; border: 0; top: auto; }
  .how:not(.how-compact) .how-card::before { content: ""; position: absolute; bottom: -3px; width: 7px; height: 7px; border-radius: 50%; background: currentColor; border: 0; top: auto; }
  /* varied line lengths: dots land on or near the product image; left side staggered */
  .how:not(.how-compact) .how-card { z-index: 2; }
  .how:not(.how-compact) .how-img { position: relative; z-index: 1; }
  .how:not(.how-compact) .how-c1::after { left: 0; right: -168px; width: auto; }
  .how:not(.how-compact) .how-c1::before { right: -171px; left: auto; }
  .how:not(.how-compact) .how-c3 { margin-left: 44px; }
  .how:not(.how-compact) .how-c3::after { left: 0; right: -104px; width: auto; }
  .how:not(.how-compact) .how-c3::before { right: -107px; left: auto; }
  .how:not(.how-compact) .how-c2::after { right: 0; left: -140px; width: auto; }
  .how:not(.how-compact) .how-c2::before { left: -143px; right: auto; }
  .how:not(.how-compact) .how-card { color: var(--how-ink); }
  .how:not(.how-compact) .how-card p { color: var(--how-muted); }
}
`;
