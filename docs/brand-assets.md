# Brand Assets

- Use `https://brand-assets.re8ch.com` for the international deployment.
- Keep Cluster website product icons under `PRODUCTS/cluster/` in `re8ch/brand-assets`.
- Do not copy long-lived logo/icon assets into this website repository.
- Pillars brand (ADR-0002): the hero icon loads from
  `https://brand-assets.re8ch.com/PRODUCTS/pillars/SVG/icon.svg`. Until that asset is
  published in `re8ch/brand-assets`, `brand.iconReady` in `scripts/build.mjs` stays
  `false` and the hero shows a marked placeholder.
