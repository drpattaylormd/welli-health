// The Welli Health Journal: reads content/blog/*.md, renders a small markdown subset. No dependencies.
// Front matter: title, date (YYYY-MM-DD or TBD), cornerstone (yes/no), category, description, author,
// image_query, optional status: draft. Body: ##/### headings, paragraphs, - and 1. lists, **bold**,
// *italic*, [links](url), > blockquote, bare URLs, [n] citations, and a final "## Sources" list.
import fs from "fs";
import path from "path";

export const CATEGORIES = [
  ["Metabolic Health", "metabolic"],
  ["Longevity", "longevity"],
  ["Labs and Testing", "labs"],
  ["Strength and Body Composition", "strength"],
  ["Hormone Health", "hormones"],
  ["Peptides", "peptides"],
  ["Brain Health", "brain"],
  ["For Coaches", "coaches"],
];
const CAT_KEY = Object.fromEntries(CATEGORIES.map(([n, k]) => [n.toLowerCase(), k]));
export const POOL_SIZE = 6; // assets/photos/journal-<key>-1..6.jpg

const esc = (s) => String(s ?? "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Today's date in America/Denver, whatever the machine's TZ is.
export function denverToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function frontMatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i < 1) continue;
    meta[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
  return { meta, body: src.slice(m[0].length) };
}

// Stable 32-bit FNV-1a hash of the slug, for picking a hero photo from the category pool.
function hash(s) { let h = 0x811c9dc5; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; }

export function loadPosts(dir) {
  if (!fs.existsSync(dir)) return [];
  const posts = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    const { meta, body } = frontMatter(src);
    const slug = f.replace(/\.md$/, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    if (!meta.title) { console.warn(`journal: ${f} has no title, skipped`); continue; }
    if (/club\s+welli/i.test(src)) { console.warn(`journal: ${f} names the parent brand, skipped`); continue; }
    if (/[\u2014\u2013]/.test(src)) console.warn(`journal: ${f} contains an em or en dash`);
    const catKey = CAT_KEY[(meta.category || "").toLowerCase()] || "longevity";
    const catName = CATEGORIES.find(([, k]) => k === catKey)[0];
    if (!CAT_KEY[(meta.category || "").toLowerCase()]) console.warn(`journal: ${f} has unknown category "${meta.category}", shown as Longevity`);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(meta.date || "") ? meta.date : null;
    const words = body.replace(/^## Sources[\s\S]*$/m, "").split(/\s+/).filter(Boolean).length;
    posts.push({
      file: f, slug, title: meta.title, description: meta.description || "", date,
      cornerstone: /^(yes|true)$/i.test(meta.cornerstone || ""), draft: /^draft$/i.test(meta.status || ""),
      catKey, catName, minutes: Math.max(1, Math.round(words / 230)), body,
      photo: `assets/photos/journal-${catKey}-${(hash(slug) % POOL_SIZE) + 1}.jpg`,
    });
  }
  return posts;
}

export function isPublished(p, today) { return !p.draft && p.date && p.date <= today; }

export function fmtDate(d) {
  if (!d) return "Date to be set";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

// ---------- markdown ----------
// root: relative prefix from the page to the site root, so "/consult/" becomes "../../consult/".
function inline(text, root, siteUrl) {
  const links = [];
  const keep = (html) => { links.push(html); return `\u0000${links.length - 1}\u0000`; };
  const href = (u) => {
    if (u.startsWith(siteUrl + "/")) u = u.slice(siteUrl.length);
    if (u.startsWith("/") && !u.startsWith("//")) return { url: root + u.slice(1), ext: false };
    return { url: u, ext: /^https?:/.test(u) };
  };
  let s = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, u) => {
    const h = href(u);
    return keep(`<a href="${esc(h.url)}"${h.ext ? ' target="_blank" rel="noopener"' : ""}>${esc(label)}</a>`);
  });
  s = s.replace(/https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/g, (u) => keep(`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`));
  s = esc(s);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/\[(\d+(?:\s*[,\u002d]\s*\d+)*)\]/g, (m, n) => {
    const first = n.match(/\d+/)[0];
    return `<sup class="cite"><a href="#src-${first}" aria-label="Source ${esc(n)}">[${esc(n)}]</a></sup>`;
  });
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => links[+i]);
}

export function renderMarkdown(md, root, siteUrl) {
  const lines = md.replace(/\r/g, "").split("\n");
  const out = [];
  let i = 0, inSources = false;
  const slugify = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = line.match(/^(#{2,3})\s+(.*)$/))) {
      const level = m[1].length, t = m[2].trim();
      if (level === 2 && /^sources$/i.test(t)) { inSources = true; out.push(`<section class="sources" aria-labelledby="sources"><h2 id="sources">Sources</h2>`); }
      else out.push(`<h${level} id="${slugify(t)}">${inline(t, root, siteUrl)}</h${level}>`);
      i++; continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*[-*]\s+/, "")); i++; }
      out.push(`<ul>${items.map((t) => `<li>${inline(t, root, siteUrl)}</li>`).join("")}</ul>`); continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { items.push(lines[i].match(/^\s*(\d+)[.)]\s+(.*)$/)); i++; }
      const start = +items[0][1];
      out.push(`<ol${start !== 1 ? ` start="${start}"` : ""}>${items.map(([, n, t]) => `<li${inSources ? ` id="src-${n}"` : ""}>${inline(t, root, siteUrl)}</li>`).join("")}</ol>`); continue;
    }
    if (/^>\s?/.test(line)) {
      const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, "")); i++; }
      out.push(`<blockquote><p>${inline(q.join(" "), root, siteUrl)}</p></blockquote>`); continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3}\s|>|\s*[-*]\s+|\s*\d+[.)]\s+)/.test(lines[i])) { para.push(lines[i].trim()); i++; }
    if (para.length) out.push(`<p>${inline(para.join(" "), root, siteUrl)}</p>`);
    else { out.push(`<p>${inline(lines[i].trim(), root, siteUrl)}</p>`); i++; }
  }
  if (inSources) out.push(`</section>`);
  return out.join("\n");
}

// Root-relative links in a post that point at pages we do not build.
export function brokenLinks(md, exists) {
  const bad = [];
  for (const m of md.matchAll(/\]\((\/[^)\s#?]*)/g)) if (!exists(m[1])) bad.push(m[1]);
  return bad;
}
