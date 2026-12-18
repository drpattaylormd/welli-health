# welli.health

Static site for Welli Health, built with a small no-dependency Node generator.

```
node build.mjs
```

- Source: `templates/`, `data/`, `assets/`, `scripts/`. Output: `docs/` (served by GitHub Pages, custom domain `welli.health`).
- Product pages only (no intakes): every product shows "Pricing coming soon" and a no-link "Coming soon" button.
- Waitlist forms post to the Kit form "Welli Health waitlist" (id in `data-kit-form`, see `assets/waitlist.js`).
- The whole site is `noindex` until launch.
