# welli.health

Static site for Welli Health, built with a small no-dependency Node generator.

```
node build.mjs
```

- Source: `templates/`, `data/`, `assets/`, `scripts/`. Output: `docs/` (served by GitHub Pages, custom domain `welli.health`).
- No intakes or prices: every product CTA is "Book a consult" (`CONSULT_URL` in `build.mjs`). `/consult/` explains the consult.
- Coach partner form on the home page (`#partner`) posts to Kit (`KIT_PARTNER_FORM_ID` in `build.mjs`, script `assets/site.js`).
- Journal: `content/blog/*.md` render to `/journal/`. A post goes live when its `date` is today or earlier in America/Denver and it has no `status: draft`. Drafts, TBD and future posts render only at the unlisted `journal/preview/<PREVIEW_TOKEN>/`. Hero photos come from `assets/photos/journal-<category>-1..6.jpg`.
- `.github/workflows/daily-build.yml` rebuilds daily at 13:00 UTC and commits `docs/` if it changed.
- Stock photo credits: `assets/photos/CREDITS.md` (Pexels License). Alt text in `data/photos.json`.
- The whole site is `noindex` until launch.
