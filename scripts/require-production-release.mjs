/**
 * Temporary, intentional production hold while distribution review is open.
 * Passing tests or changing an environment variable is not release approval.
 * Only a separately reviewed release-policy change may replace this hold.
 * Does not intercept direct Wrangler commands or external Cloudflare settings.
 */
console.error(
  'PSG_RELEASE_BLOCKED: distribution review remains open. ' +
  'No build or deployment is permitted through npm run deploy. ' +
  'See docs/brotli-production-integration-gates.md.'
);
process.exitCode = 1;
