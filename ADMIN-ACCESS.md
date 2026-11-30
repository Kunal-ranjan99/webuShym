# Standalone WebU account access

The website now uses its own email/password login at /login. The dashboard and API no longer trust ChatGPT identity headers. ChatGPT sign-in is not required once the hosting audience is public.

The reserved initial administrator is kunalrr33@gmail.com. Activate this account through the one-time link supplied privately in the task and choose a password of 12–128 characters. The activation secret is stored only as a digest in the hosted environment; it expires after 48 hours and is unusable after initial activation.

Passwords are salted and derived with PBKDF2-SHA512. Session tokens are generated with 256 bits of randomness, stored only as SHA-256 digests, and sent in Secure, HttpOnly, SameSite cookies with an eight-hour expiration. Login attempts are throttled. Password changes revoke previous sessions. Deactivating or editing a user revokes that user’s sessions. Every protected request checks the active user and their current role.

Admins create team users and set or reset their passwords from Team members. Users can change their own passwords from the workspace sidebar. Email-based password recovery is not connected. If the sole administrator loses access, an operator must perform an authenticated recovery through the hosting/data administration layer; the one-time bootstrap link cannot be reused.

Verification: production TypeScript checks, isolated SQLite-backed API tests for activation, duplicate activation rejection, invalid passwords, session revocation, password changes, origin checks, role restrictions, inactive users, logout, rate limits, and rejection of injected ChatGPT identity headers. Separate tests cover session expiry and password salt randomness. The login page was visually reviewed in the browser.

