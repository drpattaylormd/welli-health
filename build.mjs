// Welli Health (welli.health) static site generator, adapted from the Live Vital product pages (2026-12-17).
// Output goes to docs/ for GitHub Pages. Intakes are not live: every product CTA is "Book a consult" (CONSULT_URL).
// No dependencies. Reads data/, templates/, content/blog/ (the journal) and assets/, writes docs/.
// Usage: TZ=America/Denver node build.mjs   (journal posts publish on their date in America/Denver either way)
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execFileSync } from "child_process";
import crypto from "crypto";
import { renderHow, HOW_CSS } from "./scripts/how.mjs";
import { renderCompare, COMPARE_CSS } from "./scripts/compare.mjs";
import { loadPosts, isPublished, denverToday, fmtDate, renderMarkdown, brokenLinks, CATEGORIES } from "./scripts/journal.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, "docs");
const SITE_URL = "https://welli.health"; // used for canonical links only
// The one booking link for the whole site (product pages, treatments index, /consult/, header, home).
const CONSULT_URL = "https://cal.com/drpattaylor/welli-consult";
// Kit form "Welli Health coach partners". Set to "PENDING" to show the form with "Applications open soon".
const KIT_PARTNER_FORM_ID = "10354254";
// Unlisted journal previews (drafts, future and TBD dates) live at journal/preview/<PREVIEW_TOKEN>/.
const PREVIEW_TOKEN = "28531db8179e2824";
// IndexNow key for Bing, Yandex and others. docs/<key>.txt holds it; the daily workflow pings new post URLs.
const INDEXNOW_KEY = "4d5f82f5e7cec3975f5a68e1a8c65ad5";
// Care is available in all 50 states. Testosterone Replacement Therapy (TRT) only is limited to these states (38 incl. DC).
const TRT_STATES = ["Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "District of Columbia", "Florida",
  "Georgia", "Idaho", "Illinois", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Michigan", "Minnesota", "Mississippi",
  "Montana", "Nebraska", "New Hampshire", "New Jersey", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Pennsylvania",
  "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming"];
const isTRT = (p) => p.category === "Testosterone Replacement Therapy"; // men's TRT only, not testosterone for women
const CONSULT_BTN = `<a class="btn btn-sky" href="${CONSULT_URL}" target="_blank" rel="noopener">Book a consult</a>`;

// Index page groups, in display order. Every product slug must appear once.
const GROUPS = [
  { id: "metabolic", title: "Metabolic health", lead: "Weekly GLP-1 medicines that may quiet hunger and food noise, steady blood sugar, and support body composition.",
    slugs: ["tirzepatide", "semaglutide", "tirzepatide-microdose"] },
  { id: "growth-hormone", title: "Peptides: growth hormone", lead: "Peptides that prompt your body to release more of its own growth hormone.",
    slugs: ["sermorelin", "tesamorelin", "cjc-1295-ipamorelin"] },
  { id: "recovery", title: "Peptides: recovery", lead: "Investigational peptides studied for tissue repair and recovery. Most of the research so far is in animals.",
    slugs: ["bpc-157", "oral-bpc-157", "tb-500", "wolverine"] },
  { id: "energy-cognition", title: "Energy and cognitive function", lead: "Options studied for cell energy, antioxidant support, focus, and calm.",
    slugs: ["nad", "mots-c", "glutathione", "semax", "semax-selank"] },
  { id: "skin-hair-inflammation", title: "Peptides: skin, hair, and inflammation", lead: "Investigational peptides studied for skin, hair, and calming inflammation.",
    slugs: ["ghk-cu", "glow", "klow", "oral-kpv"] },
  { id: "womens-hormones", title: "Women's hormone therapy", lead: "Menopause hormone therapy for the symptoms too many women are told to live with, guided by a licensed clinician.",
    slugs: ["estradiol", "progesterone", "testosterone-women", "vaginal-estrogen"] },
  { id: "testosterone", title: "Testosterone therapy for men", lead: "Testosterone therapy for men with low testosterone, with your labs guiding every dose.",
    slugs: ["testosterone-injections", "testosterone-cream", "anastrozole"] },
  { id: "tat", title: "Testosterone Adjunctive Therapy", lead: "Options that help a man's body make more of its own testosterone.",
    slugs: ["enclomiphene", "hcg"] },
  { id: "sexual-health", title: "Sexual health", lead: "Treatments for desire, connection, erections, and lasting longer.",
    slugs: ["pt-141", "pt-141-troche", "pt-141-injection", "oxytocin", "vast", "desire-plus", "olympus-max", "olympus-peak", "olympus-max-peak", "endurapro"] },
  { id: "hair", title: "Hair", lead: "Prescription options for thinning hair. Most take a few months before you see a difference.",
    slugs: ["oral-minoxidil", "topical-minoxidil-finasteride"] },
  { id: "lab-testing", title: "Lab testing", lead: "At-home blood testing, with every result reviewed by your Welli provider.",
    slugs: ["blood-testing"], pages: true },
];
// Pages in GROUPS that are not products in data/products.json (built separately in main()).
const PAGE_CARDS = {
  "blood-testing": { slug: "blood-testing", name: "At-Home Blood Testing", formatTag: "At-home collection",
    image: "assets/products/blood-testing.jpg", imageAlt: "Welli at-home blood collection device",
    subhead: "Collect at home with one press of the red button. Your provider reviews every result with you." },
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

const SITEMAP = []; // { url, lastmod } of every public page, for sitemap.xml
const META_ISSUES = [];
// Last commit date (YYYY-MM-DD) of the given source paths; today if they have uncommitted changes or git is missing.
// The daily workflow checks out full history (fetch-depth: 0) so this stays stable between publishes.
function gitDate(paths) {
  try {
    if (execFileSync("git", ["status", "--porcelain", "--", ...paths], { cwd: ROOT, encoding: "utf8" }).trim()) return denverToday();
    return execFileSync("git", ["log", "-1", "--format=%cs", "--", ...paths], { cwd: ROOT, encoding: "utf8" }).trim() || denverToday();
  } catch { return denverToday(); }
}
const SOURCE_DATE = gitDate(["templates", "data", "assets", "scripts", "build.mjs"]);
const maxDate = (...d) => d.filter(Boolean).sort().pop();
const ldScript = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;
const crumbs = (items) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: items.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) });
const webPage = (type, name, description, url) => ({ "@context": "https://schema.org", "@type": type, name, description, url,
  isPartOf: { "@type": "WebSite", name: "Welli Health", url: SITE_URL + "/" }, publisher: { "@type": "Organization", name: "Welli Health", url: SITE_URL + "/" } });
// Meta descriptions aim for 140 to 160 characters: add the first set of extra sentences that lands in range.
function fitDesc(base, extras) {
  base = base.trim().replace(/([^.!?])$/, "$1.");
  if (base.length >= 140 && base.length <= 160) return base;
  if (base.length < 140) {
    const n = extras.length;
    for (let mask = 1; mask < 1 << n; mask++) {
      const t = [base, ...extras.filter((_, i) => mask & (1 << i))].join(" ");
      if (t.length >= 140 && t.length <= 160) return t;
    }
    base = [base, ...extras].join(" ");
  }
  const cut = base.slice(0, 157); return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:]$/, "") + "...";
}
// Cache-busting tag for site.js / CSS, from their source contents
const ASSET_VER = crypto.createHash("sha1").update(["assets/site.js", "assets/site.css", "assets/welli.css", "scripts/compare.mjs", "scripts/how.mjs"].map((f) => fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), f))).join("")).digest("hex").slice(0, 8);
function page(layout, { root, title, description, canonical, content, isIndex, isJournal, head = "", ogType = "website", ogImage = "assets/video/hero-poster.jpg", unlisted, lastmod = SOURCE_DATE }) {
  if (!unlisted) {
    SITEMAP.push({ url: canonical, lastmod });
    if (title.length > 60) META_ISSUES.push(`title ${title.length} chars: ${title}`);
    if (description.length < 140 || description.length > 160) META_ISSUES.push(`description ${description.length} chars on ${canonical}`);
  }
  return fill(layout, {
    root, title: esc(title), description: esc(description), canonical: esc(canonical), content, head,
    robotsMeta: unlisted ? '<meta name="robots" content="noindex, nofollow, noarchive">\n' : "",
    ogType, ogImage: esc(`${SITE_URL}/${ogImage}`),
    consultUrl: CONSULT_URL, year: String(new Date().getFullYear()), assetVer: ASSET_VER,
    footerTreatments: footerTreatments(root),
    navTreatCurrent: isIndex ? ' aria-current="page"' : "",
    navJournalCurrent: isJournal ? ' aria-current="page"' : "",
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
    name: esc(p.name), shortName: esc(p.shortName || p.name), subhead: esc(p.subhead),
    audienceNote: p.audienceNote ? `      <p class="audience">${esc(p.audienceNote)}</p>` : "",
    intake: esc(p.intake),
    stateNote: isTRT(p) ? `      <details class="state-note">
        <summary>Available in select states</summary>
        <p>Testosterone Replacement Therapy is available in these ${TRT_STATES.length} states:</p>
        <ul>${TRT_STATES.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      </details>` : "",
    accordions, benefits, usage, contraindications, how, compare,
    safety: esc(p.safety),
    safetyExtra: p.safetyExtra ? `      <p>${esc(p.safetyExtra)}</p>` : "",
  });
}

// Intakes are not live yet: any evaluation or order button (e.g. in the compare panel) becomes "Book a consult".
function futureCta(html) {
  return html
    .replace(/<a class="btn btn-sky"[^>]*href="(#coming-soon|[^"]*intake[^"]*)"[^>]*>[^<]*<\/a>/g, CONSULT_BTN)
    .replace(/<a class="btn btn-sky" href="[^"]*">Start your evaluation<\/a>/g, CONSULT_BTN);
}
function cardHtml(p, root) {
  const tag = p.formatTag || p.form;
  return `      <a class="card" href="${root}treatments/${p.slug}/">
        <img src="${root}${esc(p.image)}" alt="${esc(p.imageAlt || p.name)}" loading="lazy" width="1024" height="1024">
        <div class="card-body">
          <span class="tag">${esc(tag)}</span>
          <h3>${esc(p.name)}</h3>
          <p>${esc(p.subhead)}</p>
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
    const canonical = `${SITE_URL}/treatments/${p.slug}/`;
    const title = `${p.name} | Welli Health`;
    const description = fitDesc(p.description || p.subhead, [
      isTRT(p) ? "Offered in select states after a consult with a licensed clinician." : "It starts with a consult with a licensed clinician in your state.",
      "Protocols built by a board-certified physician.", "Care by telehealth.", "From Welli Health.",
    ]);
    const head = [ldScript(webPage("WebPage", p.name, description, canonical)),
      ldScript(crumbs([["Home", SITE_URL + "/"], ["Treatments", SITE_URL + "/treatments/"], [p.name, canonical]]))].join("\n");
    const html = page(layout, {
      root, title, description, canonical, head, ogImage: p.image,
      content: productHtml(productTpl, p, root),
    });
    fs.mkdirSync(path.join(T, p.slug), { recursive: true });
    fs.writeFileSync(path.join(T, p.slug, "index.html"), futureCta(html));
  }

  const treatDesc = fitDesc("Physician-led treatments for metabolic health, recovery, energy, hormones, sexual health, and hair.", [
    "Every plan starts with a consult.", "Care is available in all 50 states.", "From Welli Health."]);
  fs.writeFileSync(path.join(T, "index.html"), page(layout, {
    root: "../",
    title: "Treatments | Welli Health",
    description: treatDesc,
    head: [ldScript(webPage("CollectionPage", "Treatments", treatDesc, `${SITE_URL}/treatments/`)),
      ldScript(crumbs([["Home", SITE_URL + "/"], ["Treatments", SITE_URL + "/treatments/"]]))].join("\n"),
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
      ["Does every test check all " + count + " biomarkers?", "No. This is the full list of what we can check. Your provider orders the markers that fit your treatment and goals, so each test checks only what you need."],
      ["Does it hurt?", "Most people barely feel it. The device collects from the skin of your upper arm, not a vein, and it is designed to be close to painless."],
      ["How long does collection take?", "A few minutes. Your kit comes with simple step-by-step instructions."],
      ["Do I need to fast?", "Usually not. If your provider wants a fasting sample, they will tell you before you collect."],
      ["Who reviews my results?", "Your Welli provider reviews every result and goes over it with you. You will not be left to figure out a lab report on your own."],
    ];
    const faq = faqs.map(([q, a]) => `        <details name="bt-faq"><summary>${esc(q)}<span class="plus" aria-hidden="true"></span></summary><div class="acc-body"><p>${esc(a)}</p></div></details>`).join("\n");
    const content = fill(read("templates/blood-testing.html"), { root, count: String(count), groups, faq, consultUrl: CONSULT_URL });
    if (/[\u2014\u2013]/.test(content)) throw new Error("blood-testing: em or en dash in copy");
    const btUrl = `${SITE_URL}/treatments/blood-testing/`;
    const btDesc = fitDesc(`Do your blood test at home with one press of the red button. Your provider picks from ${count} biomarkers to fit your care.`,
      ["A clinician reviews every result.", "Available nationwide.", "From Welli Health."]);
    const html = page(layout, { root, title: "At-Home Blood Testing | Welli Health", description: btDesc, canonical: btUrl, content,
      ogImage: "assets/products/blood-testing.jpg",
      head: [ldScript(webPage("WebPage", "At-Home Blood Testing", btDesc, btUrl)),
        ldScript(crumbs([["Home", SITE_URL + "/"], ["Treatments", SITE_URL + "/treatments/"], ["At-Home Blood Testing", btUrl]]))].join("\n") });
    fs.mkdirSync(path.join(T, "blood-testing"), { recursive: true });
    fs.writeFileSync(path.join(T, "blood-testing", "index.html"), futureCta(html));
  }

  // Blood work order page for coaches' clients (docs/blood-work/, unlisted). Posts to Supabase
  // (insert-only table blood_work_orders); a database trigger emails each order. Coach pays on the backend.
  {
    const root = "../";
    const BW_DESC = "Order your at-home blood test kit. Your coach has it covered. We ship the kit to your door.";
    fs.mkdirSync(path.join(DIST, "blood-work"), { recursive: true });
    const content = fill(read("templates/blood-work.html"), { root, form: bloodWorkForm() });
    if (/[\u2014\u2013]/.test(content)) throw new Error("blood-work: em or en dash in copy");
    fs.writeFileSync(path.join(DIST, "blood-work", "index.html"), page(layout, {
      root, title: "Order your blood test kit | Welli Health", description: BW_DESC, unlisted: true,
      ogImage: "assets/products/blood-testing.jpg", canonical: `${SITE_URL}/blood-work/`, content,
    }));
  }

  // Consult page (docs/consult/), so journal posts can link to /consult/
  const CONSULT_DESC = fitDesc("A physician-led video consult where a licensed clinician goes over your goals, health history, and labs. It may or may not lead to a prescription.",
    ["Available in all 50 states.", "Book online.", "From Welli Health."]);
  {
    const root = "../";
    fs.mkdirSync(path.join(DIST, "consult"), { recursive: true });
    fs.writeFileSync(path.join(DIST, "consult", "index.html"), page(layout, {
      root, title: "Book a consult | Welli Health",
      description: CONSULT_DESC, ogImage: "assets/photos/clinic-calm.jpg",
      head: [ldScript(webPage("WebPage", "Book a consult", CONSULT_DESC, `${SITE_URL}/consult/`)),
        ldScript(crumbs([["Home", SITE_URL + "/"], ["Book a consult", `${SITE_URL}/consult/`]]))].join("\n"),
      canonical: `${SITE_URL}/consult/`, content: fill(read("templates/consult.html"), { root, consultUrl: CONSULT_URL }),
    }));
  }

  // The Welli Health Journal (content/blog/*.md)
  const today = denverToday();
  const posts = loadPosts(process.env.WELLI_BLOG_DIR || path.join(ROOT, "content/blog")); // env override is for local QA only
  const live = posts.filter((p) => isPublished(p, today)).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  const pending = posts.filter((p) => !isPublished(p, today)).sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.title.localeCompare(b.title));
  buildJournal(layout, live, pending, today);

  // Home page (templates/home.html)
  const journalTeaser = live.length ? `<section class="section wh-journal" aria-labelledby="jt-h">
  <div class="wrap">
    <div class="wh-head-row">
      <div><p class="eyebrow">The Welli Health Journal</p><h2 id="jt-h">Articles worth sending your clients</h2></div>
      <a class="textlink" href="journal/">All articles</a>
    </div>
    <div class="jr-grid">
${live.slice(0, 3).map((p) => postCard(p, "./")).join("\n")}
    </div>
  </div>
</section>` : "";
  const HOME_DESC = fitDesc("Welli Health helps coaches and personal trainers give their clients personalized, physician-led care and at-home labs.",
    ["Care in all 50 states.", "Protocols built by a board-certified physician.", "Book a consult."]);
  fs.writeFileSync(path.join(DIST, "index.html"), page(layout, {
    root: "./",
    title: "Welli Health | Physician-led care for coaching clients",
    description: HOME_DESC, lastmod: maxDate(SOURCE_DATE, live[0] && live[0].date),
    head: [ldScript({ "@context": "https://schema.org", "@type": "Organization", name: "Welli Health", url: SITE_URL + "/",
      logo: `${SITE_URL}/assets/brand/logo-512.png`, description: HOME_DESC }),
      ldScript({ "@context": "https://schema.org", "@type": "WebSite", name: "Welli Health", url: SITE_URL + "/" })].join("\n"),
    canonical: `${SITE_URL}/`, ogImage: "assets/photos/coach-1.jpg",
    content: fill(read("templates/home.html"), { root: "./", consultUrl: CONSULT_URL, partnerForm: partnerForm(), journalTeaser }),
  }));

  fs.writeFileSync(path.join(DIST, "CNAME"), "welli.health\n");
  fs.writeFileSync(path.join(DIST, ".nojekyll"), "");
  fs.writeFileSync(path.join(DIST, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /journal/preview/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  fs.writeFileSync(path.join(DIST, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);
  // Google Search Console verification. Must survive every rebuild.
  fs.writeFileSync(path.join(DIST, "googlef7e7ac6d46108114.html"), "google-site-verification: googlef7e7ac6d46108114.html");
  const seen = new Set();
  fs.writeFileSync(path.join(DIST, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SITEMAP.filter((e) => !seen.has(e.url) && seen.add(e.url)).map((e) => `  <url><loc>${esc(e.url)}</loc><lastmod>${e.lastmod}</lastmod></url>`).join("\n")}
</urlset>
`);
  for (const m of META_ISSUES) console.warn("seo: " + m);

  // Copy checks on what we wrote (journal posts are the writers' text, so dashes there only warn)
  const html = fs.readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith(".html")).map((f) => [f, fs.readFileSync(path.join(DIST, f), "utf8")]);
  const all = html.map(([, h]) => h).join("");
  if (/Live Vital|livevital|Club Welli/i.test(all)) throw new Error("Live Vital or Club Welli wording left in the output");
  for (const [f, h] of html) {
    if (/Pat Taylor|Dr\. Taylor|dr-pat-taylor/.test(h) && !/^journal\/(?!category\/)[^/]+\/index\.html$/.test(f) && !f.startsWith("journal/preview/") && f !== "blood-work/index.html") throw new Error(`${f}: names the physician outside a journal post`);
    if (/<meta name="robots"[^>]*noindex/.test(h) && !f.startsWith("journal/preview/") && f !== "blood-work/index.html") throw new Error(`${f}: noindex on a public page`);
    if (f.startsWith("journal")) continue;
    if (/[\u2014\u2013]/.test(h)) throw new Error(`${f}: em or en dash in copy`);
    if (/coming soon|waitlist/i.test(h.replace(/<script[\s\S]*?<\/script>/g, ""))) throw new Error(`${f}: "coming soon" or waitlist wording left in the output`);
  }
  // Root-relative links inside posts must point at pages we built
  const exists = (u) => fs.existsSync(path.join(DIST, u.replace(/^\//, ""), u.endsWith("/") ? "index.html" : ""));
  for (const p of posts) for (const b of brokenLinks(p.body, exists)) console.warn(`journal: ${p.file} links to ${b}, which is not a page on the site`);
  console.log(`Built ${products.length} product pages + treatments index + blood testing + consult + home + journal (${live.length} published, ${pending.length} in preview, Denver date ${today}) into docs/`);
}

// ---------- coach partner form (Kit) ----------
function partnerForm() {
  const pending = KIT_PARTNER_FORM_ID === "PENDING";
  const counts = ["1 to 10", "11 to 25", "26 to 50", "51 to 100", "100+"];
  const field = (id, label, input, note = "") => `      <div class="pf-field"><label for="${id}">${label}${note}</label>${input}</div>`;
  const req = ' <span class="pf-req">Required</span>';
  return `<form class="partner-form" action="https://app.kit.com/forms/${pending ? "PENDING" : KIT_PARTNER_FORM_ID}/subscriptions" method="post" data-sb="${SUPABASE_URL}/rest/v1/coach_partners" data-key="${SUPABASE_KEY}"${pending ? " data-pending" : ""}>
${field("pf-name", "Full name", '<input id="pf-name" name="fields[first_name]" type="text" autocomplete="name" required>', req)}
${field("pf-email", "Email", '<input id="pf-email" name="email_address" type="email" autocomplete="email" required>', req)}
${field("pf-phone", "Phone", '<input id="pf-phone" name="fields[phone]" type="tel" autocomplete="tel" required>', req)}
${field("pf-biz", "Business or gym name", '<input id="pf-biz" name="fields[business_name]" type="text" autocomplete="organization" required>', req)}
${field("pf-count", "Number of clients you coach", `<select id="pf-count" name="fields[client_count]" required><option value="">Choose one</option>${counts.map((c) => `<option>${c}</option>`).join("")}</select>`, req)}
${field("pf-goals", "What you hope to get out of working with Welli Health", '<textarea id="pf-goals" name="fields[partner_goals]" rows="4" required></textarea>', req)}
${field("pf-expect", "What you need from us as a partner", '<textarea id="pf-expect" name="fields[partner_expectations]" rows="4" required></textarea>', req)}
${field("pf-ig", "Instagram handle", '<input id="pf-ig" name="fields[instagram]" type="text" placeholder="@yourhandle, or none" autocapitalize="off" required>', req)}
${field("pf-yt", "YouTube channel", '<input id="pf-yt" name="fields[youtube]" type="text" placeholder="Channel name or link, or none" autocapitalize="off" required>', req)}
      <input type="hidden" name="fields[partner_link]" value="">
      <div class="pf-extra" aria-hidden="true"><label for="pf-fax">Leave this box empty</label><input id="pf-fax" name="fax_line" type="text" tabindex="-1" autocomplete="off"></div>
      <p class="pf-fine">By applying, you agree that we may email you about the partner program. Coaches never diagnose, prescribe, or give medical advice.</p>
      ${pending ? '<p class="btn btn-sky btn-disabled pf-submit" aria-disabled="true">Applications open soon</p>' : '<button class="btn btn-sky pf-submit" type="submit">Apply to partner</button>'}
    </form>`;
}

// ---------- blood work order form (Supabase) ----------
const SUPABASE_URL = "https://iobynkflurcwezavnptt.supabase.co";
const SUPABASE_KEY = "sb_publishable_zkeyYxAtz5vhbvJb0aY18Q_IkVMd_Rh"; // publishable: insert-only on blood_work_orders
const US_STATES = ["AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY"];
function bloodWorkForm() {
  const field = (id, label, input, cls = "") => `      <div class="pf-field${cls}"><label for="${id}">${label}</label>${input}</div>`;
  const req = (t) => `${t} <span class="pf-req">Required</span>`;
  return `<form class="partner-form bw-form" action="${SUPABASE_URL}/rest/v1/blood_work_orders" data-key="${SUPABASE_KEY}" method="post" novalidate>
${field("bw-coach", req("Your coach's name"), '<input id="bw-coach" name="coach_name" type="text" maxlength="150" required>', " pf-wide")}
${field("bw-first", req("First name"), '<input id="bw-first" name="first_name" type="text" autocomplete="given-name" maxlength="100" required>')}
${field("bw-last", req("Last name"), '<input id="bw-last" name="last_name" type="text" autocomplete="family-name" maxlength="100" required>')}
${field("bw-dob", req("Date of birth"), '<input id="bw-dob" name="date_of_birth" type="date" autocomplete="bday" min="1900-01-01" required>')}
${field("bw-phone", req("Phone"), '<input id="bw-phone" name="phone" type="tel" autocomplete="tel" maxlength="30" required>')}
${field("bw-email", req("Email"), '<input id="bw-email" name="email" type="email" autocomplete="email" maxlength="254" required>', " pf-wide")}
      <p class="bw-sub">Where should we ship your kit?</p>
${field("bw-a1", req("Street address"), '<input id="bw-a1" name="address_line1" type="text" autocomplete="address-line1" maxlength="200" required>', " pf-wide")}
${field("bw-a2", "Apartment, suite or unit", '<input id="bw-a2" name="address_line2" type="text" autocomplete="address-line2" maxlength="200">', " pf-wide")}
${field("bw-city", req("City"), '<input id="bw-city" name="city" type="text" autocomplete="address-level2" maxlength="100" required>')}
${field("bw-state", req("State"), `<select id="bw-state" name="state" autocomplete="address-level1" required><option value="">Choose one</option>${US_STATES.map((s) => `<option>${s}</option>`).join("")}</select>`, " pf-half")}
${field("bw-zip", req("ZIP code"), '<input id="bw-zip" name="zip" type="text" inputmode="numeric" autocomplete="postal-code" pattern="[0-9]{5}(-[0-9]{4})?" maxlength="10" required>')}
      <label class="bw-consent"><input type="checkbox" name="consent_care" required> <span>I give my consent for Welli Health to order my blood work, interpret my results, and contact me to discuss them.</span></label>
      <label class="bw-consent"><input type="checkbox" name="consent" required> <span>The information above is correct, and Welli Health may contact me about my blood test.</span></label>
      <p class="bw-error" role="alert" hidden></p>
      <button class="btn btn-sky pf-submit" type="submit">Send my kit</button>
    </form>`;
}

// ---------- journal ----------
const PHOTOS = JSON.parse(read("data/photos.json"));
const photoAlt = (f) => (PHOTOS[path.basename(f, ".jpg")] || {}).alt || "";
const catSlug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const catUrl = (key, root) => `${root}journal/category/${catSlug(CATEGORIES.find(([, k]) => k === key)[0])}/`;
// Category page intros (journal/category/<slug>/). Grade 8, no names.
const CAT_LEADS = {
  metabolic: "Blood sugar, insulin, belly fat, and GLP-1 medicines, explained in plain language so you know what your numbers mean.",
  longevity: "The habits, tests, and research that matter for staying strong and sharp for longer, in plain language.",
  labs: "Which blood tests matter, what the results mean, and when to ask for more than a standard panel.",
  strength: "Muscle, protein, and training for a body that stays strong with age, including on GLP-1 medicines.",
  hormones: "Menopause, testosterone, PMOS, and hormone therapy, with what the research shows and what it does not.",
  peptides: "An honest look at peptides. What they are, what the human research shows, and what we still do not know.",
  brain: "Brain fog, memory, and dementia risk, with the habits and care that research links to a sharper brain.",
  coaches: "Guides for coaches and personal trainers on scope of practice, labs, hormones, and how to work with physicians.",
};
const postUrl = (p, root, preview) => `${root}journal/${preview ? `preview/${PREVIEW_TOKEN}/` : ""}${p.slug}/`;
const dot = '<span class="jr-dot" aria-hidden="true">&middot;</span>';

function postCard(p, root, { preview, featured, cls = "" } = {}) {
  return `      <a class="jr-card${featured ? " is-featured" : ""}${cls}" href="${postUrl(p, root, preview)}" data-cat="${p.catKey}">
        <span class="jr-media"><img src="${root}${p.photo}" alt="${esc(photoAlt(p.photo))}" loading="lazy" width="1600" height="1067"></span>
        <span class="jr-meta">${esc(p.catName)} ${dot} ${p.minutes} min read</span>
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.description)}</p>${preview ? `\n        <span class="jr-status">${esc(statusOf(p))}</span>` : ""}
      </a>`;
}
function statusOf(p) {
  if (p.draft) return `Draft${p.date ? `, dated ${fmtDate(p.date)}` : ", no date"}`;
  if (!p.date) return "Unscheduled, date TBD";
  return `Scheduled for ${fmtDate(p.date)}`;
}

function buildJournal(layout, live, pending, today) {
  const J = path.join(DIST, "journal");
  fs.mkdirSync(J, { recursive: true });
  const tpl = read("templates/journal.html");
  const feedLink = (root) => `<link rel="alternate" type="application/rss+xml" title="The Welli Health Journal" href="${root}journal/feed.xml">`;

  const liveCats = CATEGORIES.filter(([, k]) => live.some((p) => p.catKey === k));
  const catMap = (root) => JSON.stringify(Object.fromEntries(liveCats.map(([, k]) => [k, catUrl(k, root)])));
  const chipsHtml = (root, current) => live.length ? `    <nav class="jr-chips" aria-label="Browse by topic">
      <a class="jr-chip" href="${root}journal/"${current ? "" : ' aria-current="page"'}>All</a>
${liveCats.map(([n, k]) => `      <a class="jr-chip" href="${catUrl(k, root)}"${current === k ? ' aria-current="page"' : ""}>${esc(n)}</a>`).join("\n")}
    </nav>` : "";
  const JOURNAL_LEAD = "Plain-language articles on metabolic health, labs, hormones, strength, and longevity, written by our physician team.";

  // Index
  {
    const root = "../";
    const feat = live.filter((p) => p.cornerstone).slice(0, 3);
    const featured = feat.length ? `<section class="jr-featured" aria-label="Featured articles">
  <div class="wrap jr-feat-grid">
${feat.map((p, i) => `    <a class="jr-feature${i === 0 ? " jr-feature-lg" : ""}" href="${postUrl(p, root)}">
      <img src="${root}${p.photo}" alt="${esc(photoAlt(p.photo))}" ${i === 0 ? "" : 'loading="lazy" '}width="1600" height="1067">
      <span class="jr-feature-copy"><span class="jr-meta">Featured ${dot} ${esc(p.catName)}</span><span class="jr-feature-title">${esc(p.title)}</span>${i === 0 ? `<span class="jr-feature-dek">${esc(p.description)}</span>` : ""}</span>
    </a>`).join("\n")}
  </div>
</section>` : "";
    const content = fill(tpl, {
      eyebrow: "The Welli Health Journal", heading: "Straight answers on your health, from a physician",
      lead: JOURNAL_LEAD,
      featured, chips: chipsHtml(root, null), cards: live.filter((p) => !feat.includes(p)).map((p) => postCard(p, root)).join("\n"),
      emptyHidden: live.length ? " hidden" : "", emptyText: live.length ? "No articles in this category yet." : "The first articles are on their way.",
      consultUrl: CONSULT_URL, catMap: catMap(root),
    });
    const desc = fitDesc(JOURNAL_LEAD, ["Written for adults and the coaches who train them.", "New articles every day.", "From Welli Health."]);
    fs.writeFileSync(path.join(J, "index.html"), page(layout, {
      root, title: "The Welli Health Journal | Health articles", isJournal: true, description: desc,
      head: [feedLink(root), ldScript(webPage("CollectionPage", "The Welli Health Journal", desc, `${SITE_URL}/journal/`)),
        ldScript(crumbs([["Home", SITE_URL + "/"], ["Journal", `${SITE_URL}/journal/`]]))].join("\n"),
      canonical: `${SITE_URL}/journal/`, content, lastmod: maxDate(SOURCE_DATE, live[0] && live[0].date),
    }));
  }

  // Category pages (journal/category/<slug>/), indexable
  for (const [name, key] of liveCats) {
    const root = "../../../";
    const inCat = live.filter((p) => p.catKey === key);
    const url = `${SITE_URL}/journal/category/${catSlug(name)}/`;
    const content = fill(tpl, {
      eyebrow: "The Welli Health Journal", heading: name, lead: CAT_LEADS[key] || JOURNAL_LEAD,
      featured: "", chips: chipsHtml(root, key), cards: inCat.map((p) => postCard(p, root)).join("\n"),
      emptyHidden: " hidden", emptyText: "", consultUrl: CONSULT_URL, catMap: "{}",
    });
    const desc = fitDesc(CAT_LEADS[key] || JOURNAL_LEAD, ["From the Welli Health Journal.", "Plain-language articles from our physician team.", "Updated often."]);
    fs.mkdirSync(path.join(J, "category", catSlug(name)), { recursive: true });
    fs.writeFileSync(path.join(J, "category", catSlug(name), "index.html"), page(layout, {
      root, title: `${name} | Welli Health Journal`, isJournal: true, description: desc, canonical: url, content,
      lastmod: maxDate(SOURCE_DATE, inCat[0].date),
      head: [feedLink(root), ldScript(webPage("CollectionPage", name, desc, url)),
        ldScript(crumbs([["Home", SITE_URL + "/"], ["Journal", `${SITE_URL}/journal/`], [name, url]]))].join("\n"),
    }));
  }

  // Posts (published at journal/<slug>/, everything else at journal/preview/<token>/<slug>/)
  const writePost = (p, preview) => {
    const root = preview ? "../../../../" : "../../";
    const canonical = `${SITE_URL}/journal/${p.slug}/`;
    let body = renderMarkdown(p.body, root, SITE_URL);
    const cta = `<aside class="post-cta" aria-label="Book a consult">
  <p class="eyebrow">Physician-led care</p>
  <h2>Want a plan built around your own labs?</h2>
  <p>Book a consult with a licensed clinician. They go over your goals, history, and labs with you. A consult may or may not lead to a prescription.</p>
  <a class="btn btn-sky" href="${CONSULT_URL}" target="_blank" rel="noopener">Book a consult</a>
</aside>`;
    body = body.includes('<section class="sources"') ? body.replace('<section class="sources"', cta + '\n<section class="sources"') : body + "\n" + cta;
    const others = live.filter((o) => o.slug !== p.slug);
    const related = [...others.filter((o) => o.catKey === p.catKey), ...others.filter((o) => o.catKey !== p.catKey)].slice(0, 3);
    const relatedHtml = related.length ? `<section class="section post-related" aria-labelledby="rel-h">
  <div class="wrap">
    <div class="wh-head-row"><h2 id="rel-h">Keep reading</h2><a class="textlink" href="${root}journal/">All articles</a></div>
    <div class="jr-grid">
${related.map((o) => postCard(o, root)).join("\n")}
    </div>
  </div>
</section>` : "";
    const sameCat = others.filter((o) => o.catKey === p.catKey).slice(0, 5);
    const moreHtml = live.some((o) => o.catKey === p.catKey) ? `<nav class="section post-more" aria-labelledby="more-h">
  <div class="wrap post-narrow">
    <h2 id="more-h">More in ${esc(p.catName)}</h2>
${sameCat.length ? `    <ul>${sameCat.map((o) => `<li><a href="${postUrl(o, root)}">${esc(o.title)}</a></li>`).join("")}</ul>\n` : ""}    <p><a class="textlink" href="${catUrl(p.catKey, root)}">All ${esc(p.catName)} articles</a></p>
  </div>
</nav>` : "";
    const image = `${SITE_URL}/${p.photo}`;
    const modified = p.date ? maxDate(p.date, gitDate([path.join("content/blog", p.file)])) : null;
    const ld = {
      "@context": "https://schema.org", "@type": "Article", headline: p.title, description: p.description,
      image: [image], ...(p.date ? { datePublished: p.date, dateModified: modified } : {}),
      author: { "@type": "Person", name: "Dr. Pat Taylor, MD", jobTitle: "Physician" },
      publisher: { "@type": "Organization", name: "Welli Health", url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/assets/brand/logo-512.png` } },
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical }, articleSection: p.catName,
    };
    const head = [
      ldScript(ld),
      ldScript(crumbs([["Home", SITE_URL + "/"], ["Journal", `${SITE_URL}/journal/`], [p.catName, `${SITE_URL}/journal/category/${catSlug(p.catName)}/`], [p.title, canonical]])),
      p.date ? `<meta property="article:published_time" content="${p.date}">` : "",
      `<meta property="article:section" content="${esc(p.catName)}">`,
      feedLink(root),
    ].filter(Boolean).join("\n");
    const content = fill(read("templates/post.html"), {
      root, previewBar: preview ? `<div class="preview-bar" role="note">Preview only. ${esc(statusOf(p))}. Not listed on the site. <a href="../">All previews</a></div>\n` : "",
      catHref: preview ? `${root}journal/` : catUrl(p.catKey, root), catName: esc(p.catName), title: esc(p.title), description: esc(p.description),
      dateHtml: p.date ? `<time datetime="${p.date}">${fmtDate(p.date)}</time>` : "Date to be set",
      minutes: String(p.minutes), photo: p.photo, photoAlt: esc(photoAlt(p.photo)), body, related: (preview ? "" : moreHtml + "\n") + relatedHtml,
    });
    const dir = preview ? path.join(J, "preview", PREVIEW_TOKEN, p.slug) : path.join(J, p.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), page(layout, {
      root, title: (p.title + " | Welli Health").length <= 60 ? `${p.title} | Welli Health` : p.title, description: p.description, canonical, head, isJournal: true,
      ogType: "article", ogImage: p.photo, content, unlisted: preview, lastmod: modified || undefined,
    }));
  };
  for (const p of live) writePost(p, false);
  for (const p of pending) writePost(p, true);

  // Preview list (unlisted): every draft, future-dated and TBD post
  {
    const root = "../../../";
    const rows = pending.map((p) => postCard(p, root, { preview: true })).join("\n");
    const content = `<div class="preview-bar" role="note">Unlisted preview. These posts are not on the journal, sitemap, or feed. Denver date today: ${today}.</div>
<section class="jr-hero"><div class="wrap"><p class="eyebrow">Journal previews</p><h1>Drafts and scheduled posts</h1><p class="jr-lead">${pending.length} not yet published. A post goes live on its date (America/Denver) unless it has status: draft.</p></div></section>
<section class="jr-list"><div class="wrap"><div class="jr-grid">
${rows}
</div></div></section>`;
    fs.mkdirSync(path.join(J, "preview", PREVIEW_TOKEN), { recursive: true });
    fs.writeFileSync(path.join(J, "preview", PREVIEW_TOKEN, "index.html"), page(layout, {
      root, title: "Journal previews | Welli Health", description: "Unlisted previews.", canonical: `${SITE_URL}/journal/`,
      content, unlisted: true, isJournal: true,
    }));
  }

  // RSS feed
  const rfc = (d) => new Date(d + "T13:00:00Z").toUTCString();
  fs.writeFileSync(path.join(J, "feed.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>The Welli Health Journal</title>
  <link>${SITE_URL}/journal/</link>
  <atom:link href="${SITE_URL}/journal/feed.xml" rel="self" type="application/rss+xml"/>
  <description>Plain-language articles on metabolic health, labs, hormones, strength, and longevity, from our physician team.</description>
  <language>en-us</language>
${live.slice(0, 30).map((p) => `  <item>
    <title>${esc(p.title)}</title>
    <link>${SITE_URL}/journal/${p.slug}/</link>
    <guid isPermaLink="true">${SITE_URL}/journal/${p.slug}/</guid>
    <pubDate>${rfc(p.date)}</pubDate>
    <category>${esc(p.catName)}</category>
    <description>${esc(p.description)}</description>
  </item>`).join("\n")}
</channel>
</rss>
`);
}

main();
