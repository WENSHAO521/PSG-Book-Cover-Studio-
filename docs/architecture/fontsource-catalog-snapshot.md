# Fontsource public catalog snapshot

The online font browser first uses the official API, then its same-origin metadata gateway on transport failures. If live discovery fails, the client can load `/fontsource/catalog-snapshot.json` and label it as non-live. A newer valid local catalog is retained. The original capture time is preserved and the snapshot never counts as a fresh live synchronization.

## Populate before deployment

From the repository root on a connected, trusted development machine using the supported Node version:

```sh
node --experimental-strip-types scripts/refresh-fontsource-catalog.mjs
```

Review the resulting public metadata file and commit `public/fontsource/catalog-snapshot.json` to the release branch. Vite copies it to the deployed static assets. The generator validates entries with the same catalog parser as the browser, caps the response size and time, rejects unexpectedly small or substantially reduced catalogs, and atomically replaces the file only after validation. No network request is required for the ordinary production build; do not commit placeholders or invented metadata. If the snapshot has not been generated, cold-start offline discovery remains unavailable.

The count guards (minimum 100 accepted entries, no reduction exceeding 20% from the previous snapshot) are conservative operational checks; review legitimate upstream removals manually. Capture dates are not refreshed by browsing. Refresh periodically as an explicit maintenance operation. No new KV/R2 binding or change to main CI is required.

The snapshot includes discovery metadata only, not font binaries, license approval, package versions, or a publishing admission decision. Selection, version lookup, fixed package download, licensing and publishing validation retain their existing independent checks.

## Acceptance

1. Generate a real snapshot and inspect its timestamp, accepted font count and sample entries.
2. Build and verify the deployed snapshot returns JSON rather than the SPA HTML fallback.
3. Simulate both live routes failing with empty local storage; verify catalog search and filtering, the non-live label and original timestamp.
4. Verify that a newer local cache is not replaced and that a successful live refresh restores live status.
5. Verify actual version lookup and publishing admission still require their existing validation.
