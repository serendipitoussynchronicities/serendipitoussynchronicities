// Creates or rotates the client's access code, and can switch editing on or off.
// The code is shown once and only its hash is stored. Running this again
// replaces the old code and signs everyone out.
//
//   npm run editor:set-code            generate a new code
//   npm run editor:set-code -- --off   turn editing off (revoke access)
//   npm run editor:set-code -- --on    turn editing back on

import { loadEnv, describeStore } from './_env.js';
import { setup as setupEditor } from '../lib/setup.js';
import { generateAccessCode, hashCode } from '../lib/auth.js';

loadEnv();

const { config, adapter, kind, target } = await setupEditor();
const args = process.argv.slice(2);
describeStore({ kind, target }, args);

await adapter.ensureSite(config.siteId, config.siteName);

if (args.includes('--off')) {
  await adapter.setEditingEnabled(config.siteId, false);
  console.log(`Editing is now OFF for "${config.siteId}". Everyone has been signed out.`);
} else if (args.includes('--on')) {
  await adapter.setEditingEnabled(config.siteId, true);
  console.log(`Editing is now ON for "${config.siteId}".`);
} else {
  const code = generateAccessCode();
  await adapter.setAccessCodeHash(config.siteId, hashCode(code));
  console.log(`\nNew access code for "${config.siteId}" (shown once, not stored):\n`);
  console.log(`    ${code}\n`);
  console.log('Everyone signed in with the old code has been signed out.');
}
