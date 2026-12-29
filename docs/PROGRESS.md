# Mehregan Implementation Progress

## Stitch Project Reference
- **Stitch project** Mehregan Construction Management Platform
- **Project ID** `11727108109208593734`

| SPEC screen | Stitch screen ID | Stitch title |
| ---: | --- | --- |
| 1 | `node_14034217532135164834` | داشبورد مدیر پروژه — مهرگان |
| 2 | `node_10449444066944181759` | کارتابل و گزارش کار روزانه سرپرست کارگاه — مهرگان |
| 3 | `node_18052149403236998645` | داشبورد انباردار و کنترل موجودی — مهرگان |
| 4 | `node_17053722021870934533` | بانک ساختار شکست مادر و راندمان‌ها — مهرگان |
| 5 | `node_13041547410446037591` | ویزارد تعریف تیپ واحدها، متره اکسل و الگوی تکرار — مهرگان |
| 6 | `node_16174279545767752807` | گانت‌چارت تعاملی و بهینه‌ساز مسیر بحرانی — مهرگان |
| 7 | `node_834791599986852161` | کارتابل تأیید گزارش‌های روزانه و پایش مغایرت مصالح — مهرگان |
| 8 | `node_12389187972251139339` | تابلوی بازرگانی و پیگیری درخواست‌های خرید — مهرگان |
| 9 | `node_4938466489262336185` | تطابق و تصویب صورت‌وضعیت پیمانکاران — مهرگان |
| 10 | `node_10382133981658390087` | تنظیمات سامانه، سطوح دسترسی و پشتیبان‌گیری موردی — مهرگان |
| 11 | `node_4997743936010953196` | پروفایل کاربری و همکاران آنلاین پروژه — مهرگان |
| 12 | `node_14057831893813754632` | ورود به سامانه — مهرگان |

## Phase 2: Foundation, Types & Pure Engines
- [x] Step 2.1: Scaffold Vue 3 + Vite + TypeScript + Tailwind RTL + Pinia + Vue Router + TanStack Query + Vitest + Design Tokens
- [x] Step 2.2: Strict TypeScript contracts in `src/types/` (`wbs`, `project`, `dailyReport`, `warehouse`, `statement`, `rbac`)
- [x] Step 2.3: Pure engines + Vitest unit tests (`scheduler.ts`, `warehouseRules.ts`, `billing.ts`)
- [x] Step 2.4: Mock service layer in `src/services/` with realistic Persian seed data
- [x] Step 2.5: Shared UI Kit (`src/components/ui/`) + `AppLayout.vue` (referenced from Stitch Screen 1 via MCP) + Dev Role Switcher

## Phase 3: Feature Screens (1 Stitch Screen per Session)
- [x] Step 3.1: Settings, RBAC & Selective Backup (Screen 10) + Profile & Presence (Screen 11)
- [x] Step 3.2: Master WBS & Productivity Library (Screen 4)
- [x] Step 3.3: Project Setup Wizard, Unit Types, Excel BOQ & Serial/Parallel Execution Pattern (Screen 5)
- [x] Step 3.4: Interactive MSP-Style Gantt & CPM Optimizer (Screen 6)
- [x] Step 3.5: Warehouse Dashboard (Screen 3) + Procurement Board (Screen 8)
- [x] Step 3.6: Site Supervisor Daily Workspace & Warehouse Lock (Screen 2)
- [x] Step 3.7: Approval Queue & Material Variance Audit (Screen 7)
- [x] Step 3.8: Virtual vs. Actual Contractor Billing (Screen 9)
- [x] Step 3.9: Project Manager Executive Dashboard (Screen 1)

## Key Created Files & Architectural Notes
### Step 2.1 — Application foundation

- `package.json`, `package-lock.json`, `.gitignore`, `tsconfig.json`, `vite.config.ts` configure npm scripts, strict TypeScript, Vue and Tailwind 4.
- `index.html`, `src/main.ts`, `src/app.ts`, `src/App.vue` provide the Persian RTL entry point, Pinia, Router 4, Vue Query and a minimal root view with a Lucide icon.
- `src/style.css` defines the Mehregan palette, locally bundled Vazirmatn and tabular numerals.
- `tests/app.test.ts` checks root rendering and isolation of Pinia and query caches.

### Step 2.2 — Domain contracts

- `src/types/wbs.ts` defines the WBS tree, productivity, dependencies and resource prerequisites.
- `src/types/project.ts` covers unit types, locations, BOQ, execution modes, tasks, crew constraints and schedule baselines. Jalali date strings use year/month/day order.
- `src/types/dailyReport.ts` defines work orders, attendance, activity logs, media and ordered report approvals.
- `src/types/warehouse.ts` covers inventory, unit and task allocations, procurement, alerts and variance reviews.
- `src/types/statement.ts` tracks virtual, as-built and final approved contractor statements.
- `src/types/rbac.ts` defines the eight roles, users, permissions, membership, presence and modular backup/restore.
- `tests/contracts.test.ts` checks Persian labels with Vitest and domain constraints with `vue-tsc`. Runtime business rules remain in Step 2.3.

### Step 2.3 — Pure domain engines

- `src/engines/scheduler.ts` and `src/engines/__tests__/scheduler.test.ts` cover BOQ expansion, crew continuity, manual tasks and links, CPM and crew proposals. CPM uses zero-based day offsets and exclusive finishes. Floors and units follow input order. Assignments are keyed by WBS ID and default to one crew with a capacity of one. Continuity matches contractor, crew and specialty, using the first base trade or activity name when specialty is omitted. The optimizer simulates critical paths and trims excess crews. It does not guarantee a globally minimal crew allocation.
- `src/engines/warehouseRules.ts` and `src/engines/__tests__/warehouseRules.test.ts` cover cumulative checkout limits, resource and stock alerts, and per-task, per-unit material audits. Pass posted history and the current log separately. Date bounds are inclusive. Variance equals issued minus reported as a percentage of issued, with a null percentage for zero issuance. The caller supplies the waste limit.
- `src/engines/billing.ts` and `src/engines/__tests__/billing.test.ts` cover ordered signatures, completed logs, contract pricing, As-Built comparisons and final PM decisions. Approval timestamps include a time zone. Quantity variance is actual minus virtual. Each priced line rounds half up to whole Rials. Unpriced lines keep their volume and make the overall Rial total null. A separate subtotal covers priced lines.
- `src/types/project.ts` adds layout dependencies. `src/types/statement.ts` permits null amounts. `package.json` and `package-lock.json` add `decimal.js` for arithmetic and `jalaali-js` for Jalali date calculations.
- Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (56 engine tests, 60 total) and `npm run build`.

### Step 2.4 — Demo services and app state

- `src/services/seedData.ts`, `src/services/planning.ts` and `src/services/access.ts` seed برج مسکونی مهرگان ۲, 60 scheduled activities with crew continuity, procurement, reports, billing, users and access. The demo clock is fixed at 1405/1/26 to keep the 3A ceramic shortage exactly 15 days away. The header shows the current Tehran date.
- `src/services/mockDb.ts`, `src/services/index.ts` and `src/services/warehouse.ts` provide async snapshots, Vue Query composables, checkout checks, stock and shortage alerts, variance reviews and reset. The demo uses localStorage key `mehregan.demo.v1` with an in-memory fallback. Document URLs are mock references.
- `src/stores/auth.ts`, `src/stores/project.ts` and `src/stores/ui.ts` manage identity, permissions, project selection, navigation and toasts. Updated `src/types/rbac.ts` with optional presence status and dedicated dashboard and review permissions.

### Step 2.5 — Shared UI and app shell

- Created `src/components/ui/{BaseButton,BaseCard,StatusBadge,BaseModal,BaseDrawer,BaseInput,BaseSelect,BaseToggle,BaseTabs,DataTable,EmptyState}.vue`.
- Created `src/layouts/AppLayout.vue`, `src/layouts/components/{AppSidebar,AppHeader,DevRoleSwitcher}.vue` and `public/brand/fallback.svg`. Used only Stitch Screen 1 for shell proportions. The development switcher resets demo storage, refreshes queries and returns to the PM landing page.
- Created `src/router/index.ts`, `src/router/pages.ts` and `src/layouts/Placeholder.vue`. Updated `src/app.ts`, `src/App.vue` and `src/style.css`. All 11 screens use lazy placeholders. Feature content and dashboard widgets remain in Phase 3.
- Added `tests/demo.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (64 tests) and `npm run build`. Chromium checks covered desktop and mobile layouts, all eight role destinations, mobile navigation and demo reset.

### Step 3.1 — Settings, access, selective backup and profile

- Used Stitch Screen 10 and Screen 11 as visual references. Updated `src/router/index.ts` and `src/router/pages.ts` to lazy-load `src/views/SettingsView.vue` and `src/views/ProfileView.vue`. Other feature screens remain placeholders.
- Added `src/components/settings/{RbacMatrix,BackupRestore,UserAssignments,SystemModules}.vue`, `src/composables/{useAction,useRbac,useBackup}.ts` and `src/services/{permissions,seedAccess}.ts`. Updated `src/services/access.ts`, `src/types/rbac.ts`, `src/stores/auth.ts` and `src/components/ui/DataTable.vue`. Settings and administrative operations require the built-in `systemAdmin` role. Its settings grants are fixed. Built-in roles and workflow approval types remain protected. Custom roles use the `custom:` prefix. Disabled or inaccessible landing pages fall back to the profile.
- Added `src/types/backup.ts` and `src/services/{backup,backupSchema}.ts`. Updated `package.json` and `package-lock.json` for Zod validation. JSON backups include only the selected groups. The users and access group includes memberships, presence, preferences and module settings. Imports are previewed in memory. Confirmed restores replace only checked groups in a single write. The demo clock and snapshot history are excluded from exports.
- Updated `src/services/{mockDb,index,seedData,planning}.ts` and `src/app.ts`. Existing demo roles are migrated on load. The local database retains up to five snapshots, prunes older snapshots under storage pressure and rejects writes that cannot fit. Cache updates follow successful writes.
- Added `src/components/profile/{ProfileEditor,AccountPreferences,ColleaguesDirectory}.vue`, `src/components/ui/UserAvatar.vue`, `src/composables/{useProfile,useProjectPresence,useImageUpload}.ts`, `src/services/profile.ts` and `src/types/profile.ts`. Updated `src/stores/project.ts`, `src/layouts/AppLayout.vue` and `src/layouts/components/{AppHeader,AppSidebar,DevRoleSwitcher}.vue`. Canvas bounds are 256 × 256 for avatars and 400 × 256 for signatures. Presence syncs across same-origin tabs using BroadcastChannel with storage events as a fallback. Page activity is ephemeral. Sessions are demo records.
- Added `tests/{rbac,backup,profile}.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (80 tests) and `npm run build`. Chromium checks covered desktop and mobile layouts, permissions, custom roles, assignments, module toggles, image resizing, cross-tab presence, JSON export/import and isolated restore.

### Step 3.2 — Master WBS and productivity rates

- Used only Stitch Screen 4 (`node_17053722021870934533`) for layout and visual hierarchy. Updated `src/router/index.ts` to lazy-load `src/views/MasterWbsView.vue` at `/wbs`. Added `src/components/wbs/{WbsTree,ActivityInspector,ProductivityCard,DependencyCard,ResourceRulesCard,WbsNumber,WbsItemModal,WbsExcelModal,ResourceAlerts}.vue` and `src/utils/persian.ts`. The workspace uses the shared RTL UI kit and stacks the panels on smaller screens.
- Added `src/composables/{useMasterWbs,useWbsEditor,useWbsExcel}.ts`, `src/services/wbs.ts` and `src/engines/wbsRules.ts`. Tree selection prompts before discarding drafts. Vue Query mutations write items and links together. Save and import validate chapter membership, unique codes, crews, productivity, inventory units, lead times and the entire dependency graph. FS and SS are editable with signed integer lags. Existing FF links survive round trips. Project references prevent deletion and BOQ references protect measurement units.
- Updated `src/types/wbs.ts`, `src/services/{planning,mockDb,backup,backupSchema,index,permissions}.ts`, `src/engines/scheduler.ts` and its test fixture. Chapters carry disciplines. Activities persist specialties and applicable space types for Step 3.3. Per-unit consumption scales by BOQ quantity. Older totals retain their original meaning. The demo has examples for all four disciplines and keeps the existing 60 scheduled activities. Grants remain granular. Legacy `wbs.write` maps to create and update. The seeded PM can read and export. Project Control can update. Administrators can grant creation and deletion in Settings.
- Updated `src/services/warehouse.ts` and `src/layouts/components/AppHeader.vue` to display labor reminders for the PM and materials and tool reminders for Warehouse based on the active project, schedule and demo date. Updated `index.html` to use the existing brand icon.
- Added `src/utils/excel.ts` and `src/services/wbsExcel.ts` with lazy ExcelJS in `package.json` and `package-lock.json`. Export provides the four-sheet template for activities, crews, relations and resources. Import accepts up to 5 MB and 20,000 data rows per sheet. It previews changes before replacing the library in one transaction. Omitted entries require deletion permission. Stale previews and invalid files leave saved data intact.
- Added 17 tests in `tests/wbs.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (97 tests) and `npm run build`. Vite reports a size warning for the lazy ExcelJS chunk (926.50 kB, 255.69 kB gzip). Production Chromium checks at 1280 and 390 pixels covered granular access, role-specific alerts, Persian search, filtering, draft cancellation and discard, cycle prevention, CRUD, resource rules and reload. An exported .xlsx restored the edited activity immediately and after reload without a global Buffer or browser console errors. A corrupt file showed a Persian error.

### Step 3.3 — Project setup, BOQ and execution patterns

- Used only Stitch Screen 5 (`node_13041547410446037591`) for the stepper, type tabs, cards and sticky summary. Updated `src/router/index.ts` to lazy-load `src/views/ProjectWizardView.vue` at `/project`. Added `src/components/projectWizard/{WizardStepper,ProjectIdentityStep,UnitTypesEditor,FloorMatrix,BoqStep,BoqExcelModal,ExecutionStep,SchedulePreviewStep}.vue` and `src/components/ui/BaseNumber.vue`. Updated `src/components/ui/BaseInput.vue` for optional fields.
- Added `src/composables/{useProjectWizard,useProjectBoq,useBoqExcel,useProjectSchedule}.ts` and `src/engines/{projectWizard,boq}.ts`. Drafts are isolated in memory. Navigation, project and mode changes, and page unload warn about unsaved edits. Unit types can be copied with their numbered spaces and quantities. Totals use actual unit counts across all floors, including common areas.
- Added `src/services/boqExcel.ts` and extended `src/utils/excel.ts`. Lazy ExcelJS creates a Persian worksheet per type using selected WBS activities, their spaceTypes and measurement units. Hidden row keys identify the project, type, activity and spaces. The importer validates the workbook before preview. Confirming merges values into the draft. Blanks preserve values and explicit zero clears them.
- Updated `src/types/project.ts` and `src/engines/scheduler.ts`. Serial floors can overlap by a specified number of days across consecutive groups. Unit order follows the stored floor layout. Specialty crew counts, per-activity limits, total site capacity and the continuity toggle feed expansion and CPM. Capacity constraints use a deterministic allocation that does not guarantee the shortest possible schedule. Dates follow the existing day-offset model with a Jalali start, ISO anchor and inclusive displayed finish.
- Added `src/services/{projects,schedule}.ts`. Preview and publish share one schedule calculation. A single mock database transaction saves the project, BOQ, execution settings, creator membership, tasks, dependencies and dates. It rejects stale edits and removals that would break operational references. Existing progress, contractor assignments, manual tasks and manual links survive reconfiguration. The Gantt action opens the existing `/gantt` route for Step 3.4.
- Updated `src/services/{seedAccess,mockDb,backup,backupSchema,index,planning}.ts`, `src/stores/{auth,project}.ts` and `src/layouts/components/{AppSidebar,DevRoleSwitcher}.vue`. A one-time migration grants project read/create/update to systemAdmin, projectManager and projectControlManager. Later revocations persist. Readers can inspect and export. Successful publication refreshes Vue Query and activates the project. The active selection survives reload in the same tab.
- Added 21 tests in `tests/projectWizard.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (118 tests across 11 files, including the unchanged scheduler tests) and `npm run build`. Vite reports the existing lazy ExcelJS size warning (926.49 kB, 255.68 kB gzip). Chromium checks covered management and read-only access, restricted routes, all four steps at 1280 and 390 pixels, and a production run with a real downloaded .xlsx, malformed upload, populated re-upload, preview, publication, project switching, Gantt navigation, reconfiguration and reload without console errors.

### Step 3.4 — Interactive Gantt, critical path optimization and schedule publication

- Used only Stitch Screen 6 (`node_16174279545767752807`) for layout. Updated `src/router/index.ts` to lazy-load `src/views/GanttView.vue` at `/gantt`. Added `src/composables/useGantt.ts` and `src/components/gantt/{GanttToolbar,GanttTaskTable,InlineCrew,GanttTimeline,GanttDependencies,GanttTooltip,GanttPan,TaskInspector,DependencyEditor,OptimizerPanel}.vue`. Updated `src/components/ui/BaseNumber.vue` for signed Persian lag input.
- Added `src/engines/{gantt,ganttLayout}.ts`. The table and chart share visible floor, unit and activity rows and a vertical scroller. The Jalali header, SVG bars and FS/SS/FF arrows share one horizontal track. Filtering and collapsing omit links with hidden endpoints. Dates use the existing day offsets and inclusive displayed finishes. Manual starts set an earliest start. Fixed durations and completed tasks are excluded from crew increases.
- Updated `src/engines/scheduler.ts` and `src/types/project.ts` to retain manual overrides during wizard expansion and recalculate site capacity during optimization. The optimizer reports the best feasible duration it finds within task and site limits. Its deterministic search does not guarantee a global optimum. Preview is local to the workspace and clears on cancel or close.
- Updated `src/services/{schedule,projects,warehouse,index,seedAccess,mockDb,backupSchema}.ts`. Gantt writes check membership, grants and version in a transaction. The one-time migration adds create, update and delete only to Project Control's unchanged default grants. Publishing stores the latest baseline with its version, dates, activities, dependencies and approver. Later edits show تغییرات ابلاغ‌نشده and optional comparison bars. Warehouse alerts and `useOperationalSchedule()` use the issued dates with live progress, falling back to the existing schedule for projects without a baseline. This query is available for the upcoming supervisor and PM views. Existing project backups remain readable.
- Added 13 tests in `tests/gantt.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (131 tests across 12 files) and `npm run build`. Vite reports the existing lazy ExcelJS size warning (926.49 kB, 255.68 kB gzip). Production Chromium checks at 1366 and 390 pixels covered read-only access, all zoom levels, scrolling and SVG endpoint alignment, filtering, collapsing, optimizer preview, cancellation and apply, signed lag edits, cycle rejection, manual insertion and deletion, publishing, baseline comparison, reload and reissue.

### Step 3.5 — Warehouse dashboard and procurement board

- Used only Stitch Screen 3 (`node_18052149403236998645`) and Screen 8 (`node_12389187972251139339`) for layout. Added `src/views/{WarehouseView,ProcurementView}.vue` and lazy routes at `/warehouse` and `/purchases` in `src/router/index.ts`.
- Added `src/components/warehouse/{WarehouseKpis,AlertsCenter,InventoryTable,ItemHistoryDrawer,CheckInModal,CheckOutModal,MovementsLedger}.vue`. Material and tool alerts use operational schedule dates, the demo clock, current progress and issued quantities for each task. Projects without a baseline retain the wizard schedule. Minimum and zero stock alerts run independently. Matching open requests show their code and stage beside the prefilled purchase action.
- Added `src/components/procurement/{ProcurementKpis,PurchaseBoard,PurchaseCard,PurchaseTable,PurchaseRequestModal,PurchaseDetailDrawer}.vue`, `src/components/ui/MetricCard.vue` and `src/composables/{useWarehouse,useProcurement,useSupplyAction}.ts`. The board and compact table share search, stage details, delivery risk, Jalali dates and Rial estimates. Updated `src/components/ui/BaseTabs.vue`, `src/components/wbs/ResourceAlerts.vue` and `src/layouts/AppLayout.vue` for tab styling, scoped reminders and mobile notifications.
- Added `src/engines/procurementRules.ts` and `src/services/{supply,procurement}.ts`. Updated `src/types/warehouse.ts`, `src/engines/warehouseRules.ts` and `src/services/{warehouse,schedule,index}.ts`. Existing grants are unchanged. The Warehouse Keeper requests goods, the PM approves and refers, the assigned buyer records purchase and dispatch, and the Warehouse Keeper confirms physical receipt. Both screens call `receivePurchase()` for full delivery in one transaction. Each line gets one linked receipt and a stock increment. Retries return the same document IDs. Checkout records the location, task, recipient and stock deduction together for the Step 3.6 consumption check.
- Updated `src/services/{mockDb,planning,projects,seedData,backup,backupSchema}.ts`. Version 3 initializes the standard catalog at zero for projects missing an inventory. New wizard projects start the same way. Older records gain document codes and request defaults. Generic saves reject stock, movements and purchases. Reset and selective restore retain their own paths. Restore validates linked receipts. Successful changes refresh the warehouse, procurement and alerts queries.
- Added 17 tests in `tests/warehouseProcurement.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (148 tests across 13 files) and `npm run build`. Vite reports the existing lazy ExcelJS chunk size warning (926.49 kB). Chromium checks at 1366 and 390 pixels covered the Floor 3 ceramic alert, PM referral, buyer save and dispatch, receipt from each screen, standalone entry, over-issue prevention, checkout, filters, manual and low-stock requests, reload and reset. The role-switching run confirmed a single linked ceramic receipt and an unlocked 3A activity after both required materials were issued. The production preview also verified PM permissions, the table and the referral drawer.

### Step 3.6 — Site supervisor workspace, daily reporting and warehouse lock

- Used only Stitch Screen 2 (`node_10449444066944181759`) for layout and spacing. Added the lazy `/daily` route in `src/router/index.ts`, `src/views/SiteSupervisorView.vue` and `src/composables/useSiteSupervisor.ts`. The workspace opens on the demo date, prioritizes recorded work and the daily work order, and keeps upcoming activities searchable. It uses the issued schedule when available.
- Added `src/components/siteSupervisor/{DailyControlBar,DailyKpis,ActivityFilters,ActivityCard,MaterialBalance,ProgressDrawer,ProgressForm,ExtraActivityModal,LocationFields,ReportPhotos,DailyDetails,ReportSummary,ReportHistory}.vue`. The desktop side panel is available through the daily details tab on mobile. Reports include attendance, worker and contractor activities, warehouse documents, visits, meetings, obstacles and captioned photos. Updated `src/composables/useImageUpload.ts` to compress up to four site photos per report, each at most 960 × 960 pixels and 135,000 data URL characters.
- Added `src/engines/dailyReportRules.ts` and `src/services/dailyReports.ts`. Updated `src/types/dailyReport.ts`, `src/engines/warehouseRules.ts` and `src/services/{supply,warehouse,index}.ts`. Cards, forms and transactional validation use cumulative OUT quantities through the working date for the exact project, floor, unit and activity. Submitted and approved consumption counts against the balance. Drafts and returned reports remain editable. Missing or insufficient checkout blocks completion and submission. A backdated entry must also preserve sufficient stock for later posted work.
- Updated `src/components/warehouse/CheckOutModal.vue`. Save an unplanned activity as a draft to make its own allocation available in Warehouse. An early start selected from the upcoming schedule keeps its original task ID. Neither action modifies the Gantt. Submission records the supervisor signature and enters `submitted` for Step 3.7. The executive and Project Control reviews and official Gantt update remain in Step 3.7.
- Added `src/services/reportMigration.ts` and updated `src/services/{mockDb,seedData,seedAccess,backup,backupSchema}.ts`. Version 4 adds `dailyReports.update` only to unchanged default supervisor grants and resolves older owner and floor links. Project membership, module access, report ownership, revision and stage are checked on writes. Generic report and work order writes are blocked. Reset and selective restore keep their dedicated transaction paths.
- Added 15 tests in `tests/siteSupervisor.test.ts` and updated the expected database version in `tests/warehouseProcurement.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (163 tests across 14 files) and `npm run build`. Vite reports the existing lazy ExcelJS size warning (926.49 kB).
- Chromium at 1440 and 390 pixels verified the 3A کناف‌کاری lock, a five-panel checkout in a second tab at `/warehouse`, the insufficient quantity warning for six panels, and immediate unlocking for five without reloading. Checks included photo compression and removal, draft reload, extra work, submission, history and PM read-only access. A 360-pixel run verified early departure and issue recording, an earlier checkout for a later working day, and revision and resubmission using a returned-report fixture. The production preview verified read-only history at both primary widths.

### Step 3.7 — Three-stage approval queue and material variance audit

- Used only Stitch Screen 7 (`node_834791599986852161`) as layout and visual reference. Added lazy `/reviews` route in `src/router/index.ts`, `src/views/ApprovalsVarianceView.vue`, and `src/composables/useApprovalsVariance.ts`.
- Added modular sub-components under `src/components/approvals/`: `{ReviewToolbar,ReportQueue,ReportPanel,ReportDrawer,ApprovalTimeline,ReviewActions,VarianceTable,VarianceDecisionModal}.vue` (all under 110 lines, strict RTL logical properties, tabular Persian numerals).
- Added `src/engines/approvalRules.ts`, `src/services/approvals.ts`, and `src/services/statements.ts`, and extended `src/services/{warehouse,schedule,dailyReports,mockDb,backupSchema,backup,index,seedAccess,seedData}.ts`, `src/engines/{billing,dailyReportRules,warehouseRules}.ts`, and `src/types/{dailyReport,project,statement,warehouse,backup}.ts`.
- Enforced strict RBAC separation of duties (`executiveManager` Stage 2 field approval/return, `projectControlManager` Stage 3 final approval/return, `projectManager` variance decisions with read-only report oversight). Atomic `reviewTransaction()` applies Stage 3 final approval, updates live Gantt progress/completion (`appliedReportIds` idempotency without mutating the issued baseline), generates `billing.ts` virtual statements on completed contractor tasks, persists PM variance resolutions, and invalidates `dailyReports`, `gantt`, `operationalSchedule`, `reviews`, `variance`, `warehouse`, and `statements` queries.
- Added 14 tests in `tests/approvalsVariance.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (184 tests across 16 files), and `npm run build` (zero errors).
- Chromium E2E verification on `http://localhost:5173/` across desktop (`1440×900`) and mobile (`390×844`) verified `/login` auth flow, Executive Manager inspection drawer + Persian return validation + return-to-site round-trip on `/daily` + Stage 2 approval, Project Manager separation of duties + `in_progress` vs. `completed` discrepancy resolution + reload persistence, Project Control Stage 3 final approval reflected at 100% in `/gantt`, mobile drawer/card layouts with zero overflow, and logout/re-login with zero console errors.

### Step 3.8 — Virtual vs. actual contractor billing, material deductions and final reconciliation

- Used only Stitch Screen 9 (`node_4938466489262336185`) as layout and visual reference. Added lazy `/statements` route in `src/router/index.ts`, `src/views/StatementsView.vue`, and `src/composables/useStatements.ts`.
- Added modular sub-components under `src/components/statements/`: `{StatementToolbar,StatementKpis,ReconciliationTable,DeductionsPanel,AsBuiltDrawer,FinalizationBar,FinalizeModal}.vue` (all under 250 lines, strict RTL logical properties, Mehregan tokens, and tabular Persian numerals) and `faRial()` in `src/utils/persian.ts`.
- Extended `src/types/statement.ts` (`StatementDeduction`, As-Built measurement metadata, finalization audit fields, optimistic `revision`) and `src/engines/billing.ts` (`lineVariance`, `selectedStatementAmount`, `statementStage`, `computeStatementMetrics` with exact signed `decimal.js` Net Payable and `isContractorDebtor` flag without silent clamping).
- Extended `src/services/statements.ts` (`openStatements`, `recordAsBuilt`, `upsertStatementDeduction`, `finalizeStatements`) with atomic `reviewTransaction()` locking, single-use deduction locking to prevent double-deduction, unpriced Step 3.7 deduction warnings in `FinalizeModal.vue`, and immutable Step 3.7 `varianceDecisions` preservation. Added `src/services/statementExcel.ts` reusing lazy `ExcelJS` (`src/utils/excel.ts`) to export a 3-sheet RTL Persian `.xlsx` reconciliation report (`خلاصه صورت‌وضعیت`, `تطابق ردیف‌ها`, `کسورات مغایرت مصالح`).
- Upgraded `src/services/{mockDb,seedData,seedAccess,backup,backupSchema,index}.ts` and `src/types/backup.ts` to `setupVersion: 7` with one-time `migrateStatementGrants()` adding `statements.read` to unchanged default `projectControlManager` and `systemAdmin` roles while preserving strict RBAC separation of duties (`technicalOffice` As-Built/deduction prep vs. `projectManager` deduction confirmation & final lock vs. read-only inspection/export) and backward-compatible selective backup/restore and `resetDemoData()`.
- Added `tests/statements.test.ts` (6 tests) and updated `setupVersion: 7` expectations in `tests/{warehouseProcurement,approvalsVariance}.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (190 tests across 17 files), and `npm run build` (zero errors).
- Chromium E2E verification on `http://127.0.0.1:5173/` across desktop (`1440×900`) and mobile (`390×844`) verified `/reviews` → `/statements` hand-off (`کنترل پروژه` Stage 3 approval + read-only view, `مدیر پروژه` material-variance `deductFromStatement` + unpriced warning in `FinalizeModal`, `دفتر فنی` As-Built entry with live variance preview + deduction pricing, `مدیر پروژه` atomic finalization/lock + `.xlsx` export + reload persistence, and mobile stacked cards/drawer with zero console errors).

### Authentication, Login Screen & System Admin User Provisioning (`setupVersion: 6`)

- Used only Stitch Screen 12 (`node_14057831893813754632`, `screens/login/Login.html`) as layout and visual reference. Added standalone `/login` route in `src/router/index.ts`, `src/views/LoginView.vue`, and `src/components/login/{ArchitecturalBackground,ForcePasswordChangeCard,DevQuickLogin}.vue`.
- Added `src/utils/password.ts` (salted SHA-256 hashing with pure-JS fallback when `crypto.subtle` is unavailable, secure password generator, and clipboard helper with non-HTTPS fallback) and `src/services/auth.ts` (`login`, `logout`, `changePassword`, `requestPasswordReset`, session persistence).
- Extended `User` in `src/types/rbac.ts` (`username`, `passwordHash`, `passwordSalt`, `isActive`, `mustChangePassword`, `lastLoginAt`) and upgraded `src/services/{mockDb,seedAccess,backupSchema,backup}.ts` to `setupVersion: 6` with backward-compatible migration for legacy local databases and backups. Seeded demo accounts use deterministic usernames (`admin`, `pm`, `control`, `exec`, `supervisor`, `warehouse`, `procurement`, `technical`) and hashed initial password `Mehregan@1405`.
- Extended `src/services/access.ts` with admin-only `createUser`, `resetUserPassword`, and `setUserActive` enforcing anti-lockout protection (blocking self-deactivation or removing/deactivating the last active `systemAdmin`). Refactored `src/components/settings/UserAssignments.vue` and added `src/components/settings/{UserCreateDrawer,ResetPasswordModal,CredentialsSummaryModal}.vue`.
- Updated `src/stores/auth.ts`, `src/router/index.ts`, `src/layouts/AppLayout.vue`, `src/layouts/components/{AppSidebar,DevRoleSwitcher}.vue` for permission-aware post-login redirects, forced first-login password change, reactive session reconciliation on reset/deactivation, Vue Query cache invalidation, and clean logout.
- Added `tests/authProvisioning.test.ts` (7 tests) and updated `setupVersion` expectations in `tests/{warehouseProcurement,approvalsVariance}.test.ts`. Verification passed with `npx vue-tsc --noEmit`, `npx vitest run` (184 tests across 16 files), and `npm run build`.
- Chromium E2E verification on `http://localhost:5173/` confirmed clean-slate redirect to `/login`, System Admin login (`admin`), user creation (`a.sharifi`, `انباردار`, `mustChangePassword`), one-time credentials summary + 1-click copy, logout, forced first-login password change with prefilled current password and automatic navigation to `/warehouse`, RBAC enforcement, reload persistence, and zero console errors.

### CI/CD — GitHub Pages Deployment

- Updated `.github/workflows/ci.yml` with `pages: write` / `id-token: write` permissions, `VITE_BASE_PATH: /${{ github.event.repository.name }}/` build env, `dist/404.html` SPA fallback copy, `actions/upload-pages-artifact@v3`, and a `deploy` job using `actions/deploy-pages@v4` on `master`/`main` pushes and `workflow_dispatch` (skipped for pull requests).
- Updated `vite.config.ts` to read `base: process.env.VITE_BASE_PATH ?? '/'` so local dev keeps `/` while GitHub Pages serves cleanly from `/mehregan-web1/`.
- Updated `src/layouts/components/AppSidebar.vue` to resolve `brand/fallback.svg` via `import.meta.env.BASE_URL` instead of a root-relative path.

### Step 3.9 — Project Manager executive dashboard

- Reconciled the checklist with the existing `/dashboard` implementation in `src/views/DashboardView.vue`, `src/components/dashboard/`, `src/types/dashboard.ts`, `src/engines/dashboardMetrics.ts`, `src/services/dashboard.ts`, `src/composables/{useDashboard,useDashboardTarget}.ts` and `tests/dashboard.test.ts`.
- Verified that Stage 3 approval updates the open dashboard's weighted progress from ۱٫۴٪ to ۲٫۸٪. The statement scenario shows a ۱٬۰۰۰٬۰۰۰ ریال deduction and ۱۱۵٬۴۰۰٬۰۰۰ ریال project net payable. The Gantt and statement drill-down links open their corresponding workspaces.

## Phase 4 — End-to-end verification, production hardening and demo polish

- [x] **Playwright infrastructure.** Added `playwright.config.ts`, `basePath.ts`, `e2e/fixtures.ts` and `e2e/helpers/{auth,assertions,demo}.ts`. Updated `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore` and `vite.config.ts`. The E2E command builds and manages two previews, prefers a local Chromium browser, and shares the Vite base path. Fresh browser contexts isolate tests. Tab-local logins let operators work on the same demo database. Errors, console warnings, failed responses and requests outside the application base fail verification.
- [x] **Operational workflows.** Added `e2e/{auth-rbac-backup,warehouse-procurement,approval-billing-dashboard,responsive-rtl,demo}.spec.ts`. Covered eight roles, invalid login, selective JSON restore, procurement, the warehouse lock, return and resubmission, final approval, live Gantt progress, material deductions, Persian As-Built input, statement locking, three-sheet XLSX validation, WBS workbook import preview and dashboard updates. Verified RTL layout, mobile drawer navigation and page width at 1440×900 and 390×844.
- [x] **Inventory isolation and live updates.** The fixture clears gypsum-panel stock and the existing panel shipment in its own browser context. A single linked receipt adds 15 panels. The open supervisor form for unit 3A stays locked until checkout against the matching task. The seed data is unchanged. Updated `src/services/mockDb.ts` to listen for storage events alongside BroadcastChannel after a stale cross-tab referral surfaced during verification.
- [x] **Production and demo builds.** Added `src/demoSwitcher.ts`. Updated `src/layouts/AppLayout.vue`, `src/stores/auth.ts`, `src/services/auth.ts` and `src/views/ProjectWizardView.vue`. Production excludes both developer controls. The optional hosted switcher supports role changes, reload and logout. Quick login stays development-only. Local Vazirmatn, icons and `public/brand/fallback.svg` require no CDN.
- [x] **Bundle and UI polish.** Vite 8 uses Rolldown code splitting for Vue and lazy ExcelJS. The production XLSX adapter uses the bare ExcelJS modules with browser shims and excludes unused Node file, CSV and worksheet-protection paths. The size warning threshold is unchanged. Updated `src/components/gantt/GanttTimeline.vue` with accessible progress, and `src/components/statements/{AsBuiltDrawer,DeductionsPanel,ReconciliationTable,StatementToolbar}.vue`, `src/services/statements.ts` and `tests/statements.test.ts` for Persian numbers and validated Jalali date normalization.
- [x] **Runbook.** Created `README.md` with installation, demo roles, handoff steps, commands, build modes and Pages guidance.

### Phase 4 verification — 2026-12-24

| Gate | Result |
| --- | --- |
| `npx vue-tsc --noEmit` | Passed, zero errors |
| `npx vitest run` | 199 tests passed in 18 files |
| `npm run build` | Passed without Vite warnings. Entry JS 24.29 kB, Vue vendor 145.14 kB, lazy ExcelJS chunks 204.72 and 213.93 kB |
| `npm run test:e2e` | 17 passed at `/`, including the opt-in demo build |
| `VITE_BASE_PATH=/mehregan-web1/ npm run test:e2e` | 17 passed after a clean offline npm install with no prior build output. Both preview ports were released |

Chromium checks used the installed Google Chrome binary. No external asset requests, HTTP errors, uncaught runtime errors, browser console warnings or page-level overflow were observed in the tested flows. The Pages path was verified using local Vite preview. A clean npm install still reports upstream deprecations including `lucide-vue-next` and an npm notice about the `vue-demi` postinstall script.

## Phase 5 — Backend integration contract and pluggable transport

- [x] **5.1 Contract.** Created `docs/openapi.yaml` and `docs/BACKEND_CONTRACT.md`. The OpenAPI 3.1 document covers 87 operations on 78 paths with 157 named schemas. The guide maps operation IDs to membership, role, grant and ownership checks. It specifies cookie refresh, signed review transitions, atomic stock receipts, progress and billing, revision conflicts, replay safety, single-use deductions, selective restore, media, events and Persian errors. Public user and export schemas exclude credential verifiers.
- [x] **5.2 Client and configuration.** Created `.env.example`, `src/types/api.ts` and `src/services/{config,environment,apiClient}.ts`. Updated `vite.config.ts` to validate configuration at startup and build time. The fetch client keeps access tokens in memory, includes refresh cookies, shares concurrent refreshes and allows one replay with the same body, signal, key and revision. Login, recovery, refresh and logout bypass interception.
- [x] **5.3 Domain adapters.** Created `src/services/adapters/{contract,index}.ts`, `src/services/adapters/mock/index.ts` and `src/services/adapters/api/{account,index,operations,planning,routes,transport,wire}.ts`. The mock adapter delegates to the existing services. The HTTP adapter converts calendar dates and decimal values, maps authenticated workspace reads and submits individual transactional commands. Updated `src/services/{auth,index,mockDb,statements,warehouse}.ts`, `src/types/warehouse.ts`, `src/app.ts`, `src/router/index.ts`, `src/stores/auth.ts`, `src/demoSwitcher.ts` and the affected callers. API mode gates protected queries until session restoration or forced password change completes. Wizard loads, WBS imports, optimizer previews and Gantt saves support asynchronous results. Switching data source requires only environment configuration and a restart or rebuild.
- [x] **5.4 Live updates and media.** Created `src/services/{realtime,media}.ts` and updated `src/composables/{useImageUpload,useProjectPresence}.ts`. Mock mode keeps compressed Data URLs and cross-tab synchronization. API mode uploads compressed image Blobs, accepts HTTPS object URLs and uses project-scoped WebSocket events with exponential reconnect and polling fallback. Logout stops active transports.
- [x] **5.5 Tests.** Added `tests/{apiClient,apiAdapters,apiWire,openapi,media,realtime}.test.ts` and the `npm run test:contract` script. Updated `package.json` and `package-lock.json`. The only new dependency is the development-only YAML parser. Contract tests check operation and path agreement, all internal references, request and response conventions, authentication and concurrency headers.
- [x] **5.6 Handoff.** Updated `README.md` and this log. The repository remains frontend-only. Mock mode is the default for local demos and GitHub Pages.

### Phase 5 verification — 2026-12-24

| Gate | Result |
| --- | --- |
| `npx vue-tsc --noEmit` | Passed with zero errors |
| `npx vitest run` | 247 passed across 24 files, including all 199 Phase 4 tests and 48 new tests |
| `npm run test:contract` | 20 passed, 87 operations matched and 1,170 internal references resolved |
| `npm run build` | Passed with the default mock transport |
| `npm run test:e2e` | 17 passed at the root base path |
| `VITE_BASE_PATH=/mehregan-web1/ npm run test:e2e` | 17 passed on local Pages preview |

Additional checks validated the component schemas as JSON Schema 2020-12 and confirmed an API build fails when the required base URL is missing. A configured API build excluded seeded records, demo passwords and developer controls even with the optional switcher flag enabled. A Chromium smoke test using intercepted HTTP responses exercised forced password change, dashboard navigation, polling and session restoration after reload. Only the active project ID was persisted in that browser. Live server cookie enforcement, database transactions, object storage and a deployed WebSocket service still require verification against an independently implemented backend.

### LAN and secure-context compatibility — 2026-12-24

- Added `src/utils/crypto.ts`, `src/utils/clipboard.ts`, `src/utils/browser.ts` and `src/services/mediaUrl.ts`. Updated UUID callers, modal copy, image rendering, API cancellation, WebSocket defaults and both Vite proxies.
- Added `tests/browser.test.ts` and extended `tests/realtime.test.ts`. All 259 tests passed. Mock and API production builds passed.
- Chrome verified mock login on LAN HTTP and API login, refresh, WebSocket readiness, seeded signatures and avatar upload on localhost, LAN HTTP and local HTTPS with production server settings.

## Phase 6 — Space-driven planning

### Step 6.1 — Floor-type WBS matrix, Excel and unit overrides — 2026-12-26

- [x] **Model and migration.** Updated `src/types/{project,dailyReport}.ts`, `src/engines/projectWizard.ts` and `src/services/{mockDb,backup,backupSchema,projects,wbs,schedule}.ts`. Setup version 8 preserves legacy type, unit, space and task IDs, including mixed floors and the original 60 demo tasks. The snapshot envelope remains version 1. The existing `unitTypes` collection stores floor-type templates. Special floors use the same structure.
- [x] **Wizard.** Extended `src/components/projectWizard/{UnitTypesEditor,BoqStep,BoqExcelModal}.vue` and `src/composables/{useProjectWizard,useProjectBoq,useBoqExcel,useProjectSchedule}.ts`. Added `src/components/projectWizard/BoqExecutionPreview.vue`. Each space supports ordered custom names and independent WBS choices. Users can copy a type, duplicate a space or copy just the activity choices. The preview filters expanded rows, handles unit or same-type floor edits and resets, and keeps changes isolated until applied to the draft. Publication persists the draft and schedule together. The layout follows Stitch screen 5.
- [x] **Quantities and workbooks.** Added `src/engines/boqExpansion.ts` and extracted the existing synchronous digest into `src/utils/sha256.ts`. Updated `src/engines/{boq,scheduler}.ts`, `src/services/boqExcel.ts` and `src/utils/excel.ts`. The hidden `_meta` sheet binds each workbook to the project, selection hash and matrix revision. Blank preserves a template value, zero clears it and a positive reimport retains explicit overrides. A zero override suppresses only that task. Totals, durations and materials use the same effective quantities. Issued activities, reports, movements and manual links protect their references.
- [x] **Operational views.** Added `src/engines/taskLocations.ts` and `src/components/siteSupervisor/ExtraActivityFields.vue`. Gantt, warehouse, daily work, reviews and statements show available space names with legacy fallback. Floor, unit and space filter unplanned and early-start activities. A WBS-based extra retains its selected activity and its own task ID. Free-text entries remain supported.
- [x] **Contract.** Updated `docs/openapi.yaml`, `docs/BACKEND_CONTRACT.md`, `src/services/adapters/{contract,mock/index,api/planning,api/transport}.ts` and contract tests. The six setup and BOQ operations retain their paths. Preview requires `dryRun=true` and `If-Match`. Publication uses `If-Match` and `Idempotency-Key`. The mock database retains the last 64 keyed setup results outside backups. The guide defines the workbook format, decimal quantities and 409 cases.
- [x] **Component size.** Extracted `src/components/login/PasswordResetModal.vue` from `src/views/LoginView.vue` and verified recovery in the local demo. All Vue single-file components are below 250 lines.
- [x] **Regression coverage.** Added `tests/{boqExpansion,boqPersistence,spaceWorkflows}.test.ts` and `e2e/project-boq.spec.ts`. Extended `tests/{apiAdapters,apiWire,openapi}.test.ts` and updated existing migration expectations.

### Step 6.1 verification

The demo suites used `VITE_DATA_SOURCE=mock` explicitly because local development selects the API. Vitest ran with four workers after an initial parallel run timed out on the route test. That test passed in isolation and in the full rerun with the original timeout.

| Gate | Result |
| --- | --- |
| `npx vue-tsc --noEmit` | Passed with zero errors |
| `npx vitest run` | 288 passed in 28 files, including all 259 pre-step tests |
| `npm run test:contract` | 27 passed. All 87 operations matched, all 1,177 internal references resolved, and 160 schemas passed a separate JSON Schema 2020-12 check |
| `npm run build` | Passed in mock mode. A separate configured API production build passed and the output scan found no demo records, passwords or developer controls |
| `npm run test:e2e` | 19 passed at the root, including the original 17 scenarios |
| `VITE_BASE_PATH=/mehregan-web1/ npm run test:e2e` | 19 passed on local Pages preview |

Chromium exercised the wizard at 1440×900 and 390×844, including protected selections, both copy actions, real workbook download and upload, stale-template rejection, cancel, floor edits, reset, publication and reload. Four units at 12.5 with one override of 20 totaled 57.5. A mobile daily-report check verified dependent selection resets and persistence of an unplanned activity's WBS ID. All 60 demo task IDs matched the original floor, unit, space and activity combinations.

An API-mode Chromium check with intercepted HTTP responses verified a Persian 409, a successful dry run, the version and replay headers, decimal override serialization and storage isolation. Only the active project ID was stored in the browser. The backend implementation and live-server verification remain outside this frontend and contract step.

## Production phase 1 — private media and container builds (2026-12-29)

- Added `src/components/ui/MediaImage.vue` and `src/composables/useMediaSrc.ts`. Private media downloads use the existing authenticated API client. The component aborts stale requests and revokes temporary Blob URLs. Updated avatars, profile signatures, report photos, report summaries and approval previews.
- Added `tests/mediaSrc.test.ts` and `e2e/private-media.spec.ts`. The latter verifies a seeded signature, an uploaded avatar and anonymous denial against the live test API.
- Added `Dockerfile` and `.dockerignore` for static API-mode builds. The parent workspace contains the production Compose file, host Nginx configuration and deployment notes under `deploy/`.
- Local verification passed with 304 frontend unit tests, 174 backend tests and 22 browser scenarios in API mode (21 existing scenarios plus the private-media test run separately). Mock browser run passed 19 scenarios and skipped 3 API-only cases. Both Docker builds succeeded. The VPS was untouched.

### Brand logo update (2026-12-29)

- Replaced `public/brand/fallback.svg` with the official Mehregan Pars assets: `public/brand/logo.png` (full logo with Persian wordmark for `src/views/LoginView.vue`) and `public/brand/mark.png` (cropped square emblem for `src/layouts/components/AppSidebar.vue` and `index.html` favicon). Updated `README.md`.

### Smart BOQ sticky header row (2026-12-29)

- Froze the first (header) row during vertical scrolling across all tabular views and the Excel diff preview in `src/components/projectWizard/CatalogBoqStep.vue`, as well as the desktop matrix table in `src/components/projectWizard/BoqStep.vue`.

### Header logout placement (2026-12-29)

- Moved the `خروج از حساب` action from `src/layouts/components/AppSidebar.vue` into `src/layouts/components/AppHeader.vue` in place of the duplicate profile shortcut, keeping the profile card in the sidebar footer.
