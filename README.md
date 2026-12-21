# CleanCoimbatore

Module 1 is a browser demo of waste complaint reporting, automatic crew dispatch, supervisor oversight and collection. It uses fictional Coimbatore service areas and one shared set of records. Citizen and employee screens use a phone-width layout with bottom navigation. Admin screens adapt to a wider workspace. Map areas are placeholders. Use the street and stop lists for selection.

## Run locally

Use Node.js 22.12 or newer and npm. From the project folder, run:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173/`. Use `npm` instead of `npm.cmd` on macOS, Linux or Command Prompt. Tabs at the same address in the same browser share records, and each tab keeps its own demo sign-in.

For a production build, run `npm run build`. Deploy the contents of `dist/` with an HTML fallback to `index.html` for frontend routes.

| Role     | Fictional accounts                                          |
| -------- | ----------------------------------------------------------- |
| Citizen  | Meena (U-01) and Arun (U-02), both North                    |
| Employee | Ravi (U-03, North), Nila (U-04, South) and Dev (U-06, East) |
| Admin    | Priya (U-05, supervisor)                                    |

**Reset demo** is available from the selector, Profile and Admin Settings. Confirming it restores the original accounts and records and signs out the active account. The clock resets to **12 Oct 2026, 10:30 AM, Asia/Kolkata**. Recorded changes advance it by one minute. Settings also provides controls to advance time and exercise transient save failure, delayed loads, unavailable vehicles and unavailable demo location.

## Replay the Lotus Street demonstration

1. Reset the demo. Continue as Meena. Choose **Report missed pickup** for Lotus Street. Enter “The morning truck missed our street today”, keep 12 Oct 2026, review the draft and submit. Keep receipt **R-107**.
2. Switch to Ravi. The Lotus Street complaint is already listed under **Today’s tasks** for North crew and VAN-01. Start it, select **Complete**, and record “Cleared the waste at the street entrance.” Use the optional public completion note to publish those exact words, then review and confirm.
3. Switch to Meena and open **R-107**. It shows Resolved. Arun’s **R-101** refers to the same missed visit and also shows Resolved. Each resident has independent feedback and can open only their own receipt. Meena’s R-102 remains open.
4. Optionally switch to Priya after completion. Open **Complaints**, search for R-107 and check the single assignment in its history. No supervisor sign-in was needed to dispatch or complete the task.

The Lotus Street routine visit still shows Needs verification. Record its outcome separately from the complaint.

## Dispatch and oversight

- Submission creates a receipt immediately. The selected street determines the service area. Eligible crews are active and have an available worker and an available vehicle with positive capacity. The crew with the fewest open tasks wins. Ties use crew ID, then vehicle ID. One shared task is assigned to the crew.
- A missed-pickup match uses the same street and service date. For other categories, a clear match requires the same street, category, precise landmark and normalized description within 24 hours. An unclassified report cannot auto-link by text. A single clear match can reuse the existing incident. Possible or competing matches appear **Under review** for a supervisor.
- **Awaiting assignment** means no resources qualify. The queue lists the missing resource. Adding or restoring an eligible worker or vehicle retries waiting complaints in that area. Turning off the demo’s **No available vehicles** setting also retries pending work. A submitted form uses the same request ID across retries.
- Priya can review the crew, vehicle and reason in **Complaints**. **Revoke assignment** requires a reason and moves the complaint to **On hold**. Use **Release hold** to resume automatic dispatch or **Select replacement** to make a manual assignment. **Reassign work** on an active task retires the old task ID and records a reason in the assignment history.
- To try revocation while a crew member has a task open, sign in as Ravi and Priya in separate tabs at the same address. Revoke from Priya’s complaint page. Ravi’s task loses its work controls, and a stale submission is rejected against the latest shared record. Citizens see the public status and message. Admin reasons and staff notes are kept out of citizen receipts.

## Implementation checklist

| IDs     | Screens and interactions                                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| S01–S03 | Role selector and confirmed reset, demo sign-in, fictional citizen registration                                              |
| S04–S06 | Persona inbox and unread status, editable profile and session controls, missing and restricted routes                        |
| C01–C02 | Resident home and collection windows, three-step report with validation, photo preview, street selection, review and retry   |
| C03–C05 | Searchable report list, receipt and timeline with feedback, sample rewards and verified activity                             |
| E01–E02 | Today’s crew work and task filters, start/complete/block with private evidence and confirmed outcomes                        |
| E03–E05 | Ordered sample route, dated schedule and empty day, completed and blocked history                                            |
| A01–A03 | Overview counts and links, URL-backed complaint filters, schedule checks, review, linking, dispatch and blocked reassignment |
| A04–A06 | Collection monitoring and release for verification, employee forms, vehicle forms and active-resource checks                 |
| A07–A10 | Dated visits and booking validation, saved stop order, accessible analytics values, demo settings and scenarios              |

## Verification

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run test
npm.cmd run test:e2e
npm.cmd run build
```

On Windows the browser tests can use an installed Google Chrome at its standard path. Elsewhere run `npx playwright install chromium` first. Screenshots from the Lotus Street walkthrough are written under `test-results/`. Playwright starts the Vite dev server for the tests.

Lint, TypeScript, the production build, 10 unit tests and 11 Playwright tests passed. Coverage includes automatic dispatch without a supervisor session, stable crew selection, duplicate and ambiguous reports, staff and vehicle shortages, retry, revocation from another tab, stale completion rejection, reassignment, and release from hold.

| Spec test | Coverage                                                                                                                                 |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| T01       | Role changes, sign-out, deep links, forbidden records, Back and safe return                                                              |
| T02       | Trimmed description boundaries, future date, missing street, rejected type and size, valid photo preview and removal                     |
| T03       | Failed save, retry, double click, single receipt, refresh and expired preview                                                            |
| T04       | Automatic Lotus Street dispatch, single crew task, two resident receipts, independent feedback and R-102 kept open                       |
| T05       | Elapsed, recorded, upcoming, active and missing schedule states, including a disputed completed pickup kept open                         |
| T06       | Blocked-task history, admin alert, safe public update and reassignment                                                                   |
| T07       | Visit edit and overlap rejection, route save and reload, reorder reflected in the crew route and schedule reflected in the resident home |
| T08       | Counts and filtered rows, alerts marked read, fixture and account reset                                                                  |

The browser suite also checks keyboard focus containment and return, Escape, resource validation, malformed storage recovery, the tablet navigation drawer, and overflow at 320, 768 and 1440 CSS pixels. The short-viewport check simulates space lost to a phone keyboard. Native mobile keyboards and screen-reader behavior require testing on physical devices.

## Data and Module 2 boundary

- `src/app/` contains the router, layouts, session and Context store.
- `src/components/` provides shared controls, record layouts, dialogs, timelines and a shared map placeholder. Pages are in `src/features/`.
- `src/domain/` defines records, visibility rules, derived statuses and counts. `src/mocks/` creates the reset fixtures.
- `src/services/mock.ts` defines typed operations. The store supplies asynchronous reads and writes, applies each validated change to a copy of the current data, and publishes the new snapshot together with related events and alerts. Module 2 can replace this service with calls to an authenticated API that enforces the same rules on the server.
- Fictional records and file metadata are shared through `waste.ui.v1` in local storage. Tab sign-in uses session storage. The mock store reads the latest state before writing and uses Web Locks when available to serialize writes across tabs. Photo bytes are held in memory. Refresh retains the metadata and shows **Photo preview expired**. Unavailable browser storage uses a temporary session. Reset leaves unrelated storage keys intact.

Sign-in, suggestions, location, vehicle positions, routes, inbox updates and rewards use simulated records. The prototype has no production identity, backend, model, device location access, external notifications or rewards redemption. Use demo data and sample photos.
