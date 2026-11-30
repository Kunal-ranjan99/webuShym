# WebU Enterprise

Responsive website and internal operations workspace built with React, Vinext, Cloudflare Workers and D1.

## Included

- Homepage, development/cloud, training and institutional service categories; ten service detail pages; about, contact and enquiry privacy pages.
- Database-backed enquiry capture with validation, consent, a honeypot and repeated-phone throttling.
- Leads with server-side pagination, search, stage filtering, assignment and follow-up dates.
- Calling logs, linked project creation, project progress and tasks.
- Team user creation, editing, deactivation/reactivation and deletion with assignment checks.
- Admin/manager/sales/delivery permissions, checked on every API request.
- Website phone/address/email settings, homepage/about copy editing, pipeline/source reports and activity history.
- CSV export of the displayed page. Call logging is manual; email/WhatsApp/telephony notifications and file attachments are not integrated.

## Access

The first deployment is owner-private. The owner account registered by Sites is the initial administrator. Team members sign in through ChatGPT using their configured email; private Site access must also be granted separately. Inactive users cannot access protected API operations. Never change public access without reviewing the team allowlist.

## Development

Use Node 22.13 or later. Install dependencies with npm ci, then npm run dev. The standard local preview uses Cloudflare's local runtime. Run npm run db:generate for future schema changes and apply pending local migrations as described in the starter documentation. The committed drizzle folder contains the initial migration. Hosted Sites applies it during deployment.

This Windows environment blocks certain child processes. scripts/windows-local-compat.mjs contains a narrow fallback for Vite's optional network-drive probe and prepares a CommonJS schema for local migration generation. The production build passes after that compatibility step. The work/ folder holds a local-only SQLite adapter used for browser and API verification; it is excluded from publication and is not the production authentication implementation.

## Verification

TypeScript check and production build passed. Local database tests cover enquiry persistence, lead updates, call/project creation, settings, unauthorised access, role restrictions, deactivation, origin validation and deletion. Desktop and 390px mobile layouts reviewed in the browser; enquiry submission verified through the UI. Local runtime tests use the SQLite adapter because the native Cloudflare emulator cannot launch in this environment.

## Launch considerations

The existing webuenterprise.com site and domain remain unchanged. Verify exact Microsoft credentials, add approved case studies/testimonials and arrange the intended public domain/access before launching publicly. No unverified certifications, customer statistics or testimonials are published.

