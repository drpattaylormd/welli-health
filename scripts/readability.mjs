// Flesch-Kincaid grade for each product's body copy. Usage: node scripts/readability.mjs [maxGrade]
import fs from "fs";
const max = Number(process.argv[2] || 8);
const products = JSON.parse(fs.readFileSync(new URL("../data/products.json", import.meta.url)));
function syllables(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const m = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, m ? m.length : 1);
}
export function fk(text) {
  const sentences = text.split(/[.!?]+\s|[.!?]+$/).filter((s) => s.trim()).length || 1;
  const words = text.replace(/[-/]/g, " ").split(/\s+/).filter((w) => /[a-z]/i.test(w));
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  return 0.39 * (words.length / sentences) + 11.8 * (syl / words.length) - 15.59;
}
let worst = 0, fails = 0;
for (const p of products) {
  const parts = [p.subhead, ...p.accordions.flatMap((a) => a.body), ...p.benefits.map((b) => b.text), p.safetyExtra]
    .filter(Boolean).map((s) => (/[.!?]$/.test(s) ? s : s + "."));
  const g = fk(parts.join(" "));
  worst = Math.max(worst, g);
  if (g > max) fails++;
  console.log(`${g > max ? "OVER" : "ok  "} ${g.toFixed(1).padStart(5)}  ${p.slug}`);
}
console.log(`\nworst ${worst.toFixed(1)}; ${fails} over grade ${max}`);
process.exit(fails ? 1 : 0);
