---
name: catalog-import
description: Guide the product catalog import from Google Sheets or Excel into catalog-source.json and the build. Use only when the user explicitly asks to import or update the catalog.
disable-model-invocation: true
---

# Catalog import

1. Ask which source to use if unclear: Sheets (`npm run import:sheet`) or Excel (`npm run import:excel`, which applies changes to `admin/catalogo.xlsx`).
2. Run the chosen import without `--apply` first when available, and show the diff to the user.
3. Only after the user confirms, apply the import. Then run `npm run build` and `npm test`.
4. Never edit `catalogo.js`, `deploy-manifest.json`, or `data/build-state.json` by hand; they are generated.
