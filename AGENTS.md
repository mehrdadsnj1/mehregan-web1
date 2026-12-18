# Mehregan Web — Codex Agent Rules (Vue 3 + Stitch MCP)

## 1. Tech Stack & Strict Conventions
- **Framework:** Vue 3 (`<script setup lang="ts">`) + TypeScript (`strict: true`).
- **State & Data:** Pinia (Setup Stores), Vue Router 4, TanStack Vue Query.
- **Styling:** Tailwind CSS with strict RTL layout (`dir="rtl"`), logical properties (`ms-`, `me-`, `ps-`, `pe-`, `text-start`, `text-end`).
- **Testing:** Vitest for pure logic engines.
- **Code Style:** Clean, modular functions and composables. Avoid unnecessary OOP classes, over-engineering, and verbose inline comments. Keep each `.vue` SFC under ~250 lines by extracting sub-components or composables.

## 2. Visual Design System (Mehregan Brand)
- Canvas: `#F7F4EB` | Elevated Card: `#FFFFFF` (border `1px solid #E5DEC9`)
- Warm Surface: `#ECE4CE` | Primary: `#48684D` | Accent: `#B89658`
- Text Primary: `#1E2D20` | Text Muted: `#5E6B60`
- Semantic: Success `#2E7D5B` | Warning `#D4882A` | Danger `#C2413B`
- Logo assets live in `public/brand/`.
- Typography: Persian sans-serif (Vazirmatn) with `tabular-nums` for all numbers, dates, and quantities. No neon gradients.

## 3. Stitch MCP Rules (CRITICAL)
- Fetch **ONLY the single Stitch screen** required for the current task via Stitch MCP. Never dump all screens in one turn.
- NEVER copy-paste raw Stitch HTML verbatim into `.vue` files.
- Extract layout structure, spacing, and visual hierarchy from Stitch MCP, then compose the screen cleanly using `src/components/ui/`, `src/services/`, and `src/engines/`.
- Zero business logic inside `.vue` templates; all scheduling, warehouse lock rules, material variance, and billing math live in `src/engines/`.

## 4. Mandatory Execution Loop (Every Task)
1. Read `docs/PROGRESS.md` and ONLY the relevant section of `docs/SPEC.md`.
2. Present a short plan (files to create/edit + types/stores) and wait for confirmation before writing code.
3. Implement cleanly using `src/types/` and `src/components/ui/`.
4. Before finishing, run `npx vue-tsc --noEmit` and `npx vitest run` and fix all errors.
5. Update `docs/PROGRESS.md` with completed items and created file paths.
