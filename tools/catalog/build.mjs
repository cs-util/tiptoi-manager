/**
 * Start script: npm run catalog:update
 *
 * It does nothing but start, so there is no "am I the main module" check that
 * could fail silently. Import refresh.mjs instead of this file.
 */
import { main } from './refresh.mjs';

process.exitCode = await main();
