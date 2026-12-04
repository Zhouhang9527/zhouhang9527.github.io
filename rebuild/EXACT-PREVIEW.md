# GINKA 1:1 reference preview

The current public site, not the experimental Astro styling, is the reference. This command copies the published commit's original static bytes to a new temporary directory. It does not touch the online site, write to the production tree, or include the Git database, source projects, or CNAME.

1. Run: node scripts/export-exact-preview.mjs
2. Take the directory value from the output.
3. Run: python -m http.server 4173 --bind 127.0.0.1 --directory "<directory>"
4. Open http://127.0.0.1:4173/.

The exact preview retains the published site UI and scripts. Production-only services and CDN behavior are not cloned. In particular, sign-in or other functionality tied to the public hostname may behave differently on localhost. The Astro implementation in rebuild/ remains separate, and should not be presented as 1:1 until its pages and interactions pass comparison with this reference.
## Verification

With the rebuild dependencies and Playwright Chromium installed, run from rebuild/:

    node scripts/verify-exact-live.mjs "<directory>"

This read-only comparison checks the current online version against the exported version, four same-origin asset byte comparisons, all 65 local routes, and selected layouts at 390 and 1440 px. It also compares sidebar open/close, search results, and tag filter/reset. Third-party requests are blocked during comparison; it does not validate external commenting, music, or user-authenticated actions. An online version change fails the check rather than silently declaring parity.
