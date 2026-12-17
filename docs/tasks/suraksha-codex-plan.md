# Suraksha | EN2-52 build and review plan

**ENIGMA 2.0 | Civic Engagement Platform | Skill-Verified NGO, CSR & Disaster Volunteer Coordination Hub**

The demo should answer one question: can a CSR sponsor trace two reported service hours back to a qualified volunteer, a nearby project and an independent NGO sign-off? Build that chain for one flood-relief kit refurbishment shift. Use a second candidate who lives closer but lacks the required skill. The rejection makes the value of verification visible. The shift connects disaster response and circular reuse without turning the project into a routing optimizer.

## What the checkout supports today

Baseline: master at `300ad7b` ("Suraksha base from MILAN"), plus the concurrent working tree. React 18, Vite 5, React Router, TypeScript, Tailwind, browser storage and Supabase SQL. README still describes EN2-05 and family reunification. Change the submission narrative before judging. This review used the local checkout and tests. Browser behavior and a deployed database still need independent verification.

| Area and source | Observed behavior | EN2-52 use and boundary |
|---|---|---|
| Routes and screens, `src/App.tsx`, `src/pages/`, `src/components/layout/` | Public landing, login, signup, case list, detail and status. Guarded dashboard, missing/found/hospital intake, voice intake, review and dossier. Shared form steps, candidate cards and side-by-side evidence review. | Reuse navigation, evidence comparison and approval states. A volunteer, project, shift and attendance event need distinct IDs and records. Current public case routes are unsuitable for volunteer evidence. |
| `src/lib/matching.ts`, `similarity.ts`, `ReviewPage.tsx`, `DossierPage.tsx` | Real deterministic ranking and per-field explanations. Review builds missing/found pairs in the browser. Location uses text similarity. Unknown fields can drop out of the score denominator. | Keep explanation, completeness and sorting patterns. Handle mandatory verified skills, availability, safety and distance as eligibility tests before ranking. Never let missing evidence improve eligibility. Drop physical and medical traits from the volunteer model. |
| `AuthContext.tsx`, `ProtectedRoute.tsx`, `permissions.ts`, `supabase/{schema,rls-policies,triggers,rpc-functions}.sql` | Real Supabase auth paths, demo personas, seven legacy roles and client-side permission/masking logic. SQL defines cases, reports, candidate matches, actions and history. Existing VOLUNTEER has limited permissions. No CSR role or project membership model. | Keep auth and permission tests. Add scoped NGO verifier/coordinator and CSR sponsor membership, use VOLUNTEER for own assignments, ADMIN for NGO approval. Check permissions in the database on every transition. |
| `src/services/caseService.ts`, report pages, `src/lib/offline-sync.ts`, `OfflineSyncBanner.tsx` | Intake saves locally first, uses a local ID and returns success even if the RPC fails. Dashboard/list read local cases. Queue persists to localStorage and has a manual flush banner. Normal intake does not call enqueue; the reconnect initializer has no app caller. Flush does not pass the local event ID to the server. | Reuse the queue adapter and banner for field drafts. Distinguish "saved on this device", "received" and "approved". Bind drafts to the account and project, add a stable event ID and require a server receipt. Offline claims stay pending until reviewed. |
| `src/lib/anti-trafficking.ts`, `SideBySideCompare.tsx`, `src/lib/dossier.ts` | Real age and proof checks in code. Unknown age is not classified as a minor. A browser-generated FNV-style token and timestamp are not evidence of independent certification. Review decisions update local case status and discard the supplied reason. | Carry over the age gate and human review pattern. Unknown age, minors and expired credentials block hazardous deployment. Allow only explicitly approved, supervised low-risk work for minors. Record actor, reason and decision on the server. |
| `VoiceIntakePage.tsx`, `VoiceInputPanel.tsx`, `VoiceIntakeModal.tsx`, `voice-parser.ts`, `src/i18n/` | Dedicated intake uses browser speech recognition when available and editable rule-based parsing. The modal also has a simulated sample path. English/Hindi dictionaries, DOM translation and transliteration exist. Current parser extracts survivor fields. | Reuse capture, paste, edit and language switching for task, site, quantity and unit. Read back and confirm a draft before posting. Never infer a verified skill or award hours from a transcript. Add explicit EN/HI strings for consent and approval. |

**Fixtures and presentation risk.** Four initial cases in `caseService.ts`, preset reports in `src/data/demoPresets.ts`, demo logins and canned transcripts are synthetic. Landing reconciliation graphics are conceptual. The dossier can select a demo pair when opened without IDs. A calculated score on a fixture is a real calculation on sample inputs. No volunteer attendance, sponsor portal, completed service hours, measured CO2 savings or independently verified field outcomes were demonstrated by the legacy suites.

**Diff review.** The concurrent diff changes branding, demo addresses, storage keys, styling and test expectations. Previously saved MILAN queues and profiles can disappear from view after the key change. Rehearse with a fresh synthetic profile; migrate legitimate pending records before any rollout. Auth has a fallback Supabase URL and publishable key: missing environment variables can still select a remote project. Make simulation explicitly local. Bind live writes only to an identified demo backend. Check the login hints, README and example IDs together.

**Baseline checks.** Local TypeScript `tsc --noEmit`, `npm test` (matching, innovations, i18n, RBAC), `npm run lint` and `npm run build` passed on the inspected working tree. Lint reported React warnings. The main production JS chunk was about 730 kB before gzip and triggered Vite's size warning. Build output went to a temporary folder. Tests exercise helpers, fixtures and client permissions; they do not establish database authorization, live attendance, offline replay, microphone support or browser usability.

## Feature ranking

Scores are planning judgments on a 1-5 scale; 5 is strongest. Order reflects EN2-52 fit and demo payoff under Innovation 30, Technical 30, Design 20, Impact 15 and Presentation 5. Hours estimate one builder's incremental effort on shared foundations, excluding deploy and rehearsal. Build dependencies in the schedule below.

| Rank | Idea and smallest convincing proof | Innovation | Technical | Design | Impact | Hours |
|---:|---|---:|---:|---:|---:|---:|
| 1 | Geo-fenced matching: eligible volunteer outranks closer unqualified candidate; explain exclusion | 5 | 5 | 4 | 5 | 1-2 |
| 2 | Skill verification: NGO reviewer checks evidence, records issuer/expiry; revocation removes eligibility | 4 | 4 | 4 | 5 | 1-2 |
| 3 | Verified hours: paired events become credit only after independent approval; retry credits once | 4 | 5 | 4 | 5 | 1.5-2.5 |
| 4 | QR check-in/out: expiring site challenge bound to the assignment and event type | 4 | 4 | 5 | 4 | 1-2 |
| 5 | CSR portal: sponsor sees funded projects, verified totals and an evidence reference per claim | 3 | 4 | 4 | 5 | 0.75-1.5 |
| 6 | Impact metrics: approved hours plus one confirmed output, such as kits returned to use | 4 | 4 | 4 | 5 | 0.5-1 |
| 7 | NGO dashboard: publish need, review shortlist and resolve one attendance exception | 3 | 3 | 4 | 5 | 0.75-1.5 |
| 8 | Disaster deployment: urgent bounded shift with capacity, safe eligibility and explicit acceptance | 4 | 3 | 4 | 4 | 0.5-1 |
| 9 | Local matching carbon estimate: compare declared travel scenarios for a completed assignment | 4 | 2 | 3 | 3 | 0.5-1 |
| 10 | Certificate: revocable service receipt referencing an approved ledger entry | 2 | 2 | 3 | 2 | 0.5-1 |

## Roles, screens and data contract for Antigravity

| Role | Screen sequence | Scope and acceptance |
|---|---|---|
| Admin/reviewer | NGO onboarding queue > evidence review > approve or suspend | Separate applicant and approver. Suspension blocks new postings. Record who decided and why. |
| NGO | Own projects > publish shift > skill evidence/shortlist > assign > attendance review | Approved org only. Show required skill, expiry, distance, available seats and eligibility reason. Coordinator cannot approve their own service. |
| Volunteer | Profile and evidence > nearby eligible shifts > accept > site check-in/out > own hours | Explicit location consent at the point of use. Explain refusal and pending states in both languages. Manual review available if GPS/camera is unavailable. |
| CSR | Sponsored projects > project impact > redacted evidence receipt/export | One sponsor can see only its funded projects. Totals and drill-down use the same approved records. Hide identity documents, individual location and private notes. |

**Proposed architecture.** Keep the Vite client and Supabase Auth/Postgres. Extend the service layer with typed project and attendance operations. Use server-side RPC transactions, row-level security and private evidence storage. Keep demo accounts and synthetic coordinates in an isolated fixture adapter. Antigravity owns screens and integration. Codex reviews contracts, diffs, security and CI. A separate reviewer signs off on each working feature.

1. Admin verifies an organization. NGO creates a project, sponsor membership and shift with site coordinates, service radius, shift hours, capacity and required skills. Volunteer submits evidence. Reviewer creates a credential with skill, verifier, expiry and status.
2. On the server, filter by project scope, credential validity, safety, availability and open capacity. Use a coarse area for discovery, then radial distance to the site for the shortlist. Rank eligible candidates by distance with a stable tie-break. Return reasons for each decision. Transactionally reserve the slot when accepted.
3. At arrival and departure, submit assignment ID, event ID, event type, site challenge, timestamp and location accuracy. Online validation checks membership, shift window, one-use claim and fence. Treat ambiguous boundary readings as exceptions. The server records authoritative time. Offline drafts retain device times separately and always need corroboration.
4. Pair one accepted arrival with one departure. Reject reversed times, overlaps and out-of-window durations or route them to review. Enforce unique event and approval keys. Independent NGO approval writes one service entry in minutes. Corrections reverse the original with an audit reference. Record kit counts separately with unit, project, reporting period and NGO sign-off.
5. CSR sums approved minutes / 60 and confirmed kit counts for its project. An offline retry or rejected event changes neither total. Show a receipt with project, period, decision and provenance. Keep precise attendance coordinates out of sponsor exports.

## Build order and cut line

Working schedule for 17 December, IST; final judging time is unspecified. Times assume a builder and a reviewer working in parallel. Protect the midnight proof if individual estimates slip.

| Time | Antigravity deliverable | Codex or independent review gate |
|---|---|---|
| 18:15-19:00 | Agree schema, role matrix and fixtures: one sponsor, approved NGO, supervisor, two volunteers, one shift. Set up isolated demo mode. | Confirm correct EN2-52 copy, backend target and separation of approver from volunteer. |
| 19:00-20:15 | Minimum project posting plus one credential review. Add org membership and a restricted shift. | Expired skill, pending NGO, wrong sponsor and unsafe/unknown-age assignment are denied on the server. |
| 20:15-21:15 | Volunteer shortlist, distance reason, eligibility and assignment acceptance. | Closest unqualified candidate excluded; denied location has a usable fallback; capacity cannot be oversubscribed. |
| 21:15-22:30 | Check-in/out and verified-hours ledger. Start with a site-issued short code; QR encodes the same challenge. | Replayed claim, second checkout and self-approval give zero extra minutes. Show approval after refresh. |
| 22:30-23:15 | Wire offline draft/receipt to the field workflow. Add one NGO output and a sponsor summary. | Disconnect, reconnect, retry twice, approve once. Compare sponsor screen with the service entry. |
| 23:15-00:00 | Freeze features. Run gates, rehearse in two sessions, record fallback, fix blockers. | Show one complete journey from approved skill to sponsor receipt. Mark any simulated input explicitly. |
| After midnight to final | Fix failing gates, rehearse Hindi and phone layout; if time remains, add the carbon scenario or a printable receipt. Freeze 45 min before judging. | Review each diff against its task brief. Commit working slices. Run typecheck, lint, test, build, desktop/mobile Playwright smoke and screenshots on the final commit. |

**Cut order.** First drop certificate styling, carbon calculation, live maps, multi-site dispatch and animated simulation. Use one urgent disaster shift instead of a dispatch engine. Keep manual site-code entry if camera decoding slips. Keep the sponsor portal read-only and the NGO screen to a single queue. Preserve verified credentials, geographic eligibility, supervisor-approved time and one real aggregate. If server proof misses the deadline, present the flow as a synthetic prototype and identify exactly which gate is simulated.

## Three-minute demonstration

| Clock | Action | What judges can inspect |
|---|---|---|
| 0:00-0:25 | NGO opens an approved, CSR-funded flood-kit repair shift. Explain why nearby skills and credible hours matter. | One site, one required skill, one sponsor, opening totals. All people and project data are synthetic. |
| 0:25-0:55 | Compare two volunteers. Show the closer applicant's pending credential and the eligible applicant's signed-off skill. Accept the shift. | Named verifier, validity, distance and a human-readable eligibility reason. |
| 0:55-1:25 | Volunteer uses a labelled simulated location and site QR/code. Show an outside-fence event held for review, then an accepted arrival. | Distance, reported accuracy, event state and assignment ID. |
| 1:25-2:10 | Open a second, clearly seeded shift with a 09:00 arrival and 11:00 departure. Show its queued field note, reconnect and replay once. Supervisor approves the completed shift. | Pending-to-approved transition, single receipt and 120 minutes. The live arrival from the previous scene earns zero hours. |
| 2:10-2:45 | CSR opens the same project and drills into the new total. | Starting at zero approved hours, the report now shows 2.0; the separate NGO-confirmed kit count has its own source. Retry leaves totals unchanged. |
| 2:45-3:00 | Close with what the sponsor can substantiate and the pilot measures: fill time, verified service minutes and kits returned to use. | Measured outputs are distinct from projected travel or emissions savings. |

Use two signed-in test sessions for the volunteer and supervisor. Rehearse with camera/GPS denied, typed transcript, slow network and a refresh. Keep a dated recording of the same build. Switch to it explicitly if infrastructure fails. A labelled historical fixture avoids fabricating two hours during a three-minute presentation.

## Judge questions and evidence to prepare

| Question | Answer to demonstrate once built | Limit to acknowledge |
|---|---|---|
| What prevents fake hours? | Assignment-bound, short-lived site challenge, paired events, server time, duplicate protection, independent supervisor and an audit trail. Repeat a checkout and show unchanged totals. | A shared device, GPS spoofing or collusion can still occur. Exceptions need human corroboration. |
| Who verifies skill? | Authorized NGO reviewer inspects evidence for a defined skill, records issuer, scope and expiry. Show a revoked or expired credential excluded. | A self-declaration remains pending. High-risk credentials require issuer verification beyond a demo document. |
| How accurate is the fence? | Compare site distance d and device-reported accuracy a to radius r. Accept confidently inside when d+a <= r; outside if d-a > r; otherwise retry or review. Reject stale readings. | GPS uncertainty is approximate. A QR or GPS reading alone cannot prove presence. |
| Why trust the NGO? | Admin verifies organization and representative separately, timestamps the decision, scopes reviewers and can suspend access. Use synthetic onboarding evidence. | Approval records who checked what. Real registry integration requires a partner and operating process. |
| Can CSR audit results? | Show project membership, date range, definition of verified hours, output units, source receipt and reversal handling. | Completed hours and kits are outputs. Beneficiary outcomes need independent follow-up. |
| Will this scale? | Filter indexed skill/status, availability and geography on the server before scoring a bounded shortlist. Index assignment/event IDs. Aggregate approved minutes by project and period. | Current legacy review pairs cases in browser memory. Report measured dataset size and latency only after a load test. |
| What happens to location, IDs and voice? | Collect a one-time site reading with consent, restrict raw evidence, retain the decision and accuracy band where sufficient. CSR sees aggregate reports; volunteers see their own records. Offer typed field notes. | Set evidence retention/deletion with pilot partners. Device storage and browser speech services need explicit handling before real deployment. |
| How much carbon did local matching save? | If implemented, show a declared counterfactual journey and actual travel mode. Estimated difference = baseline passenger-km x baseline factor minus actual passenger-km x actual factor. Show sources, assumptions and negative results. | Distance alone cannot establish avoided emissions. With no credible baseline or factor, report distance only. |

## Security and release decision

- Block a live-data pilot until server privileges are tested. The checked-in profile update policy restricts the owner but does not itself protect role/status columns; the signup trigger reads a requested role from metadata. Issue privileged roles through reviewed server operations, restrict editable columns and test pending and cross-org identities directly at the database boundary. Review grants and caller checks for each SECURITY DEFINER RPC. Deployed policies were not inspected.
- Demo personas and browser storage are suitable for synthetic walkthroughs only. Scope queues per account, clear sensitive drafts after acknowledgment, and avoid keeping identity documents or precise movement histories in localStorage. Use a private evidence bucket and time-limited authorized access.
- Before final, verify attendance transitions in a disposable database with separate users. Smoke the real route sequence, a cross-sponsor denial, offline retry after a lost acknowledgment, expired skill and GPS-denied flow. Capture phone and desktop evidence, then compare the dashboard to the ledger by event ID.
- Approval requires an independent reviewer and reproducible checks on the same commit. Update the pitch and README to reflect what that revision demonstrates. Keep field validation, actual NGO partnerships and measured emissions as separate claims.
