// Prints a one-time link for choosing (or resetting) the admin password.
// The link works once, for one hour. Run on the server:
//
//   SITE_DB=~/data/irrssue/site.db node scripts/admin-link.mjs
import { createSetupToken } from '../src/lib/auth.js';

const site = (process.env.SITE_URL || 'https://irrssue.com').replace(/\/+$/, '');
console.log(`${site}/admin/setup/?token=${createSetupToken()}`);
