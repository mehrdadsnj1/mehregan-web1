# Mehregan backend engineering guide

Implement [OpenAPI 3.1](openapi.yaml) at the configured API base. Paths below omit that prefix. This repository ships a browser client and a local demo. The server owns authorization, validation, time, identity, signatures, state transitions and atomic persistence. Use the operation IDs below to connect handlers to the frontend. The server must reject undocumented writable properties.

## Sessions and isolation

- Serve over HTTPS. Login accepts a username, phone or email (normalize digits and case), password and remember flag. Return only a short-lived access token. The client holds it in memory. Set a rotating opaque cookie e.g. `Set-Cookie: mehregan_refresh=…; Path=/api/v1/auth; HttpOnly; Secure; SameSite=Lax`. Match Path to the deployment, omit Domain, and omit persistent expiry unless remember is true. Set `Cache-Control: no-store`. Never include tokens, passwords or sensitive payloads in logs.
- Validate Origin on cookie-authenticated requests, including login, refresh and logout. Allow credentialed CORS only for the explicit frontend origin, including Authorization, Content-Type, If-Match and Idempotency-Key. Cross-site deployments require SameSite=None with Secure, strict origin checks and browser cookie support. Prefer a same-site deployment.
- On reload, exchange the cookie at `refresh`, then use `me` with the bearer token. Rotate refresh credentials atomically, prevent reuse, and account for requests from multiple tabs. The client shares one refresh per flight, ignores stale sessions, and retries a protected 401 once. Login, password reset requests, logout and refresh bypass interception. A failed refresh or second 401 ends the session. Revoke the session and expire the cookie at logout. Invalidate sessions on reset or deactivation.
- `requestPasswordReset` returns the same Persian acknowledgement regardless of account existence. Rate limit login and recovery. Store only server-generated password verifiers. Provisioning and admin password reset return handoff metadata only. The one-time password displayed to the admin comes from the original form. Never return credentials, hashes or salts in user, profile, directory, session or export data.
- `me` returns the current user, effective role and initial accessible project. Until the forced change completes allow only me, changePassword, refresh and logout. Verify the current password, require a different new password (at least six characters after trimming), clear the flag and return the updated user. A user with no project membership can still reach their profile.
- Demo credentials, developer role switching, the fixed demo clock, generic mock saves and browser snapshots are private to mock mode. Invalid configuration, server errors and disconnections cannot activate them in API mode.

## Endpoint authorization

Derive the actor from the session. Verify an active account, role assignment, project membership with that role, enabled modules and grants on every read and again inside each write transaction. Treat all identifiers, filters and foreign keys as untrusted. Resolve the effective role server-side. Never grant a workflow role just because a custom role has a matching permission. For business modules, every action also requires that module's `.read`. Scope global collections to authorized records across memberships. Project endpoints must resolve all nested IDs within the indicated project. Restrict signing and timestamps to the server.

| Operation IDs | Required access and behavior |
| --- | --- |
| login, requestPasswordReset | Public with throttling |
| refresh, logout | Valid refresh session, logout is safe to repeat |
| me, changePassword, listSessions, updateProfile, updatePreferences | Own account only. Profile updates allow only ProfileFields, null clears an image |
| users, members, roles, disabledModules, projects, today | Session bootstrap. Return self and the permitted project directory, assignments, role labels, own grants, module flags, authorized project summaries and Tehran working day. Only admins get full user management data. Redact personal fields and grants for other users. Omit restricted project details, using empty layout lists for shell-only access |
| permissions, createUser, resetUserPassword, setUserActive, createRole, saveRole, deleteRole, updateAssignments, setModuleEnabled | Built-in systemAdmin with active admin membership. Protect settings, users, rbac and backup grants. Never disable settings, remove built-in roles, delete assigned roles, allow self-deactivation or remove the last active administrator. Keep user roles, project roles and presence consistent |
| presence, updatePresence, pollEvents, WebSocket subscribe | Project members only, own status and page activity only. Restrict peers and invalidations by project |
| uploadMedia | Own avatar or signature. For photos require siteSupervisor with dailyReports.create or update. Recheck on attachment |
| wbs, links, exportWbs | wbs.read |
| saveWbsItem, deleteWbsItem | wbs.create for new items, wbs.update for existing, wbs.delete to remove |
| parseWbs, importWbs | wbs.read and diff-dependent create, delete, update grants. Require update for changed items, retained links or an import without creations |
| openSetup, newSetup, createProject, publishProject | projects.read for existing setup, projects.create for new setup and publication, projects.update for replacement. Creation uses the caller's existing project as authorization context |
| exportBoq, parseBoq | projects.read for template, projects.create or update for editable draft preview |
| catalogReleases, catalogTree, catalogNode, catalogGates, catalogLevels | wbs.read (or projects.read/create for release & tree browsing). Returns published catalog releases, 4-level WBS tree, node detail (RBS norm, V17 candidates, research evidences, REL links, gates), G01–G25 gates and 6 LBS levels |
| createCatalogProject | projects.create. Creates an empty `catalog_v2` project pinned to a published release (`v1.0` default) with revision 1 and creator membership |
| catalogSetup, previewCatalogSetup, exportCatalogBoq | projects.read. Read-only catalog workspace, dry-run schedule preview (`?dryRun=true`) and dynamic two-sheet RTL `boq.xlsx` download |
| saveCatalogSetup, publishCatalogSetup, previewCatalogBoq, updateCatalogGate | projects.update. Atomic draft save, schedule publication, multipart BOQ diff preview (`?dryRun=true`), and task gate checklist updates (`pending`, `approved`, `waived`, `not_applicable`) |
| tasks, schedule, dependencies, operationalSchedule, openGantt | gantt.read. Other modules may receive their own limited schedule projections |
| previewOptimization, saveGantt, publishSchedule | gantt.update for preview, optimization and edits, gantt.create or delete for manual tasks, gantt.approve for baseline issue |
| items, transactions, openWarehouse | warehouse.read. For WBS editors expose a limited inventory catalog for wbs.read with stock details redacted. Purchase links require procurement.read |
| resourceReminders | projectManager with wbs.read gets labor, warehouseKeeper with warehouse.read gets material and tool reminders. Others get an empty list |
| checkIn, checkOut | warehouse.update and validated allocation for checkout |
| purchases, openProcurement, createPurchase | procurement.read to view, procurement.create to request |
| referPurchase, saveOrder, receivePurchase | projectManager with procurement.approve refers to an eligible buyer. Only the assigned buyer with procurement.update can edit or dispatch. Receipt requires warehouse.update and procurement.read |
| workOrders, reports, openDailyReports, checkConsumption | dailyReports.read. Supervisors get their own work orders. Resolve task scope before checking consumption |
| saveDraft, submitReport | Owning siteSupervisor. dailyReports.create for new work or submission, dailyReports.update for any existing report, both for resubmission |
| openApprovals, reviewVariance, varianceDecisions | reviews.read, warehouse.read and dailyReports.read together. Exclude drafts from queue |
| reviewReport | Same three reads plus dailyReports.approve. executiveManager for submitted, projectControlManager for fieldApproved. No earlier signer can review the same chain |
| resolveVariance | Same three reads plus projectManager and reviews.approve. PM oversight does not confer stage approval |
| contractors, rates, statements, statementDeductions, openStatements, exportStatementsExcel | statements.read. Filter export IDs by project and access |
| recordAsBuilt, upsertStatementDeduction, finalizeStatements | technicalOffice with statements.update may measure and price deductions. projectManager with statements.approve may price deductions and alone may finalize |
| openDashboard | dashboard.read. Independently check gantt, warehouse, procurement, dailyReports and statements reads. Reviews require all three queue reads. Return null for inaccessible aggregates and omit their actions, events and totals. canSetup follows projects.read |
| listSnapshots, createSnapshot, exportSnapshot, importSnapshot, restoreSnapshot | Built-in systemAdmin as above, including the protected backup.read and backup.restore permissions |

## Consistency and replay

Use the required headers in the YAML. A revision is a nonnegative integer. A version is an opaque server-issued string safe inside a strong quoted ETag. Send e.g. `If-Match: "7"`. Validate body revisions against the header where both represent the same resource. For report creation omit the header. Require it for edits. Reject stale versions or incompatible workflow state with 409 and return the current revision in details. Do not silently overwrite or retry a conflict. Keep line revisions in batch bodies as well as a workspace version for all statements and deductions.

Each atomic command uses a unique Idempotency-Key, stable across transport replays. Authenticate and authorize first. Scope the key to principal, operation and resource, including project. Reserve it transactionally and compare a fingerprint of the logical body and preconditions. For multipart compare fields and file contents, ignoring boundaries and bearer headers. A repeated identical command returns the saved status and result before rechecking the now-stale revision. A different payload under the same key returns 409. Serialize concurrent attempts. Commit effects and replay result together, roll back on failure, and retain records at least through the supported retry window. Enforce domain uniqueness independently of key expiry. A 401 must occur before mutation. After an ambiguous network failure reconcile server state before starting a new user action.

### Planning and spreadsheets

- Validate WBS codes, parents, crew and resource rules, units, lead times and the entire dependency graph. Write an item and its links together. Preserve referenced activities and BOQ units. WBS import previews a four-sheet workbook and returns the normalized library, diff and version. Validate again on atomic replacement, including omitted items and changed links.
- Project setup returns draft, context and version. Preserve saved unit IDs, existing manual links, progress, assignments, protected tasks and the issued baseline. Validate floor modes, serial overlap, capacity and BOQ. Commit the project, creator membership, initial inventory, execution settings, tasks, dependencies and dates together. Include WBS and operational changes in the setup version.
- Apply day-offset CPM with exclusive finish offsets and inclusive displayed dates. Preserve FS, SS, existing FF and signed lags. Optimization preview has no side effects. Recompute on apply. Increment schedule revision on changes. Publishing snapshots activities, dates, links, duration, approver, revision and increasing baseline version. Use issued dates with live progress for operations, falling back to the wizard schedule before first issue.

### Space selections, BOQ and overrides

The existing `Project.unitTypes` collection stores the floor-type templates. A floor can contain multiple types. Ground, pilot, common areas and roof use the same structure. A `FloorTypeSpace` maps to a `UnitSpace` with a stable ID, display name and zero-based `sortOrder`. For each checked activity, the `SpaceActivitySelection` tuple `(floorTypeId, spaceId, wbsActivityId)` maps to the parent type ID, the space ID and one entry in `wbsItemIds`. Checkboxes select WBS activities only. The WBS `spaceTypes` list supplies suggestions. Keep selections even when a quantity is absent.

Store one positive `Project.boq` line per `(unitTypeId, spaceId, wbsItemId)`. Expand it once for each matching unit on each floor. Use `Project.boqOverrides` only for explicit exceptions, keyed by `(floorId, unitId, spaceId, wbsItemId)`. Each quantity is absolute, nonnegative and in the template unit. Zero suppresses this task. Removing the override restores inheritance. A floor edit applies the same edit to the matching units on that floor. Reject duplicates, dangling references and unit mismatches. Recalculate totals, durations and materials from effective rows. The task ID remains the compact JSON array `[projectId,floorId,unitId,spaceId,wbsItemId]`. Use `spaceName` for display. In daily and review workspaces return the selected activities per place, including those with no schedule row.

Keep task identity independent of display names. For Gantt, daily reporting and reviews, display a task's nonempty `spaceName` in preference to the current space label. Resolve older tasks through the floor, unit and space IDs and fall back to the available location parts. Include the space in warehouse allocation choices, movement targets, resource reminders and statement or deduction `placeLabel` values. Include it once. Resolve extra work from the originating report log if no scheduled task exists.

#### Workbook layout

Emit one visible RTL worksheet per type in array order. Prefix each name with its one-based Persian index and ` - `. Replace Excel's reserved sheet-name characters and apostrophes with spaces, trim, keep the first 24 characters of the type name and trim again. Use `تیپ` for an empty result. Freeze row 1. Its columns are `کد فعالیت`, `فعالیت`, `واحد`, one column per ordered space, and the hidden `شناسه الگو`. Render Persian digits in space labels and append the space number for numbers above one.

Include each WBS activity selected in at least one space exactly once in library order. Leave selected cells empty. Use `—` for unavailable cells and reject quantities in them. The hidden row key is the compact JSON array `[projectId,unitTypeId,wbsItemId,...spaceKeys]`, where each space key is its ID for a checked cell and JSON null otherwise. Validate sheet names, headers, complete row membership, unique row keys, activity codes, names and units. Import by key so sorting rows preserves identity.

#### Workbook identity and validation

For `selectionHash`, take the lowercase hexadecimal SHA-256 of the UTF-8 bytes of this compact JSON serialization. Preserve the array order of types and spaces. Sort activity IDs by UTF-16 code unit. Quantities, overrides and floor counts are excluded.

```js
JSON.stringify([project.id, project.unitTypes.map(t => [
  t.id, t.name, t.spaces.map((s, i) => [
    s.id, s.name, s.number, s.sortOrder ?? i, [...s.wbsItemIds].sort()
  ])
])])
```

For legacy projects use array indices for missing space order, default overrides to an empty list and initialize the hash and `matrixRevision` at revision 1. New projects stay at revision 1 through first publication. For existing projects derive a draft's revision from the saved matrix, adding one if its hash changes. Multiple edits in a draft cause at most one increment. Recompute both fields on the server. Keep the opaque setup version independent of the matrix revision.

1. `POST /projects/{projectId}/boq/template.xlsx` takes the unsaved JSON project. Return an RTL XLSX with the selected type-level inputs and a hidden `_meta` worksheet. Row 1 contains `projectId`, `selectionHash`, `matrixRevision` and row 2 contains their values. Use the draft's project ID even for a new project created under a different authorization context.
2. `POST /projects/{projectId}/boq/preview?dryRun=true` requires `If-Match` with the setup version and multipart fields `file` and `project` (the JSON draft). Require `dryRun=true`. Validate authorization, version, matrix, protected references, workbook identity, row keys, selected activities and units. Accept at most 5 MiB and 20,000 data rows per sheet. Reject formulas, negative values and invalid cells with 422 and a Persian sheet and row explanation. Return `BoqChange[]` without writing any state. A blank preserves the quantity, zero clears the template line and its overrides, and a positive input retains explicit overrides.
3. Only `POST` or `PUT /projects/{projectId}/setup` persists the edited templates and sparse overrides. Require `If-Match` and `Idempotency-Key` as above. Repeat all checks and expand server-side within the publication transaction. Export and preview do not need an idempotency key.

Return `ScheduleContext.protectedIds` for tasks and `protectedSpaceIds` as compact JSON string keys `[unitTypeId,spaceId]`. A space or activity referenced by an issued baseline, daily report or warehouse movement cannot be removed, unchecked or suppressed with a zero quantity. Derive protections from current records again during preview and publication. Keep the old project and schedule intact on failure.

For unplanned work chosen from a space's WBS list, persist `DailyTaskLog.wbsItemId` alongside the extra's distinct `taskId`. Verify that the activity is selected for the exact floor, unit and space and that its measurement unit matches. Take the title from the WBS on first save. Preserve the reference, location and title on edits. Keep the field absent on free-text extras, scheduled work and older logs. Include each referenced selection in `ScheduleContext.protectedSelections`, even when no quantity exists. Return `PROTECTED_ACTIVITY` if an edit would uncheck it.

| 409 Conflict code | Condition | Persian message |
| --- | --- | --- |
| `STALE_SETUP` | `If-Match` is stale | پروژه یا بانک فعالیت‌ها تغییر کرده است. اطلاعات را دوباره بارگیری کنید. |
| `STALE_BOQ_TEMPLATE` | Workbook identity or matrix metadata differs from the draft | شناسه الگوی متره قدیمی است. فضاها یا فعالیت‌های انتخابی تغییر کرده‌اند. الگوی جدید را دانلود کنید. |
| `PROTECTED_SPACE` | Removing a referenced space | این فضا در برنامه ابلاغ‌شده، گزارش روزانه یا اسناد انبار استفاده شده و قابل حذف نیست. |
| `PROTECTED_ACTIVITY` | Removing a referenced activity | این فعالیت در برنامه ابلاغ‌شده، گزارش روزانه یا اسناد انبار استفاده شده و قابل حذف نیست. |
| `IDEMPOTENCY_CONFLICT` | A publication key was reused with a different payload or precondition | کلید ثبت قبلاً برای درخواست دیگری استفاده شده است. |

### Catalog-driven projects (`catalog_v2`)

Projects created via `POST /projects/catalog-project` pin a published Master WBS + RBS release (default `v1.0`) and stay empty until explicit publication. Read-only catalog discovery uses `GET /catalog/releases`, `GET /catalog/releases/{version}/tree`, `GET /catalog/releases/{version}/nodes/{code}`, `GET /catalog/releases/{version}/gates` and `GET /catalog/releases/{version}/lbs-levels`.

- All 14 Persian catalog units are supported end-to-end: `مترمربع`, `مجموعه`, `مترطول`, `عدد`, `دستگاه`, `کیلوگرم`, `مترمکعب`, `مورد`, `نوبت`, `نقطه عطف`, `روز`, `لیتر`, `واحد`, `ماه`.
- Quantities and locked daily productivity rates remain exact decimal strings (up to 12 integer and 6 fractional digits, preserving trailing zeroes such as `99.10` and `199.000001`). Manual-duration and milestone activities keep `dailyRate: null`.
- `PUT /projects/{projectId}/catalog-setup`, `POST /projects/{projectId}/catalog-setup/publish` and `PATCH /projects/{projectId}/tasks/{taskId}/gates/{gateCode}` require both `Idempotency-Key` and a quoted numeric `If-Match` matching `setupRevision`. `POST /projects/catalog-project` requires `Idempotency-Key`.
- `POST /projects/{projectId}/catalog-setup/preview?dryRun=true` and `POST /projects/{projectId}/catalog-setup/boq/preview?dryRun=true` require `dryRun=true`, reserve no idempotency key and perform no writes. Preview returns dated `tasks`, `dependencies`, `gateCounts`, `unresolvedRelations` (`omitted` | `spatial` | `cycle` with Persian messages) and `summary`.
- `POST /projects/{projectId}/catalog-setup/boq.xlsx` exports an RTL workbook with `متره_نرخ_محور`, `مدت_دستی` and hidden `_meta` (`projectId`, `catalogReleaseVersion`, `selectionHash`). Uploading an outdated workbook returns `409 STALE_BOQ_TEMPLATE`.
- `PATCH /projects/{projectId}/tasks/{taskId}/gates/{gateCode}` updates a single `G01`–`G25` gate check (`pending`, `approved`, `waived`, `not_applicable` + optional `note`), records server actor and timestamp, and advances `setupRevision`. Zero-day milestones (`isMilestone: true`) consume zero days and no crew slot.

### Stock, reports and billing

- Lock the inventory row and record the movement, operator, document number, positive quantity in the stock unit and resulting balance atomically. Never allow negative stock. OUT requires recipient, project, floor, unit and task. Accept allocations for saved editable extra activities. Evaluate stock alerts independently of lead-time shortages.
- Purchase stages are requested → referred → sent → received. Saving commercial details alone stays referred. Dispatch requires vendor and invoice or tracking reference. Increment purchase revision on transitions and edits. The warehouse and procurement screens use the same receipt endpoint. Lock the request and all stock rows. Receive every line exactly once, persist linked IN document IDs and mark received in one commit. Repeats return the same IDs without adding stock.
- One report per project, supervisor and working day. Preserve returned history and increment revision for every transition. Only drafts and returned work are editable. A scheduled early start retains its task ID. A new extra task needs a unique identity, fixed location and justification. Never remove an extra with issued materials. Validate attendance, issues and photo locations. Derive referenced warehouse documents on the server.
- Enforce cumulative OUT through the working date by project, floor, unit, task and material against posted consumption, excluding the current entry once. Recheck later posted balances on backdating. Missing or insufficient allocations block completion and submission. Revalidate at approval.
- Submission signs Stage 1. Stage 2 signs fieldApproved. Stage 3 signs approved. Verify distinct signers and chronological timestamps. A return from either review stage requires a Persian explanation, archives the old chain, reviewer, revision and reason, clears active approvals and returns the report to its owner.
- Stage 3 commits signature, progress and virtual billing in one transaction. Reject duplicate appliedReportIds, conflicting pending completions and over-BOQ work. Preserve signed daily quantities. Use cumulative approved quantities for completed contractor tasks, including eligible extras. Never bill site labor or change issued baseline snapshots. Uniqueness is per project, contractor and task.
- Variance equals issued minus reported. Divide by issued for percent, null if zero. Keep in-progress rows pending. Positive waste up to 5% is allowable. Resolve completed discrepancies once per evidence version with a Persian explanation and immutable PM decision. No site labor deduction. Do not mutate historical decisions during billing.
- As-Built requires a nonnegative volume and sheet number or drawing reference. Deductions link to a deductFromStatement decision and are unique per decision. Bump workspace revision for any relevant measurement, deduction or statement change. Finalization requires distinct actual-stage lines of one contractor. Lock the workspace, lines and eligible confirmed deductions, validate each revision, choose virtual, actual or manual volume, and store PM signature, totals and lock IDs in one commit. Apply each matching unlocked deduction once. Preserve unpriced decisions as warnings. Reject all edits of final lines and locked deductions. Export the three sheets for summary, reconciliation and deductions.
- Invalidate only after commit. Include warehouse, procurement, warehouseAlerts and dailyReports for stock changes. For review effects include dailyReports, gantt, operationalSchedule, reviews, variance, warehouse, statements and dashboard. Refresh dashboard for all contributing changes. Recompute authorized aggregates from one consistent snapshot.

## Wire values and failures

Use ISO Gregorian YYYY-MM-DD working dates without timezone conversion, even for the legacy finalizedAtJalali property. The client converts them to and from Jalali. Use offset-bearing ISO timestamps for signatures and audit events, HH:mm for site times and epoch milliseconds for dashboard sort keys. Send quantities, rates and percentages as canonical decimal strings. The adapter rejects values that cannot round-trip to the existing client precision. Use decimal arithmetic on the server. Round each priced line half up to whole Rials. Keep amounts as safe JSON integers, preserve null for unknown pricing and allow negative net payables.

Return `{ code, message, fieldErrors?, details? }` for errors. Use a stable machine code and a display-safe Persian message. Field values are a string or list of strings. Never expose stack traces.

| HTTP | Meaning | Example message |
| --- | --- | --- |
| 400 | Malformed request or headers | درخواست معتبر نیست. |
| 401 | Missing or expired session | نشست کاربری منقضی شده است. |
| 403 | Access, membership or signing denied | مجوز این عملیات را ندارید. |
| 404 | Resource unavailable in scope | رکورد یافت نشد. |
| 409 | Revision, state, lock or key conflict | اطلاعات تغییر کرده است. دوباره بررسی کنید. |
| 422 | Validation or business rule | مقدار خروج از موجودی بیشتر است. |
| 429 | Rate limited, include Retry-After | کمی بعد دوباره تلاش کنید. |
| 5xx | Server failure | انجام درخواست ممکن نیست. |

## Backup and restore

Keep the snapshot envelope at `version: 1`. Record `setupVersion: 8` for current data. Accept older snapshots with an absent or lower setup version and normalize selected projects as described above. Preserve the matrix, template quantities, sparse overrides and task identities across restore.

List and preview return metadata. Preview binds a validated temporary snapshot ID to its uploader. Export accepts a stored or preview ID. Use the exact six domain groups and key allowlists in src/types/backup.ts. Exclude the clock, snapshot history, credentials and transient page activity. Users retain server-side credentials by ID, with recovery required for new identities. Reject duplicate keys, invalid references, inconsistent receipts, invalid signatures and snapshots above 5 MB on import. Revalidate authorization, selected groups, linked records, role integrity and active admin access on restore. Replace only selected groups in one transaction and invalidate affected sessions and queries.

## Media

`POST /media` accepts multipart parts `kind` and `file`, a bearer token and an `Idempotency-Key`. A successful upload returns the same stable `url` on replay. Production requires HTTPS. Development and test return `/api/v1/media/<id>`, resolved against the API origin for display. The browser accepts PNG, JPEG or WebP input up to 10 MiB. It resizes without upscaling and sends only the compressed WebP or PNG Blob. The client preserves the demo's 135,000-character encoded limit including the Data URL prefix. Enforce the equivalent byte limit and validate the actual image format, decoded dimensions and contents server-side.

| Kind | Maximum dimensions | Binding |
| --- | --- | --- |
| `avatarUrl` | 256 × 256 | Own profile |
| `signatureUrl` | 400 × 256 | Own signature |
| `sitePhoto` | 960 × 960 | Authorized report, at most four photos |

Associate pending objects with the authenticated uploader. Check ownership, purpose and project authorization when binding an upload to a record. Retain immutable references for signed records. Expire unbound objects, including aborted drafts. Use access-controlled URLs suitable for image elements and keep credentials out of object paths. A failed upload must leave the existing references intact.

## Project events

The default socket endpoint appends `/events` to the API base and uses WSS for HTTPS. Set `VITE_WS_URL` only to override it with a trusted endpoint. Validate the browser Origin and require the first JSON frame to contain `{"type":"subscribe","projectId":"p","accessToken":"…","activity":"انبار"}`. Keep tokens out of URLs and logs. Derive the actor from the access token, check current project membership and authorize event visibility. An empty activity suppresses publication. Page activity is ephemeral and excluded from backup state.

| Server frame | Behavior |
| --- | --- |
| `{"type":"ready","projectId":"p","activities":[{"userId":"u","activity":"انبار"}]}` | Replace peers and reconcile active queries after connection or reconnect. |
| `{"type":"activity","projectId":"p","userId":"u","activity":""}` | Update a peer label. An empty label clears it. |
| `{"type":"invalidate","projectId":"p","keys":["presence","users"]}` | Invalidate the affected Vue Query domains. Include all dependent domains of each committed change. |

Send frames only after commit. Recheck grants on changes, revoke streams on logout or membership removal, and close expired connections. Use transport ping/pong to detect dead peers. The client retries after 1, 2, 4, 8, 16 and then 30 seconds, resetting after `ready`. A connection silent for ten seconds during subscription enters fallback.

When WebSocket is unavailable or during a disconnect, the client posts `{"activity":"انبار"}` to `/projects/{projectId}/events/poll` immediately and then ten seconds after each response. This idempotent presence heartbeat returns `{"revision":"r1","activities":[]}`. Change the opaque revision whenever data or access visible to the caller changes, including presence status. A repeated heartbeat alone must leave it unchanged. The client reconciles queries on the first poll and on revision changes. Expire abandoned polling activity after missed heartbeats. Socket readiness, project changes and logout cancel outstanding polls.
