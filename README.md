# RE8CH Cluster Website

Standalone international product capability website for:

```text
https://cluster.re8ch.com
```

This site showcases RE8CH cluster build and operations capability. Long-lived
brand assets remain governed by `re8ch/brand-assets`.

## Local build

```bash
npm install
npm run build
python3 -m http.server 4181 --directory dist
```

## Deployment

```bash
npm run deploy:pages
```

Required GitHub Actions secrets:

```text
CF_API_TOKEN
CF_ACCOUNT_ID
```

## Brand assets

```text
https://brand-assets.re8ch.com/PRODUCTS/cluster/SVG/icon.svg
https://brand-assets.re8ch.com/PRODUCTS/cluster/PNG/icon.png
```
