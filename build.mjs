// Welli Health (welli.health) static site generator, adapted from the Live Vital product pages (2026-12-17).
// Output goes to docs/ for GitHub Pages. Pricing and intakes are not live: "Pricing coming soon" + no-link "Coming soon".
// No dependencies. Reads data/products.json + templates/, writes dist/.
// Usage: node build.mjs
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { renderHow, HOW_CSS } from "./scripts/how.mjs";
import { renderCompare, COMPARE_CSS } from "./scripts/compare.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, "docs");
const SITE_URL = "https://welli.health"; // used for canonical links only
const CONSULT_URL = "#waitlist";
const LOGO = fs.readFileSync(path.join(ROOT, "assets/brand/welli.svg"), "utf8").trim().replace("<svg ", '<svg class="logo-welli" role="img" aria-label="Welli" ');
const COMING = '<span class="btn btn-sky btn-disabled" aria-disabled="true">Coming soon</span>';

// Index page groups, in display order. Every product slug must appear once.
const GROUPS = [
  { id: "metabolic", title: "Metabolic health", lead: "Weekly GLP-1 medicines for appetite, blood sugar, and body composition.",
    slugs: ["tirzepatide", "semaglutide", "tirzepatide-microdose"] },
  { id: "growth-hormone", title: "Peptides: growth hormone", lead: "Peptides that work with your body's own growth hormone system.",
    slugs: ["sermorelin", "tesamorelin", "cjc-1295-ipamorelin"] },
  { id: "recovery", title: "Peptides: recovery", lead: "Investigational peptides studied for tissue repair and recovery.",
    slugs: ["bpc-157", "oral-bpc-157", "tb-500", "wolverine"] },
  { id: "energy-cognition", title: "Energy and cognitive function", lead: "Support for cellular energy, antioxidant health, focus, and calm.",
    slugs: ["nad", "mots-c", "glutathione", "semax", "semax-selank"] },
  { id: "skin-hair-inflammation", title: "Peptides: skin, hair, and inflammation", lead: "Investigational peptides studied for skin, hair, and calming inflammation.",
    slugs: ["ghk-cu", "glow", "klow", "oral-kpv"] },
  { id: "womens-hormones", title: "Women's hormone therapy", lead: "Menopause hormone therapy, guided by a licensed clinician.",
    slugs: ["estradiol", "progesterone", "testosterone-women", "vaginal-estrogen"] },
  { id: "testosterone", title: "Testosterone therapy for men", lead: "Lab-guided testosterone therapy for men with low testosterone.",
    slugs: ["testosterone-injections", "testosterone-cream", "anastrozole"] },
  { id: "tat", title: "Testosterone Adjunctive Therapy", lead: "Options that help a man's body make more of its own testosterone.",
    slugs: ["enclomiphene", "hcg"] },
  { id: "sexual-health", title: "Sexual health", lead: "Treatments for desire, connection, erections, and timing.",
    slugs: ["pt-141", "pt-141-troche", "pt-141-injection", "oxytocin", "spark-spray", "tadalafil", "sildenafil", "rapid-response", "vast", "deep-connect", "desire-plus", "olympus-max", "olympus-peak", "olympus-max-peak", "endurapro"] },
  { id: "hair", title: "Hair", lead: "Prescription options for thinning hair.",
    slugs: ["oral-minoxidil", "topical-minoxidil-finasteride"] },
  { id: "lab-testing", title: "Lab testing", lead: "At-home blood testing, reviewed by your Welli provider.",
    slugs: ["blood-testing"], pages: true },
];
// Pages in GROUPS that are not products in data/products.json (built separately in main()).
const PAGE_CARDS = {
  "blood-testing": { slug: "blood-testing", name: "At-Home Blood Testing", formatTag: "At-home collection",
    image: "assets/products/blood-testing.jpg", imageAlt: "Welli at-home blood collection device",
    subhead: "Collect at home with the press of a button. Your provider reviews every result." },
};

let HOW = {};
let COMPARE = { tabs: [], launch: {}, future: {} };
let BYSLUG = {};
const ED_INTAKE = "#coming-soon";
const LABS_INTAKE = "#coming-soon";
const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const fill = (tpl, vars) => tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => {
  if (!(k in vars)) throw new Error(`Template variable missing: ${k}`);
  return vars[k];
});

function check(products) {
  const slugs = new Set();
  const banned = /[\u2014\u2013]/; // em and en dashes are not allowed in copy
  for (const p of products) {
    for (const k of ["slug", "name", "intake", "image", "subhead", "accordions", "benefits", "usage", "contraindications"]) {
      if (!p[k]) throw new Error(`${p.slug || "?"}: missing ${k}`);
    }
    if (slugs.has(p.slug)) throw new Error(`duplicate slug ${p.slug}`);
    slugs.add(p.slug);
    if (p.accordions.length !== 4) throw new Error(`${p.slug}: needs exactly 4 accordions`);
    if (p.benefits.length !== 3) throw new Error(`${p.slug}: needs exactly 3 benefits`);
    if (banned.test(JSON.stringify(p))) throw new Error(`${p.slug}: contains an em or en dash`);
    for (const f of [p.image, ...p.benefits.map((b) => b.photo)]) {
      if (!fs.existsSync(path.join(ROOT, f))) throw new Error(`${p.slug}: missing file ${f}`);
    }
  }
  const grouped = GROUPS.filter((g) => !g.pages).flatMap((g) => g.slugs);
  for (const s of slugs) if (!grouped.includes(s)) throw new Error(`${s} is not in any index group (edit GROUPS in build.mjs)`);
  for (const s of grouped) if (!slugs.has(s)) throw new Error(`GROUPS lists unknown slug ${s}`);
}

function footerTreatments(root) {
  return GROUPS.map((g) => `          <li><a href="${root}treatments/#${g.id}">${esc(g.title)}</a></li>`).join("\n");
}

function page(layout, { root, title, description, canonical, content, isIndex }) {
  return fill(layout, {
    root, title: esc(title), description: esc(description), canonical: esc(canonical), content,
    consultUrl: root + CONSULT_URL, logo: LOGO, year: String(new Date().getFullYear()),
    footerTreatments: footerTreatments(root),
    navTreatCurrent: isIndex ? ' aria-current="page"' : "",
  });
}

function productHtml(tpl, p, root) {
  const accordions = p.accordions.map((a, i) => {
    const items = a.body.map((t) => `<li>${esc(t)}</li>`).join("");
    return `        <details name="product-info">
          <summary>${esc(a.title)}<span class="plus" aria-hidden="true"></span></summary>
          <div class="acc-body"><ul>${items}</ul></div>
        </details>`;
  }).join("\n");
  const benefits = p.benefits.map((b) => `      <article class="benefit">
        <img src="${root}${esc(b.photo)}" alt="${esc(b.alt)}" loading="lazy" width="1400" height="933">
        <div class="benefit-body"><h3>${esc(b.title)}</h3><p>${esc(b.text)}</p></div>
      </article>`).join("\n");
  const u = p.usage;
  const usage = [["Route", u.route], ["How often", u.frequency], ["Where", u.where], ["Included", u.included]]
    .map(([k, v]) => `      <div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("\n");
  const hw = HOW[p.slug];
  const lines = (p.accordions.find((a) => a.title === "How It Works") || { body: [] }).body;
  const how = hw ? `<section class="section section-how section-navy on-dark" aria-label="How ${esc(p.name)} works">
  <div class="wrap">${renderHow({ name: p.shortName || p.name, imageAlt: p.imageAlt, lines }, hw, root + p.image)}</div>
</section>` : "";
  const compare = (COMPARE.launch[p.slug] && !p.future)
    ? renderCompare({ tabs: COMPARE.tabs, dims: COMPARE.dims, set: COMPARE.launch, bySlug: BYSLUG, root, current: p.slug, intake: ED_INTAKE }) : "";
  const contraindications = p.contraindications.map((c) => `        <li>${esc(c)}</li>`).join("\n");
  return fill(tpl, {
    root, consultUrl: CONSULT_URL,
    image: esc(p.image), imageAlt: esc(p.imageAlt || p.name),
    formatTag: esc(p.formatTag || p.form), category: esc(p.category),
    rxLine: p.rxLine ? `      <p class="rxline">${esc(p.rxLine)}</p>` : "",
    price: priceHtml(p.slug),
    priceNote: priceNoteHtml(p.slug),
    name: esc(p.name), shortName: esc(p.shortName || p.name), subhead: esc(p.subhead),
    audienceNote: p.audienceNote ? `      <p class="audience">${esc(p.audienceNote)}</p>` : "",
    intake: esc(p.intake),
    accordions, benefits, usage, contraindications, how, compare,
    safety: esc(p.safety),
    safetyExtra: p.safetyExtra ? `      <p>${esc(p.safetyExtra)}</p>` : "",
  });
}

// Future (Hillstone) pages stay built but cannot start an intake yet
// Pricing is not set yet: every product shows "Pricing coming soon".
const $ = (n) => "$" + (Math.round(n) === n ? n.toLocaleString("en-US") : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
// Lowest monthly price and how that plan is billed. Full plan options are shown at checkout.
function bestPlan(x) {
  const $2 = (n) => Math.round(n * 100) / 100;
  if (x.kind === "program") return { per: $2(x.q / 3), billed: `Billed ${$(x.q)} every 3 months` };
  if (x.kind === "plans") {
    const b = x.plans.reduce((a, pl) => (pl.price / pl.months < a.price / a.months ? pl : a));
    return { per: $2(b.price / b.months), billed: b.months === 1 ? "Billed monthly" : `Billed ${$(b.price)} ${b.label.toLowerCase()}` };
  }
  let best = null;
  for (const pl of Object.values(x.plans)) {
    if (!best || pl.m < best.per) best = { per: pl.m, billed: "Billed monthly" };
    if (pl.q / 3 < best.per) best = { per: $2(pl.q / 3), billed: `Billed ${$(pl.q)} every 3 months` };
  }
  return best;
}
// "*If billed quarterly" style line for the cheapest per-month plan (no total price)
function billedLine(x) {
  const months = x.kind === "program" ? 3
    : x.kind === "plans" ? x.plans.reduce((a, pl) => (pl.price / pl.months < a.price / a.months ? pl : a)).months
    : (bestPlan(x).billed === "Billed monthly" ? 1 : 3);
  const words = { 1: "monthly", 2: "2-month", 3: "quarterly", 6: "6-month", 12: "annual" };
  return `*If ${words[months] || months + "-month"} plan selected`;
}
function priceHtml() { return `      <p class="pricefrom">Pricing coming soon</p>`; }
function priceNoteHtml() { return ""; }

// Intakes are not live yet: every evaluation or order button becomes a no-link "Coming soon".
function futureCta(html) {
  return html
    .replace(/<a class="btn btn-sky"[^>]*href="(#coming-soon|[^"]*intake[^"]*)"[^>]*>[^<]*<\/a>/g, COMING)
    .replace(/<a class="btn btn-sky" href="[^"]*">Start your evaluation<\/a>/g, COMING)
    .replace(/\s*<a class="(textlink|btn btn-ghost-dark)" href="[^"]*#waitlist">Book a consult<\/a>/g, "");
}
// Featured treatment cards for the home page.
function homeTreatments(products) {
  const by = Object.fromEntries(products.map((p) => [p.slug, p]));
  return ["tirzepatide", "sermorelin", "nad", "estradiol", "bpc-157", "testosterone-injections"]
    .map((s) => cardHtml(by[s], "./")).join("\n");
}

// Short price line for cards ("From $X a month" or "$396 every 3 months")
function cardPrice() { return `<span class="card-price">Pricing coming soon</span>`; }

function cardHtml(p, root) {
  const tag = p.future ? "Coming soon" : (p.formatTag || p.form);
  return `      <a class="card" href="${root}treatments/${p.slug}/">
        <img src="${root}${esc(p.image)}" alt="${esc(p.imageAlt || p.name)}" loading="lazy" width="1024" height="1024">
        <div class="card-body">
          <span class="tag">${esc(tag)}</span>
          <h3>${esc(p.name)}</h3>
          <p>${esc(p.subhead)}</p>
          ${cardPrice(p.slug)}
          <span class="more">Learn more</span>
        </div>
      </a>`;
}

function indexHtml(tpl, products) {
  const bySlug = { ...Object.fromEntries(products.map((p) => [p.slug, p])), ...PAGE_CARDS };
  const root = "../";
  const jump = GROUPS.map((g) => `        <a href="#${g.id}">${esc(g.title)}<span>${g.slugs.length}</span></a>`).join("\n");
  const groups = GROUPS.map((g) => {
    const cards = g.slugs.map((s) => cardHtml(bySlug[s], root)).join("\n");
    return `<section class="group" id="${g.id}" aria-labelledby="${g.id}-h">
  <div class="wrap">
    <h2 id="${g.id}-h">${esc(g.title)}</h2>
    <p class="lead">${esc(g.lead)}</p>
    <div class="cards">
${cards}
    </div>
  </div>
</section>`;
  }).join("\n");
  return fill(tpl, { jump, groups, consultUrl: CONSULT_URL });
}

function main() {
  // hidden products (e.g. women-only Olympus +) stay in the data for the intake export but get no page
  const products = JSON.parse(read("data/products.json")).filter((p) => !p.hidden);
  HOW = JSON.parse(read("data/how.json"));
  COMPARE = JSON.parse(read("data/compare.json"));
  BYSLUG = Object.fromEntries(products.map((p) => [p.slug, p]));
  for (const p of products) if (!HOW[p.slug]) throw new Error("how.json missing " + p.slug);
  check(products);
  const layout = read("templates/layout.html");
  const productTpl = read("templates/product.html");
  const indexTpl = read("templates/index.html");

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  fs.cpSync(path.join(ROOT, "assets"), path.join(DIST, "assets"), { recursive: true });
  fs.appendFileSync(path.join(DIST, "assets", "site.css"), "\n/* how it works (scripts/how.mjs) */" + HOW_CSS + "\n/* compare (scripts/compare.mjs) */" + COMPARE_CSS);

  const T = path.join(DIST, "treatments");
  for (const p of products) {
    const root = "../../";
    const html = page(layout, {
      root,
      title: `${p.name} | Welli Health`,
      description: p.description || p.subhead,
      canonical: `${SITE_URL}/treatments/${p.slug}/`,
      content: productHtml(productTpl, p, root),
    });
    fs.mkdirSync(path.join(T, p.slug), { recursive: true });
    fs.writeFileSync(path.join(T, p.slug, "index.html"), futureCta(html));
  }

  fs.writeFileSync(path.join(T, "index.html"), page(layout, {
    root: "../",
    title: "Treatments | Welli Health",
    description: "Physician-led treatments for metabolic health, recovery, cellular energy, hormones, and more.",
    canonical: `${SITE_URL}/treatments/`,
    content: indexHtml(indexTpl, products),
    isIndex: true,
  }));

  // At-home blood testing page (data/biomarkers.json). Lists every marker we can order, never as one panel.
  {
    const root = "../../";
    const bio = JSON.parse(read("data/biomarkers.json"));
    const count = bio.groups.reduce((n, g) => n + g.items.length, 0);
    const ICONS = {
      hormones: '<circle cx="6" cy="7" r="2.5"/><circle cx="18" cy="7" r="2.5"/><circle cx="12" cy="17.5" r="2.5"/><path d="M8.5 7h7M7.3 9.2l3.4 6M16.7 9.2l-3.4 6"/>',
      blood: '<path d="M12 3c3 4.2 6 7.6 6 11.2a6 6 0 0 1-12 0C6 10.6 9 7.2 12 3z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
      shield: '<path d="M12 3l7 3v5.5c0 4.3-3 7.8-7 9.5-4-1.7-7-5.2-7-9.5V6z"/><path d="M9 12l2 2 4-4"/>',
      heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M7.5 12h2.5l1.2-2.5 1.8 5 1.2-2.5h2.3"/>',
      flame: '<path d="M12 3c.6 3 5 5.2 5 10.5a5 5 0 0 1-10 0c0-2.6 1.4-4 2.3-5.6.7 1.2 1.4 2 2.2 2.4C11.6 8 11.4 5.4 12 3z"/>',
      flask: '<path d="M9 3h6M10 3v6.2L5.2 17.6A2.3 2.3 0 0 0 7.2 21h9.6a2.3 2.3 0 0 0 2-3.4L14 9.2V3"/><path d="M7.5 15h9"/>',
    };
    const icon = (k) => `<span class="bt-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg></span>`;
    const groups = bio.groups.map((g) => `      <details class="bt-group" open><summary><h3>${icon(g.icon)}<span class="bt-gt">${esc(g.title)}</span> <span class="bt-n">${g.items.length}</span><span class="bt-chev" aria-hidden="true"></span></h3></summary><ul>${
      g.items.map(([n, d]) => `<li><strong>${esc(n)}</strong><span>${esc(d)}</span></li>`).join("")}</ul></details>`).join("\n");
    const faqs = [
      ["Does every test check all " + count + " biomarkers?", "No. This is the full list of what we can check. Your provider orders the markers that fit your treatment and goals, so each test includes only the ones you need."],
      ["Does it hurt?", "The device collects from the skin of your upper arm instead of a vein. It is designed to be close to painless."],
      ["How long does collection take?", "A few minutes. Your kit comes with step-by-step instructions."],
      ["Do I need to fast?", "Usually not. If your provider wants a fasting sample, they will tell you before you collect."],
      ["Who reviews my results?", "Your Welli provider reviews every result and goes over it with you."],
    ];
    const faq = faqs.map(([q, a]) => `        <details name="bt-faq"><summary>${esc(q)}<span class="plus" aria-hidden="true"></span></summary><div class="acc-body"><p>${esc(a)}</p></div></details>`).join("\n");
    const content = fill(read("templates/blood-testing.html"), { root, count: String(count), groups, faq, consultUrl: "#coming-soon" });
    if (/[\u2014\u2013]/.test(content)) throw new Error("blood-testing: em or en dash in copy");
    const html = page(layout, { root, title: "At-Home Blood Testing | Welli Health",
      description: `Collect your blood test at home with the press of a button. Your provider orders from ${count} biomarkers to fit your care.`,
      canonical: `${SITE_URL}/treatments/blood-testing/`, content });
    fs.mkdirSync(path.join(T, "blood-testing"), { recursive: true });
    fs.writeFileSync(path.join(T, "blood-testing", "index.html"), futureCta(html));
  }

  // Landing page (templates/home.html)
  fs.writeFileSync(path.join(DIST, "index.html"), page(layout, {
    root: "./",
    title: "Welli Health | Physician-led longevity care",
    description: "Protect your brain, your muscles, and your long-term health. Physician-led care for the four drivers of aging: insulin resistance, inflammation, hormone dysfunction, and cellular dysfunction.",
    canonical: `${SITE_URL}/`,
    content: fill(read("templates/home.html"), { root: "./", treatments: homeTreatments(products) }),
  }));
  fs.writeFileSync(path.join(DIST, "CNAME"), "welli.health\n");
  fs.writeFileSync(path.join(DIST, ".nojekyll"), "");
  fs.writeFileSync(path.join(DIST, "robots.txt"), "User-agent: *\nDisallow: /\n");
  const all = fs.readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith(".html")).map((f) => fs.readFileSync(path.join(DIST, f), "utf8")).join("");
  if (/Live Vital|livevital|Club Welli/i.test(all)) throw new Error("Live Vital or Club Welli wording left in the output");
  console.log(`Built ${products.length} product pages + treatments index + blood testing + home into docs/`);
}

main();
