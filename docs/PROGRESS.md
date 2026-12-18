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

## Phase 2: Foundation, Types & Pure Engines
- [x] Step 2.1: Scaffold Vue 3 + Vite + TypeScript + Tailwind RTL + Pinia + Vue Router + TanStack Query + Vitest + Design Tokens
- [x] Step 2.2: Strict TypeScript contracts in `src/types/` (`wbs`, `project`, `dailyReport`, `warehouse`, `statement`, `rbac`)
- [ ] Step 2.3: Pure engines + Vitest unit tests (`scheduler.ts`, `warehouseRules.ts`, `billing.ts`)
- [ ] Step 2.4: Mock service layer in `src/services/` with realistic Persian seed data
- [ ] Step 2.5: Shared UI Kit (`src/components/ui/`) + `AppLayout.vue` (referenced from Stitch Screen 1 via MCP) + Dev Role Switcher

## Phase 3: Feature Screens (1 Stitch Screen per Session)
- [ ] Step 3.1: Settings, RBAC & Selective Backup (Screen 10) + Profile & Presence (Screen 11)
- [ ] Step 3.2: Master WBS & Productivity Library (Screen 4)
- [ ] Step 3.3: Project Setup Wizard, Unit Types & Excel BOQ (Screen 5)
- [ ] Step 3.4: Interactive MSP-Style Gantt & CPM Optimizer (Screen 6)
- [ ] Step 3.5: Warehouse Dashboard (Screen 3) + Procurement Board (Screen 8)
- [ ] Step 3.6: Site Supervisor Daily Workspace & Warehouse Lock (Screen 2)
- [ ] Step 3.7: Approval Queue & Material Variance Audit (Screen 7)
- [ ] Step 3.8: Virtual vs. Actual Contractor Billing (Screen 9)
- [ ] Step 3.9: Project Manager Executive Dashboard (Screen 1)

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
