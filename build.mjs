// Welli Health (welli.health) static site generator, adapted from the Live Vital product pages (2026-12-17).
// Output goes to docs/ for GitHub Pages. Intakes are not live: every product CTA is "Book a consult" (CONSULT_URL).
// No dependencies. Reads data/, templates/, content/blog/ (the journal) and assets/, writes docs/.
// Usage: TZ=America/Denver node build.mjs   (journal posts publish on their date in America/Denver either way)
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { renderHow, HOW_CSS } from "./scripts/how.mjs";
import { renderCompare, COMPARE_CSS } from "./scripts/compare.mjs";
import { loadPosts, isPublished, denverToday, fmtDate, renderMarkdown, brokenLinks, CATEGORIES } from "./scripts/journal.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, "docs");
const SITE_URL = "https://welli.health"; // used for canonical links only
// The one booking link for the whole site (product pages, treatments index, /consult/, header, home).
const CONSULT_URL = "https://cal.com/drpattaylor/consult";
// Kit form "Welli Health coach partners". Set to "PENDING" to show the form with "Applications open soon".
const KIT_PARTNER_FORM_ID = "10354254";
// Unlisted journal previews (drafts, future and TBD dates) live at journal/preview/<PREVIEW_TOKEN>/.
const PREVIEW_TOKEN = "28531db8179e2824";
const CONSULT_BTN = `<a class="btn btn-sky" href="${CONSULT_URL}" target="_blank" rel="noopener">Book a consult</a>`;
const LOGO = fs.readFileSync(path.join(ROOT, "assets/brand/welli.svg"), "utf8").trim().replace("<svg ", '<svg class="logo-welli" role="img" aria-label="Welli" ');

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

const SITEMAP = []; // canonical URLs of every public page, for sitemap.xml
// The whole site stays noindex until the owner approves launch. Preview pages are always noindex.
const SITE_ROBOTS = "noindex, nofollow";
function page(layout, { root, title, description, canonical, content, isIndex, isJournal, head = "", ogType = "website", ogImage = "assets/video/hero-poster.jpg", unlisted, robots = SITE_ROBOTS }) {
  if (!unlisted) SITEMAP.push(canonical);
  return fill(layout, {
    root, title: esc(title), description: esc(description), canonical: esc(canonical), content, head, robots,
    ogType, ogImage: esc(`${SITE_URL}/${ogImage}`),
    consultUrl: CONSULT_URL, logo: LOGO, year: String(new Date().getFullYear()),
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
    const content = fill(read("templates/blood-testing.html"), { root, count: String(count), groups, faq, consultUrl: CONSULT_URL });
    if (/[\u2014\u2013]/.test(content)) throw new Error("blood-testing: em or en dash in copy");
    const html = page(layout, { root, title: "At-Home Blood Testing | Welli Health",
      description: `Collect your blood test at home with the press of a button. Your provider orders from ${count} biomarkers to fit your care.`,
      canonical: `${SITE_URL}/treatments/blood-testing/`, content });
    fs.mkdirSync(path.join(T, "blood-testing"), { recursive: true });
    fs.writeFileSync(path.join(T, "blood-testing", "index.html"), futureCta(html));
  }

  // Consult page (docs/consult/), so journal posts can link to /consult/
  {
    const root = "../";
    fs.mkdirSync(path.join(DIST, "consult"), { recursive: true });
    fs.writeFileSync(path.join(DIST, "consult", "index.html"), page(layout, {
      root, title: "Book a consult | Welli Health",
      description: "A physician-led consult that reviews your goals, health history, and labs. It may or may not lead to a prescription.",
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
      <div><p class="eyebrow">The Welli Health Journal</p><h2 id="jt-h">Read with your clients</h2></div>
      <a class="textlink" href="journal/">All articles</a>
    </div>
    <div class="jr-grid">
${live.slice(0, 3).map((p) => postCard(p, "./")).join("\n")}
    </div>
  </div>
</section>` : "";
  fs.writeFileSync(path.join(DIST, "index.html"), page(layout, {
    root: "./",
    title: "Welli Health | Physician-led care for coaches and their clients",
    description: "Welli Health is built to help coaches and personal trainers bring personalized, physician-led optimization to their clients.",
    canonical: `${SITE_URL}/`, ogImage: "assets/photos/coach-1.jpg",
    content: fill(read("templates/home.html"), { root: "./", consultUrl: CONSULT_URL, partnerForm: partnerForm(), journalTeaser }),
  }));

  fs.writeFileSync(path.join(DIST, "CNAME"), "welli.health\n");
  fs.writeFileSync(path.join(DIST, ".nojekyll"), "");
  fs.writeFileSync(path.join(DIST, "robots.txt"), "User-agent: *\nDisallow: /\n");
  fs.writeFileSync(path.join(DIST, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...new Set(SITEMAP)].map((u) => {
    const post = live.find((p) => u === `${SITE_URL}/journal/${p.slug}/`);
    return `  <url><loc>${esc(u)}</loc>${post ? `<lastmod>${post.date}</lastmod>` : ""}</url>`;
  }).join("\n")}
</urlset>
`);

  // Copy checks on what we wrote (journal posts are the writers' text, so dashes there only warn)
  const html = fs.readdirSync(DIST, { recursive: true }).filter((f) => f.endsWith(".html")).map((f) => [f, fs.readFileSync(path.join(DIST, f), "utf8")]);
  const all = html.map(([, h]) => h).join("");
  if (/Live Vital|livevital|Club Welli/i.test(all)) throw new Error("Live Vital or Club Welli wording left in the output");
  for (const [f, h] of html) {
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
  return `<form class="partner-form" action="https://app.kit.com/forms/${pending ? "PENDING" : KIT_PARTNER_FORM_ID}/subscriptions" method="post"${pending ? " data-pending" : ""}>
${field("pf-name", "Full name", '<input id="pf-name" name="fields[first_name]" type="text" autocomplete="name" required>', req)}
${field("pf-email", "Email", '<input id="pf-email" name="email_address" type="email" autocomplete="email" required>', req)}
${field("pf-phone", "Phone", '<input id="pf-phone" name="fields[phone]" type="tel" autocomplete="tel">')}
${field("pf-biz", "Business or gym name", '<input id="pf-biz" name="fields[business_name]" type="text" autocomplete="organization">')}
${field("pf-count", "Number of clients you coach", `<select id="pf-count" name="fields[client_count]"><option value="">Choose one</option>${counts.map((c) => `<option>${c}</option>`).join("")}</select>`)}
${field("pf-goals", "Your goals for working with Welli Health", '<textarea id="pf-goals" name="fields[partner_goals]" rows="4"></textarea>')}
${field("pf-expect", "What you expect from a partnership", '<textarea id="pf-expect" name="fields[partner_expectations]" rows="4"></textarea>')}
${field("pf-ig", "Instagram handle", '<input id="pf-ig" name="fields[instagram]" type="text" placeholder="@yourhandle" autocapitalize="off">')}
${field("pf-yt", "YouTube channel", '<input id="pf-yt" name="fields[youtube]" type="text" placeholder="Channel name or link" autocapitalize="off">')}
      <p class="pf-fine">By applying, you agree that we may contact you by email about the partner program. Coaches never diagnose, prescribe, or give medical advice.</p>
      ${pending ? '<p class="btn btn-sky btn-disabled pf-submit" aria-disabled="true">Applications open soon</p>' : '<button class="btn btn-sky pf-submit" type="submit">Apply to partner</button>'}
    </form>`;
}

// ---------- journal ----------
const PHOTOS = JSON.parse(read("data/photos.json"));
const photoAlt = (f) => (PHOTOS[path.basename(f, ".jpg")] || {}).alt || "";
const postUrl = (p, root, preview) => `${root}journal/${preview ? `preview/${PREVIEW_TOKEN}/` : ""}${p.slug}/`;
const dot = '<span class="jr-dot" aria-hidden="true">&middot;</span>';

function postCard(p, root, { preview, featured, cls = "" } = {}) {
  return `      <a class="jr-card${featured ? " is-featured" : ""}${cls}" href="${postUrl(p, root, preview)}" data-cat="${p.catKey}">
        <span class="jr-media"><img src="${root}${p.photo}" alt="" loading="lazy" width="1600" height="1067"></span>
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

  // Index
  {
    const root = "../";
    const feat = live.filter((p) => p.cornerstone).slice(0, 3);
    const featured = feat.length ? `<section class="jr-featured" aria-label="Featured articles">
  <div class="wrap jr-feat-grid">
${feat.map((p, i) => `    <a class="jr-feature${i === 0 ? " jr-feature-lg" : ""}" href="${postUrl(p, root)}">
      <img src="${root}${p.photo}" alt="" ${i === 0 ? "" : 'loading="lazy" '}width="1600" height="1067">
      <span class="jr-feature-copy"><span class="jr-meta">Featured ${dot} ${esc(p.catName)}</span><span class="jr-feature-title">${esc(p.title)}</span>${i === 0 ? `<span class="jr-feature-dek">${esc(p.description)}</span>` : ""}</span>
    </a>`).join("\n")}
  </div>
</section>` : "";
    const chips = live.length ? `    <div class="jr-chips" role="group" aria-label="Filter by category">
      <button class="jr-chip" type="button" data-cat="all" aria-pressed="true">All</button>
${CATEGORIES.map(([n, k]) => `      <button class="jr-chip" type="button" data-cat="${k}" aria-pressed="false">${esc(n)}</button>`).join("\n")}
    </div>` : "";
    const content = fill(tpl, {
      eyebrow: "The Welli Health Journal", heading: "Clear answers on health, from a physician",
      lead: "Plain-language articles on metabolic health, labs, hormones, strength, and longevity, written by Dr. Pat Taylor, MD.",
      featured, chips, cards: live.map((p) => postCard(p, root, { featured: feat.includes(p) })).join("\n"),
      emptyHidden: live.length ? " hidden" : "", emptyText: live.length ? "No articles in this category yet." : "The first articles are on their way. Check back soon.",
      consultUrl: CONSULT_URL,
    });
    fs.writeFileSync(path.join(J, "index.html"), page(layout, {
      root, title: "The Welli Health Journal | Welli Health", isJournal: true, head: feedLink(root),
      description: "Plain-language articles on metabolic health, labs, hormones, strength, and longevity, written by Dr. Pat Taylor, MD.",
      canonical: `${SITE_URL}/journal/`, content,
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
  <p>Book a consult with a licensed clinician. They review your goals, history, and labs. A consult may or may not lead to a prescription.</p>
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
    const image = `${SITE_URL}/${p.photo}`;
    const ld = {
      "@context": "https://schema.org", "@type": "Article", headline: p.title, description: p.description,
      image: [image], ...(p.date ? { datePublished: p.date, dateModified: p.date } : {}),
      author: { "@type": "Person", name: "Dr. Pat Taylor, MD", jobTitle: "Physician" },
      publisher: { "@type": "Organization", name: "Welli Health", url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/assets/brand/favicon.svg` } },
      mainEntityOfPage: { "@type": "WebPage", "@id": canonical }, articleSection: p.catName,
    };
    const head = [
      `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`,
      p.date ? `<meta property="article:published_time" content="${p.date}">` : "",
      `<meta property="article:section" content="${esc(p.catName)}">`,
      feedLink(root),
    ].filter(Boolean).join("\n");
    const content = fill(read("templates/post.html"), {
      root, previewBar: preview ? `<div class="preview-bar" role="note">Preview only. ${esc(statusOf(p))}. Not listed on the site. <a href="../">All previews</a></div>\n` : "",
      catKey: p.catKey, catName: esc(p.catName), title: esc(p.title), description: esc(p.description),
      dateHtml: p.date ? `<time datetime="${p.date}">${fmtDate(p.date)}</time>` : "Date to be set",
      minutes: String(p.minutes), photo: p.photo, photoAlt: esc(photoAlt(p.photo)), body, related: relatedHtml,
    });
    const dir = preview ? path.join(J, "preview", PREVIEW_TOKEN, p.slug) : path.join(J, p.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "index.html"), page(layout, {
      root, title: `${p.title} | The Welli Health Journal`, description: p.description, canonical, head, isJournal: true,
      ogType: "article", ogImage: p.photo, content, unlisted: preview, robots: preview ? "noindex, nofollow, noarchive" : undefined,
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
      content, unlisted: true, robots: "noindex, nofollow, noarchive", isJournal: true,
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
  <description>Plain-language articles on metabolic health, labs, hormones, strength, and longevity, written by Dr. Pat Taylor, MD.</description>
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
