# Kanban Studio

## Run

Start the [Docker app](../README.md) first. The development server proxies API calls to port 8000.

```bash
npm ci
npm run dev
```

## Tests

```bash
npm run test:unit
npm run build
npm run test:e2e
```

Playwright uses `uv` to serve the export on port 8001 with a separate SQLite file.
The browser tests replace the test board. Keep your regular app on port 8000.
