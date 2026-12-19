// Sexual health comparison: tabs, a 'best picks' strip, Rank-by chips that re-sort cards, and per-card
// rating bars (compare.json dims + ratings) with reasons to pick. Used on each sexual health product page
// and the /sexual-health/ page.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// set: compare.json "launch" or "future"; bySlug: products by slug; current: slug being viewed (or null)
export function renderCompare({ tabs, dims = [], set, bySlug, root, current, intake, heading }) {
  const used = tabs.filter((t) => Object.values(set).some((x) => x.tabs.includes(t.id)));
  const startTab = (current && set[current] && set[current].tabs[0]) || used[0].id;
  const buttons = used.map((t) =>
    `<button type="button" role="tab" class="cmp-tab" data-tab="${t.id}" aria-selected="${t.id === startTab}">${esc(t.label)}</button>`).join("");
  const bar = (v) => {
    if (v == null) return '<span class="cmp-na">Daily</span>';
    return '<span class="cmp-bar" aria-label="' + v + ' of 5">' + [1, 2, 3, 4, 5].map((i) => `<i${i <= v ? ' class="on"' : ""}></i>`).join("") + "</span>";
  };
  const panels = used.map((t) => {
    let entries = Object.entries(set).filter(([s, x]) => x.tabs.includes(t.id) && bySlug[s]);
    if (t.order) entries = t.order.filter((s) => set[s] && set[s].tabs.includes(t.id) && bySlug[s]).map((s) => [s, set[s]]);
    // dims worth showing in this tab: at least one option scores above 0 and the scores differ
    const tdims = dims.filter((d) => !(t.hideDims || []).includes(d.id)).filter((d) => {
      const vals = entries.map(([, x]) => (x.ratings || {})[d.id]).filter((v) => v != null);
      return vals.some((v) => v > 0) && new Set(vals).size > 1;
    });
    // one top pick per dimension: the tab's chosen pick, else the first highest-rated option in tab order
    const topOf = {};
    tdims.forEach((d) => {
      const chosen = t.picks && t.picks[d.id];
      if (chosen && entries.some(([s]) => s === chosen)) { topOf[d.id] = chosen; return; }
      let best = null, bv = -2;
      entries.forEach(([s, x]) => { const v = (x.ratings || {})[d.id] ?? -1; if (v > bv) { bv = v; best = s; } });
      topOf[d.id] = best;
    });
    const picks = tdims.map((d) =>
      `<div class="cmp-pick"><span>${esc(d.best)}</span><b>${esc(bySlug[topOf[d.id]].name)}</b></div>`).join("");
    const sorter = tdims.length ? `<div class="cmp-sort" role="group" aria-label="Rank by"><span class="cmp-sort-l">Rank by</span>` +
      `<button type="button" class="cmp-chip" data-sort="" aria-pressed="true">Our order</button>` +
      tdims.map((d) => `<button type="button" class="cmp-chip" data-sort="${d.id}" data-best="${esc(d.best)}" aria-pressed="false">${esc(d.sort)}</button>`).join("") + `</div>` : "";
    const cards = entries.map(([slug, x], i) => {
      const p = bySlug[slug];
      const me = slug === current;
      const r = x.ratings || {};
      const data = tdims.map((d) => ` data-r-${d.id}="${r[d.id] ?? -1}"${topOf[d.id] === slug ? ` data-top-${d.id}="1"` : ""}`).join("");
      return `<article class="cmp-card${me ? " is-current" : ""}" data-i="${i}"${data}>
        <div class="cmp-img"><img src="${root}${esc(p.image)}" alt="${esc(p.imageAlt || p.name)}" loading="lazy" width="1024" height="1024"><span class="cmp-rank" hidden></span></div>
        <div class="cmp-body">
          ${me ? '<span class="cmp-here">You are viewing</span>' : ""}
          <h3>${me ? esc(p.name) : `<a class="cmp-name" href="${root}treatments/${slug}/">${esc(p.name)}<span class="cmp-arrow" aria-hidden="true">&rarr;</span></a>`}</h3>
          ${x.generic ? `<p class="cmp-generic">${esc(x.generic)}</p>` : ""}
          <p class="cmp-meta">${esc(x.form)} · ${esc(x.lasts)}</p>
          ${tdims.length ? `<dl class="cmp-ratings">${tdims.filter((d) => d.id !== "window").map((d) => `<div data-dim="${d.id}"><dt>${esc(d.label)}</dt><dd>${bar(r[d.id])}</dd></div>`).join("")}</dl>` : ""}
          ${x.why ? `<ul class="cmp-why">${x.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
          <p class="cmp-fit">${esc(x.fit)}</p>
        </div>
      </article>`;
    }).join("");
    return `<div class="cmp-panel" role="tabpanel" data-tab="${t.id}"${t.id === startTab ? "" : " hidden"}>` +
      (picks ? `<div class="cmp-picks">${picks}</div>` : "") + sorter +
      `<div class="cmp-grid">${cards}</div></div>`;
  }).join("");
  return `<section class="section section-compare" aria-labelledby="compare-h" id="compare">
  <div class="wrap">
    <p class="eyebrow">Compare options</p>
    <h2 id="compare-h">${esc(heading || "Find the right fit")}</h2>
    <p class="lead">Pick what matters most to you and see how each option ranks. Your provider confirms the right fit at your consult.</p>
    <div class="cmp-tabs" role="tablist">${buttons}</div>
    ${panels}
    <p class="cmp-note">Ratings compare the ingredients, doses and how long each option lasts within our lineup. They are not from head-to-head studies.</p>
    <div class="cmp-cta"><p>Still not sure? That is what the consult is for. Your provider recommends an option based on your answers.</p>${intake ? `<a class="btn btn-sky" href="${esc(intake)}">Start your evaluation</a>` : ""}</div>
  </div>
</section>
<script>
(function () {
  var s = document.currentScript.previousElementSibling;
  var tabs = s.querySelectorAll('.cmp-tab'), panels = s.querySelectorAll('.cmp-panel');
  tabs.forEach(function (b) { b.addEventListener('click', function () {
    tabs.forEach(function (x) { x.setAttribute('aria-selected', x === b); });
    panels.forEach(function (p) { p.hidden = p.getAttribute('data-tab') !== b.getAttribute('data-tab'); });
  }); });
  panels.forEach(function (p) {
    var grid = p.querySelector('.cmp-grid'), chips = p.querySelectorAll('.cmp-chip');
    chips.forEach(function (c) { c.addEventListener('click', function () {
      var dim = c.getAttribute('data-sort');
      chips.forEach(function (x) { x.setAttribute('aria-pressed', x === c); });
      var cards = Array.prototype.slice.call(grid.children);
      cards.sort(function (a, b) {
        if (dim) {
          var t = (b.hasAttribute('data-top-' + dim) ? 1 : 0) - (a.hasAttribute('data-top-' + dim) ? 1 : 0); if (t) return t;
          var d = (+b.getAttribute('data-r-' + dim)) - (+a.getAttribute('data-r-' + dim)); if (d) return d;
        }
        return a.getAttribute('data-i') - b.getAttribute('data-i');
      });
      cards.forEach(function (card, i) {
        grid.appendChild(card);
        var badge = card.querySelector('.cmp-rank'), v = dim ? +card.getAttribute('data-r-' + dim) : null;
        var isTop = !!dim && card.hasAttribute('data-top-' + dim);
        card.querySelectorAll('.cmp-ratings > div').forEach(function (row) { row.classList.toggle('is-sort', row.getAttribute('data-dim') === dim); });
        card.classList.toggle('is-top', isTop);
        if (!dim || v < 0) { badge.hidden = true; return; }
        badge.hidden = false;
        badge.textContent = isTop ? 'Top pick: ' + c.getAttribute('data-best') : '#' + (i + 1);
      });
      grid.scrollLeft = 0;
    }); });
  });
})();
</script>`;
}

export const COMPARE_CSS = `
.section-compare { background: var(--white); }
.cmp-tabs { display: inline-flex; gap: 6px; padding: 5px; border-radius: 999px; background: var(--mist); border: 1px solid var(--line); margin-bottom: 24px; flex-wrap: wrap; }
.cmp-tab { border: 0; background: none; font: inherit; font-size: 14.5px; font-weight: 500; padding: 9px 18px; border-radius: 999px; cursor: pointer; color: var(--ink-2); }
.cmp-tab[aria-selected="true"] { background: var(--ink); color: var(--white); }
.cmp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
.cmp-card { border: 1px solid var(--line); border-radius: 18px; overflow: hidden; background: var(--white); display: flex; flex-direction: column; }
.cmp-card.is-current { border-color: var(--sky-deep); box-shadow: 0 0 0 2px var(--sky) inset; }
.cmp-img { position: relative; background: #000; }
.cmp-card img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: contain; background: #000; }
.cmp-rank { position: absolute; left: 10px; top: 10px; font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 999px; background: var(--white); color: var(--ink); }
.cmp-card.is-top { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink) inset; }
.cmp-card.is-top .cmp-rank { background: var(--sky); }
.cmp-picks { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; margin-bottom: 18px; }
.cmp-pick { background: var(--mist); border: 1px solid var(--line); border-radius: 14px; padding: 10px 14px; display: grid; gap: 2px; }
.cmp-pick span { font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--sky-deep); }
.cmp-pick b { font-size: 15px; font-weight: 600; color: var(--ink); }
.cmp-sort { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 16px; }
.cmp-sort-l { font-size: 13px; color: var(--muted); margin-right: 4px; white-space: nowrap; }
.cmp-chip { font: inherit; font-size: 13.5px; border: 1px solid var(--line); background: var(--white); color: var(--ink-2); border-radius: 999px; padding: 6px 14px; cursor: pointer; }
.cmp-chip[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: var(--white); }
.cmp-ratings { gap: 6px !important; }
.cmp-ratings div { border-bottom: 0 !important; padding-bottom: 0 !important; align-items: center; }
.cmp-ratings div.is-sort dt { color: var(--ink); font-weight: 600; }
.cmp-bar { display: inline-flex; gap: 3px; }
.cmp-bar i { width: 14px; height: 6px; border-radius: 3px; background: var(--line); }
.cmp-bar i.on { background: var(--sky-deep); }
.cmp-na { font-size: 12px; color: var(--muted); font-weight: 500; }
.cmp-why { margin: 0; padding-left: 18px; font-size: 13.5px; line-height: 1.45; color: var(--ink-2); display: grid; gap: 3px; }
.cmp-note { margin: 18px 0 0; font-size: 13px; color: var(--muted); }
.cmp-body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
.cmp-here { align-self: flex-start; font-size: 11.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--sky-deep); background: var(--sky-soft); border-radius: 999px; padding: 3px 10px; }
.cmp-body h3 { font-size: 17px; }
.cmp-generic { margin: -6px 0 0; font-size: 13px; line-height: 1.4; color: var(--muted); }
.cmp-body dl { margin: 0; display: grid; gap: 4px; }
.cmp-body dl div { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; border-bottom: 1px solid var(--line); padding-bottom: 4px; }
.cmp-body dt { color: var(--muted); }
.cmp-body dd { margin: 0; text-align: right; font-weight: 500; }
.cmp-tags { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.cmp-tags li { font-size: 12px; font-weight: 500; padding: 3px 10px; border-radius: 999px; background: var(--sky-soft); color: var(--sky-deep); }
.cmp-fit { font-size: 14px; line-height: 1.45; color: var(--ink-2); margin: 0; }
.cmp-meta { margin: 0; font-size: 13px; color: var(--ink-2); font-weight: 500; }
.cmp-fit b { color: var(--ink); font-weight: 600; }
.cmp-name { color: var(--ink); text-decoration: underline; text-decoration-thickness: 1.5px; text-underline-offset: 4px; text-decoration-color: var(--sky-deep); display: inline-flex; align-items: baseline; gap: 6px; }
.cmp-name:hover { color: var(--sky-deep); }
.cmp-name:focus-visible { outline: 2px solid var(--sky-deep); outline-offset: 3px; border-radius: 4px; }
.cmp-arrow { font-size: .9em; color: var(--sky-deep); transition: transform .15s ease; }
.cmp-name:hover .cmp-arrow { transform: translateX(3px); }
.cmp-cta { margin-top: 28px; display: flex; flex-wrap: wrap; align-items: center; gap: 14px 24px; }
.cmp-cta p { margin: 0; color: var(--ink-2); }
.btn-disabled { opacity: .55; cursor: default; pointer-events: none; }
@media (max-width: 640px) {
  .cmp-tabs { display: flex; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; max-width: 100%; }
  .cmp-tabs::-webkit-scrollbar { display: none; }
  .cmp-tab { flex: 0 0 auto; white-space: nowrap; font-size: 14px; padding: 10px 16px; min-height: 42px; }
  .cmp-grid { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; gap: 12px; margin: 0 calc(-1 * var(--gutter)); padding: 0 var(--gutter) 6px; }
  .cmp-card { flex: 0 0 78%; scroll-snap-align: start; border-radius: 14px; }
  .cmp-body { padding: 12px 14px 14px; gap: 8px; }
  .cmp-body h3 { font-size: 15px; }
  .cmp-generic { font-size: 12px; }
  .cmp-body dl div, .cmp-fit { font-size: 13px; }
  .cmp-card img { aspect-ratio: 4 / 3; }
  .cmp-picks { grid-template-columns: 1fr 1fr; }
  .cmp-pick b { font-size: 13.5px; }
  .cmp-sort { flex-wrap: nowrap; overflow-x: auto; margin: 0 calc(-1 * var(--gutter)) 14px; padding: 0 var(--gutter); }
  .cmp-chip { white-space: nowrap; min-height: 40px; font-size: 14px; }
  .cmp-name { padding: 6px 0; }
  .cmp-here { font-size: 12px; }
  .cmp-cta { margin-top: 20px; }
  .cmp-cta p { font-size: 14px; }
}
`;
