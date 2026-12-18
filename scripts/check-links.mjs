// Checks every relative href/src in dist/**/*.html resolves to a file. Usage: node scripts/check-links.mjs
import fs from "fs";
import path from "path";
const DIST = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "dist");
const pages = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith(".html")) pages.push(p); } })(DIST);
let bad = 0, checked = 0, external = new Set();
for (const page of pages) {
  const html = fs.readFileSync(page, "utf8");
  for (const m of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
    const url = m[1];
    if (/^(https?:|mailto:|tel:)/.test(url)) { external.add(url); continue; }
    if (url.startsWith("/")) { console.log(`ABSOLUTE ${url} in ${path.relative(DIST, page)}`); bad++; continue; }
    const clean = url.split("#")[0].split("?")[0];
    let target = path.resolve(path.dirname(page), clean || ".");
    if (!clean || clean.endsWith("/") || (fs.existsSync(target) && fs.statSync(target).isDirectory())) target = path.join(target, "index.html");
    checked++;
    if (!fs.existsSync(target)) { console.log(`BROKEN ${url} in ${path.relative(DIST, page)}`); bad++; }
  }
}
console.log(`${pages.length} pages, ${checked} relative links checked, ${bad} problems, ${external.size} distinct external URLs`);
process.exit(bad ? 1 : 0);
