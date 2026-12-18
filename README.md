# welli.health

Static site for Welli Health, built with a small no-dependency Node generator.

```
node build.mjs
```

- Source: `templates/`, `data/`, `assets/`, `scripts/`. Output: `docs/` (served by GitHub Pages, custom domain `welli.health`).
- Pricing is not live: every product shows "Pricing coming soon" and a no-link "Coming soon" button.
  Intake links can be added later through each product's `intake` field in `data/products.json` and the `futureCta()` step in `build.mjs`.
- Waitlist forms post to Kit once a form id is set in `data-kit-form` (see `assets/waitlist.js`).
- The whole site is `noindex` until launch.
