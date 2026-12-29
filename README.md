# Mehregan Web

Persian RTL construction management frontend built with Vue 3, TypeScript, Pinia, Vue Query and Vite 8. Use Node.js 22.12+ and npm.

## Run locally

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The development login screen offers quick login. After login, use **تغییر نقش** to switch roles or **ریست دیتای دمو** to restore the seed data. Reset replaces local demo edits.

The demo stores records in browser localStorage under `mehregan.demo.v1`. Its working date is ۱۴۰۵/۱/۲۶. For a live handoff, open separate tabs on the same origin and uncheck **مرا به خاطر بسپار** at each login. Tabs share project data and keep separate sessions. Authentication and permissions are simulated in the browser. Use sample data only.

## Data source and backend integration

The default is `mock`. It runs locally and on GitHub Pages without an API. For integration, copy [.env.example](.env.example) to `.env.local` and set the variables below. Restart Vite or rebuild after changing them.

| Variable | Behavior |
| --- | --- |
| `VITE_DATA_SOURCE` | `mock` or `api`. An unknown mode stops startup. |
| `VITE_API_BASE_URL` | Required for `api`. Include the API prefix, e.g. `/api/v1` or `https://api.example.org/api/v1`. Independent of the SPA base path. |
| `VITE_WS_URL` | Optional WebSocket endpoint, e.g. `wss://api.example.org/events`. Defaults to the API base plus `/events` using WS or WSS. Polling covers unavailable sockets. |

All Vite variables are public. Keep credentials and tokens out of these files. The following example builds the API client with a same-origin API prefix.

```sh
VITE_DATA_SOURCE=api VITE_API_BASE_URL=/api/v1 npm run build
```

API mode requires a separately deployed service implementing [the OpenAPI 3.1 specification](docs/openapi.yaml) and [the backend engineering guide](docs/BACKEND_CONTRACT.md). Serve over HTTPS. Configure credentialed CORS for the exact frontend origin when using a separate API origin. The application keeps bearer tokens in memory and requests a rotating HttpOnly refresh cookie. It restores sessions through refresh and me, and redirects to login on expiry. It never uses demo credentials or records as a fallback. Both developer controls are disabled in API mode.

Application code imports transport-dependent operations from `src/services/adapters`. The selection is shared by all screens. The mock adapter delegates to the original local services. HTTP adapters map date, decimal and version fields at the boundary, send compressed images as multipart files, and download XLSX workbooks. API backups use public account projections. Keep demo snapshots with the demo, since they can include local password verifiers.

## Single-origin LAN preview

Use a trusted LAN and sample data. Start with a migrated and seeded development database. From the parent of both repositories, run in two terminals. Replace the IP with the host's LAN address. The example uses separate ports so an existing dev session can stay open.

```sh
cd mehrgan-back
npm run build && NODE_ENV=development HOST=127.0.0.1 PORT=3399 COOKIE_SECURE=false COOKIE_SAME_SITE=lax CORS_ORIGINS=http://192.168.1.10:4197,http://localhost:4197 npm start
```

```sh
cd mehregan-web
export VITE_DATA_SOURCE=api VITE_API_BASE_URL=/api/v1 VITE_WS_URL= VITE_API_PROXY_TARGET=http://127.0.0.1:3399
npm run build && npm run preview -- --host 0.0.0.0 --port 4197 --strictPort
```

Open `http://192.168.1.10:4197`. For Vite dev, replace the last line with `npm run dev -- --host 0.0.0.0 --port 4197 --strictPort`. The proxy preserves the browser Origin and forwards HTTP, cookies and WebSocket upgrades. Include each exact browser origin in `CORS_ORIGINS`. For deployment, use HTTPS and preserve the public Host when proxying API requests.

## Demo accounts

All eight seeded accounts use `Mehregan@1405`.

| Username | Role | Landing route |
| --- | --- | --- |
| `admin` | System Admin | `/settings` |
| `pm` | Project Manager | `/dashboard` |
| `control` | Project Control Manager | `/gantt` |
| `exec` | Executive Manager | `/reviews` |
| `supervisor` | Site Supervisor | `/daily` |
| `warehouse` | Warehouse Keeper | `/warehouse` |
| `procurement` | Procurement | `/purchases` |
| `technical` | Technical Office | `/statements` |

For a short demo, open the supervisor's draft for unit ۲A, complete the wall activity and submit it. Approve at `/reviews` as `exec` and then `control`. Inspect the Gantt update, resolve the material variance as `pm`, enter As-Built measurements as `technical`, then finalize and export as `pm`. The automated panel-shortage scenario uses a separate test fixture. The default warehouse demo keeps its ceramic shortage.

## Verify

```sh
npm run typecheck
npm run test:contract
npm test
npm run build
npm run test:e2e
```

Run the regression suite in the default mock environment. `npm run test:contract` checks the YAML, internal references, request and response conventions, operation registry, wire conversions and adapter behavior. The full Vitest suite also covers refresh concurrency, media and real-time transport with simulated responses. These tests run without a backend.

After `npm ci`, `npm run test:e2e` works independently. It builds production and demo bundles in `dist/` and `dist-demo/`, starts Vite previews on loopback ports 4173 and 4174, runs Chromium, and stops both servers. Keep both ports free. Playwright checks local browser installations first and downloads Chromium if needed. On minimal Linux hosts, install missing browser libraries with `npx playwright install-deps chromium`.

Run a focused check with `npm run test:e2e -- warehouse-procurement`. Failures retain screenshots and traces under `test-results/`. Inspect a trace with `npx playwright show-trace path/to/trace.zip`.

## Production and hosted demo

```sh
# Default production build and local preview
npm run build
npm run preview

# Separate hosted demo build
VITE_ENABLE_DEMO_SWITCHER=true npm run build -- --outDir dist-demo
npm run preview -- --outDir dist-demo
```

Run one preview at a time. Stop it with Ctrl+C. The default production build excludes the role switcher and quick login. The hosted demo enables the switcher after login. Quick login stays development-only. You can also set `VITE_ENABLE_DEMO_SWITCHER=true` in a local `.env` and rebuild. Remove it before building a normal release.

For GitHub Pages, the workflow sets `VITE_BASE_PATH` to the repository path and copies `index.html` to `404.html` for direct SPA navigation. Use the same path for local checks, substituting your repository name.

```sh
VITE_BASE_PATH=/mehregan-web1/ npm run test:e2e
VITE_BASE_PATH=/mehregan-web1/ npm run build
VITE_BASE_PATH=/mehregan-web1/ npm run preview
```

Vazirmatn, icons and brand assets are bundled locally. Replace `public/brand/logo.png` (login full logo) and `public/brand/mark.png` (sidebar emblem and favicon) and rebuild to change brand imagery. ExcelJS loads on demand for in-memory XLSX import and export. The production bundle omits its CSV, filesystem and password-protection adapters.
