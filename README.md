# Mehregan Web

Persian RTL construction management demo built with Vue 3, TypeScript, Pinia, Vue Query and Vite 8. Use Node.js 22.12+ and npm.

## Run locally

```sh
npm ci
npm run dev
```

Open the URL Vite prints. The development login screen offers quick login. After login, use **تغییر نقش** to switch roles or **ریست دیتای دمو** to restore the seed data. Reset replaces local demo edits.

The demo stores records in browser localStorage under `mehregan.demo.v1`. Its working date is ۱۴۰۵/۱/۲۶. For a live handoff, open separate tabs on the same origin and uncheck **مرا به خاطر بسپار** at each login. Tabs share project data and keep separate sessions. Authentication and permissions are simulated in the browser. Use sample data only.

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
npm test
npm run build
npm run test:e2e
```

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

Vazirmatn, icons and brand assets are bundled locally. Replace `public/brand/fallback.svg` and rebuild to change the sidebar logo and favicon. ExcelJS loads on demand for in-memory XLSX import and export. The production bundle omits its CSV, filesystem and password-protection adapters.
