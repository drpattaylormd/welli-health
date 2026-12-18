// Export Dr. Taylor's product pages to the livevital.io site (belle-health-1/live-vital).
// Writes app/treatments/lv/lv-data.json, app/treatments/lv/lv.css (site.css scoped under .lvp)
// and copies every referenced image to public/lv/. The live-vital React components render
// this data with the site's own nav, footer, CTAs (waitlist, intake, attribution) and SEO.
//
// Only the products listed on livevital.io/treatments today are exported (SITE_SLUGS).
// Usage: node scripts/export_livevital_io.mjs [path-to-live-vital]   (default ~/live-vital)
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { renderHow, HOW_CSS } from "./how.mjs";
import { renderCompare, COMPARE_CSS } from "./compare.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = process.argv[2] || path.join(os.homedir(), "live-vital");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// livevital.io slug -> product page slug (same unless listed)
const SLUG_MAP = { "nad-plus": "nad" };
// Products listed on livevital.io/treatments (Nov 13 2026; tirzepatide-microdose added Nov 13 per Pat; tesamorelin and ghk-cu added Nov 16 per Pat). Do not add others here.
const SITE_SLUGS = [
  "testosterone-injections", "testosterone-cream", "enclomiphene", "hcg",
  "vast", "olympus-max", "olympus-peak", "olympus-max-peak", "pt-141", "pt-141-troche", "pt-141-injection", "oxytocin", "endurapro",
  "tirzepatide", "semaglutide", "tirzepatide-microdose", "bpc-157", "tb-500", "tesamorelin", "sermorelin", "ghk-cu", "mots-c", "nad-plus", "glutathione",
  "oral-minoxidil", "topical-minoxidil-finasteride",
];
const toProd = (s) => SLUG_MAP[s] || s;
// Listed, but the button says "Coming soon" instead of linking to an intake (Pat, Nov 13 2026).
const COMING_SOON = ["semaglutide", "tirzepatide-microdose"];
const toSite = Object.fromEntries(SITE_SLUGS.map((s) => [toProd(s), s]));

const products = JSON.parse(read("data/products.json")).filter((p) => !p.hidden);
const BY = Object.fromEntries(products.map((p) => [p.slug, p]));
const HOW = JSON.parse(read("data/how.json"));
const COMPARE = JSON.parse(read("data/compare.json"));
const PRICES = JSON.parse(read("data/prices.json"));
for (const s of SITE_SLUGS) if (!BY[toProd(s)]) throw new Error("no product page for " + s);

// ---- images: assets/x -> /lv/x (copied to public/lv)
const copied = new Set();
function img(rel) {
  if (!rel.startsWith("assets/")) throw new Error("unexpected asset path " + rel);
  const out = rel.replace(/^assets\//, "");
  if (!copied.has(out)) {
    const dst = path.join(SITE, "public", "lv", out);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(ROOT, rel), dst);
    copied.add(out);
  }
  return "/lv/" + out;
}

// ---- prices (same logic and wording as build.mjs)
const $ = (n) => "$" + (Math.round(n) === n ? n.toLocaleString("en-US") : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
function bestPlan(x) {
  const r2 = (n) => Math.round(n * 100) / 100;
  if (x.kind === "program") return { per: r2(x.q / 3), billed: `Billed ${$(x.q)} every 3 months` };
  if (x.kind === "plans") {
    const b = x.plans.reduce((a, pl) => (pl.price / pl.months < a.price / a.months ? pl : a));
    return { per: r2(b.price / b.months), billed: b.months === 1 ? "Billed monthly" : `Billed ${$(b.price)} ${b.label.toLowerCase()}` };
  }
  let best = null;
  for (const pl of Object.values(x.plans)) {
    if (!best || pl.m < best.per) best = { per: pl.m, billed: "Billed monthly" };
    if (pl.q / 3 < best.per) best = { per: r2(pl.q / 3), billed: `Billed ${$(pl.q)} every 3 months` };
  }
  return best;
}
function billedLine(x) {
  const months = x.kind === "program" ? 3
    : x.kind === "plans" ? x.plans.reduce((a, pl) => (pl.price / pl.months < a.price / a.months ? pl : a)).months
    : (bestPlan(x).billed === "Billed monthly" ? 1 : 3);
  const words = { 1: "monthly", 2: "2-month", 3: "quarterly", 6: "6-month", 12: "annual" };
  return `*If ${words[months] || months + "-month"} plan selected`;
}
function price(slug) {
  const x = PRICES.products[slug];
  if (!x) return null;
  const b = bestPlan(x);
  const box = x.kind === "program" ? { title: "Everything included", text: x.note.replace(/^Includes your/, "Your price includes your") } : null;
  if (x.kind === "program" && x.med) return { from: false, amount: $(x.med), unit: "/mo*", note: `*Billed quarterly, with ${$(x.labs)} blood work every 3 months`, box };
  if (x.kind === "plans" && x.plans.length === 1 && x.plans[0].months === 2) return { from: false, amount: $(b.per), unit: "/mo*", note: "*Billed in 2-month plans", box: null };
  if (x.kind === "plans" && x.plans.length === 1) return { from: false, amount: $(b.per), unit: "/mo*", note: `*Billed ${$(x.plans[0].price)} every ${x.plans[0].months} months`, box: null };
  return { from: true, amount: $(b.per), unit: "/mo*", note: billedLine(x), box };
}
function cardPrice(slug) {
  const x = PRICES.products[slug];
  if (!x) return null;
  if (x.kind === "program" && x.med) return `${$(x.med)} a month, billed quarterly`;
  if (x.kind === "plans" && x.plans.length === 1 && x.plans[0].months > 2) return `${$(bestPlan(x).per)} a month, billed every ${x.plans[0].months} months`;
  return `From ${$(bestPlan(x).per)} a month`;
}

// ---- compare (sexual health): only products listed on livevital.io, links to /treatments/<slug>
const launch = Object.fromEntries(Object.entries(COMPARE.launch).filter(([s]) => toSite[s]));
const cmpBy = Object.fromEntries(Object.keys(launch).map((s) => [s, { ...BY[s], image: img(BY[s].image).slice(1) }]));
function compareHtml(current, heading) {
  let h = renderCompare({ tabs: COMPARE.tabs, dims: COMPARE.dims, set: launch, bySlug: cmpBy, root: "/", current, intake: null, heading });
  h = h.replace(/<script>[\s\S]*<\/script>\s*$/, "");                       // the React component wires tabs and sorting
  h = h.replace(/href="\/([a-z0-9-]+)\/"/g, (m, s) => `href="/treatments/${toSite[s] || s}"`);
  h = h.replace(/<div class="cmp-cta">[\s\S]*?<\/div>\s*(?=<\/div>\s*<\/section>)/, "");  // CTA rendered by React (site CTA)
  // keep only the inner of <div class="wrap"> so React can append its own CTA inside the same wrap
  const m = h.match(/^<section class="section section-compare" aria-labelledby="compare-h" id="compare">\s*<div class="wrap">([\s\S]*)<\/div>\s*<\/section>\s*$/);
  if (!m) throw new Error("compare markup changed");
  return m[1].trim();
}

// ---- product pages
const out = { products: {}, groups: [], sexualHub: null, generated: new Date().toISOString().slice(0, 10) };
for (const s of SITE_SLUGS) {
  const p = BY[toProd(s)];
  const src = img(p.image);
  const lines = (p.accordions.find((a) => a.title === "How It Works") || { body: [] }).body;
  const hw = HOW[p.slug];
  out.products[s] = {
    name: p.name, shortName: p.shortName || p.name, category: p.category, formatTag: p.formatTag || p.form,
    rxLine: p.rxLine || "", subhead: p.subhead, description: p.description || p.subhead, audienceNote: p.audienceNote || "",
    image: src, imageAlt: p.imageAlt || p.name,
    accordions: p.accordions,
    benefits: p.benefits.map((b) => ({ title: b.title, text: b.text, photo: img(b.photo), alt: b.alt })),
    usage: p.usage, safety: p.safety, safetyExtra: p.safetyExtra || "", contraindications: p.contraindications,
    howHtml: hw ? renderHow({ name: p.shortName || p.name, imageAlt: p.imageAlt, lines }, hw, src) : "",
    compareHtml: launch[p.slug] && !p.future ? compareHtml(p.slug) : "",
    price: price(p.slug), cardPrice: cardPrice(p.slug), comingSoon: COMING_SOON.includes(s),
  };
}

// ---- treatments index groups (build.mjs GROUPS, limited to what livevital.io lists)
const GROUPS = [
  { id: "testosterone", title: "Testosterone therapy", lead: "Lab-guided testosterone therapy for men with low testosterone.", slugs: ["testosterone-injections", "testosterone-cream"] },
  { id: "tat", title: "Testosterone Adjunctive Therapy", lead: "Options that help your body make more of its own testosterone.", slugs: ["enclomiphene", "hcg"] },
  { id: "sexual-health", title: "Sexual health", lead: "Treatments for erections, desire, and timing.", hub: true,
    slugs: ["vast", "olympus-max", "olympus-peak", "olympus-max-peak", "pt-141", "pt-141-troche", "pt-141-injection", "oxytocin", "endurapro"] },
  { id: "metabolic", title: "Metabolic health", lead: "Weekly GLP-1 medicines for appetite, blood sugar, and body composition.", slugs: ["tirzepatide", "semaglutide", "tirzepatide-microdose"] },
  { id: "recovery", title: "Peptides: recovery", lead: "Investigational peptides studied for tissue repair and recovery.", slugs: ["bpc-157", "tb-500"] },
  { id: "growth-hormone", title: "Peptides: growth hormone", lead: "Peptides that work with your body's own growth hormone system.", slugs: ["tesamorelin", "sermorelin"] },
  { id: "skin-hair-inflammation", title: "Peptides: skin, hair, and inflammation", lead: "Investigational peptides studied for skin, hair, and calming inflammation.", slugs: ["ghk-cu"] },
  { id: "energy-cognition", title: "Energy and cognitive function", lead: "Support for cellular energy, antioxidant health, focus, and calm.", slugs: ["mots-c", "nad-plus", "glutathione"] },
  { id: "hair", title: "Hair", lead: "Prescription options for thinning hair.", slugs: ["oral-minoxidil", "topical-minoxidil-finasteride"] },
  { id: "lab-testing", title: "Lab testing", lead: "At-home blood testing, reviewed by your Live Vital provider.", slugs: ["labs"] },
];
const listed = GROUPS.flatMap((g) => g.slugs).filter((s) => s !== "labs");
for (const s of SITE_SLUGS) if (!listed.includes(s)) throw new Error(s + " is in no index group");
out.groups = GROUPS;
out.labsCard = { name: "At-Home Blood Testing", formatTag: "At-home collection", image: img("assets/blood/card.jpg"),
  imageAlt: "Man with the Live Vital blood collection device on his upper arm",
  subhead: "Collect at home with the press of a button. Your provider reviews every result." };

// ---- sexual health hub
out.sexualHub = {
  title: "Sexual health",
  banner: "Physician-led treatment for erections, desire, and lasting longer. Compare the options, then start your evaluation.",
  compareHtml: compareHtml(null, "Compare your options"),
  slugs: GROUPS.find((g) => g.id === "sexual-health").slugs,
};

// ---- blood testing page (templates/blood-testing.html wording; FAQ as in build.mjs)
{
  const bio = JSON.parse(read("data/biomarkers.json"));
  const count = bio.groups.reduce((n, g) => n + g.items.length, 0);
  out.blood = {
    count, groups: bio.groups,
    faqs: [
      ["Does every test check all " + count + " biomarkers?", "No. This is the full list of what we can check. Your provider orders the markers that fit your treatment and goals, so each test includes only the ones you need."],
      ["Does it hurt?", "The device collects from the skin of your upper arm instead of a vein. It is designed to be close to painless."],
      ["How long does collection take?", "A few minutes. Your kit comes with step-by-step instructions."],
      ["Do I need to fast?", "Usually not. If your provider wants a fasting sample, they will tell you before you collect."],
      ["Who reviews my results?", "Your Live Vital provider reviews every result and goes over it with you."],
    ],
  };
}
// ---- blood testing page assets
img("assets/blood/device.jpg"); img("assets/blood/arm.jpg");

if (/[—–]/.test(JSON.stringify(out))) throw new Error("em or en dash in exported copy");

// ---- CSS: site.css + how + compare, every selector scoped under .lvp
function scope(css) {
  let o = "", i = 0;
  const skipSel = (sel) => /^\s*(html|body|\*|:root|\.site-header|\.site-footer|\.brand|\.nav\b|\.footer)/.test(sel);
  while (i < css.length) {
    if (css.startsWith("/*", i)) { const e = css.indexOf("*/", i) + 2; i = e; continue; }
    const brace = css.indexOf("{", i);
    if (brace < 0) break;
    const head = css.slice(i, brace).trim();
    if (head.startsWith("@media") || head.startsWith("@supports")) {
      let d = 1, j = brace + 1;
      while (d && j < css.length) { if (css[j] === "{") d++; else if (css[j] === "}") d--; j++; }
      o += head + " {\n" + scope(css.slice(brace + 1, j - 1)) + "}\n";
      i = j; continue;
    }
    if (head.startsWith("@keyframes")) {
      let d = 1, j = brace + 1;
      while (d && j < css.length) { if (css[j] === "{") d++; else if (css[j] === "}") d--; j++; }
      o += css.slice(i, j) + "\n"; i = j; continue;
    }
    const end = css.indexOf("}", brace);
    let body = css.slice(brace + 1, end);
    if (head === ":root") { o += `.lvp {${body}}\n`; i = end + 1; continue; }
    const sels = head.split(",").map((x) => x.trim()).filter(Boolean).filter((x) => !skipSel(x));
    if (sels.length) o += sels.map((x) => `.lvp ${x}`).join(", ") + " {" + body + "}\n";
    i = end + 1;
  }
  return o;
}
const css = (read("assets/site.css") + "\n" + HOW_CSS + "\n" + COMPARE_CSS).replace(/\/\*[\s\S]*?\*\//g, "");
const scoped = `/* GENERATED by livevital-products/scripts/export_livevital_io.mjs. Do not edit here. */
.lvp { background: #fff; color: #000; font-family: var(--font-inter), Inter, system-ui, sans-serif; font-weight: 300; font-size: 16px; line-height: 1.6; }
.lvp img { display: block; max-width: 100%; height: auto; }
.lvp a { color: inherit; }
.lvp ul, .lvp ol { list-style: revert; margin: revert; padding: revert; }
.lvp h1, .lvp h2, .lvp h3, .lvp h4 { font-size: revert; }
.lvp button { font: inherit; }
.lvp h1, .lvp h2, .lvp h3, .lvp h4 { font-family: var(--font-display), Manrope, system-ui, sans-serif; font-weight: 600; text-transform: uppercase; letter-spacing: -0.01em; line-height: 1.08; margin: 0; color: inherit; }
.lvp p { margin: 0 0 12px; }
.lvp p:last-child { margin-bottom: 0; }
` + scope(css).replace(/var\(--font-head\)/g, "var(--font-display), Manrope, system-ui, sans-serif").replace(/var\(--font-body\)/g, "var(--font-inter), Inter, system-ui, sans-serif")
  .replace(/url\("?\.\.\/assets\//g, 'url("/lv/') + "\n.lvp { --head: 88px; }\n";
fs.mkdirSync(path.join(SITE, "app", "treatments", "lv"), { recursive: true });
fs.writeFileSync(path.join(SITE, "app", "treatments", "lv", "lv.css"), scoped);
fs.writeFileSync(path.join(SITE, "app", "treatments", "lv", "lv-data.json"), JSON.stringify(out, null, 1));
console.log(`Exported ${SITE_SLUGS.length} products, ${copied.size} images, ${scoped.length} bytes of CSS to ${SITE}`);
