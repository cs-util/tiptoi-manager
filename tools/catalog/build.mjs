/**
 * Start script: npm run catalog:update
 * With "-- --accept-decline" a list with fewer files (down to half) is
 * published at once instead of after weeks of the same decline.
 *
 * It does nothing but start, so there is no "am I the main module" check that
 * could fail silently. Import refresh.mjs instead of this file.
 */
import { main } from './refresh.mjs';

process.exitCode = await main({
  acceptDecline: process.argv.includes('--accept-decline'),
});
