# Local role workspace

Run the backend and Vite development server. A Local workspace strip appears below
the navigation in development only. Open NGO, VOLUNTEER, ADMIN, HOSPITAL, REVIEWER,
and CSR links as separate tabs. Each link authenticates a seeded demo account
against `/api/auth/demo-login`. Demo login must be enabled on the backend.

Tabs keep separate session tokens and cached records. Closing a role tab discards
its session storage, including local unsynced drafts. Normal browsing keeps its
existing persistent storage behavior. No credentials are placed in URLs.

Use the same backend and MongoDB for all tabs. Returning focus to a role tab refreshes
its server data. This is refresh-on-focus, not real-time push synchronization.

## Workflow to exercise

1. NGO: create an ACTIVE relief project, then create a shift or relief request.
2. Volunteer: return to the tab to refresh opportunities and submit an application.
3. NGO: return to review the application and offer an assignment.
4. Volunteer: accept the assignment, then submit attendance using the required site proof.
5. NGO: independently review attendance and confirm qualifying deliveries.
6. CSR: check impact for projects allocated to that sponsor. Unallocated projects
   and unapproved hours must not appear as confirmed impact.
7. Hospital: submit an intake report. Reviewer: compare matching cases and record
   the review decision. Admin: review governance and audit activity.

This is a local simulation convenience, not single sign-on into real organizations.
Production builds do not expose or honor workspace role shortcuts. Backend role,
membership, verification, and independent approval checks remain authoritative.
