# ArgueSecure 2.8.2

A steadier tree and shorter suggestion panels, plus security updates to Laravel and one build tool.

## Editing

- **The template picker and the AI suggestion list no longer stretch the page.** Both are capped at half the window height and scroll inside themselves, and their panels are wider (indented less), so a long list no longer enlarges the viewport or adds a second vertical scroll bar to the page.
- **The tree moves gently.** When nodes are added, removed or moved, rows fade and slide a few pixels over a fraction of a second, so the view no longer jumps as the tree changes size. The animation is off when your system asks for reduced motion.

## Security

- **Laravel is updated to 12.75.0**, with its patch-level dependencies, to fix two published advisories: a validation bypass with empty array keys (GHSA-cq3g-fj94-c8p3) and a denial of service through a crafted JSON request body (GHSA-8h64-cpq2-9h2g).
- **Symfony components are updated to 7.4.24** (and related patch releases), fixing five published advisories (CVE-2026-133743, CVE-2026-133746, CVE-2026-133751, CVE-2026-133754 and CVE-2026-133755).
- **Further Laravel, Guzzle and Pint patch updates** (Laravel 12.77.0, Guzzle 7.18.0, Pint 1.32.3) fix eight more advisories published while this release was being prepared: operator injection in `whereRelation()` and `wherePivot()`, several `X-Forwarded-Prefix` handling issues behind a trusted proxy, memory exhaustion in validation message formatting, an open-redirect bypass, a header-parsing issue in Guzzle, and an arbitrary file write in the Pint development tool.
- **A build tool dependency (`cross-spawn`) is updated to 7.1.2** for GHSA-ghv9-86vm-4v8m. It is used only while building the frontend and is not part of the running application.

## Operations

- **The container setup is sturdier.** The scheduler no longer leaves zombie processes, the containers get a process limit, the Redis health check is stricter, and the entrypoint waits for Redis to finish loading its data before starting.

## Upgrading from 2.8.1

1. **Back up your database.** There is no database change in this release.
2. **Download the current `docker-compose.deploy.yml` again** if you copied it from an earlier release: it now has `init: true`, a process limit and the stricter Redis health check. Without it you do not get the zombie-process fix.
3. **Pull the new images** (`docker compose pull`, then `docker compose up -d`). No `.env` change is required.

## Known limits

- Single sign-on. Only Keycloak and Google have been tested. Other providers are expected to work but are unverified.
- Email has been verified with a STARTTLS server; try your own server with **Send test email** before relying on it.
- Readers of a public assessment or a read-only link do not get live updates; they reload to see changes.
