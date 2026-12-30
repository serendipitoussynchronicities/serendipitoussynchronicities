// Loads .env.local (gitignored) for the admin scripts, without a dependency,
// and refuses to quietly use the local test store when the real database
// settings are missing, which would save a code the live editor can never see.
import fs from 'node:fs';

export function loadEnv() {
  if (fs.existsSync('.env.local')) process.loadEnvFile('.env.local');
}

export function describeStore({ kind, target }, args = []) {
  if (kind === 'supabase') {
    console.log(`Using your Supabase project: ${target}\n`);
    return;
  }

  const deliberate = Boolean(process.env.EDITOR_DEV_DIR) || args.includes('--local');
  if (!deliberate) {
    console.error(
      [
        'STOP: no Supabase settings were found, so this would only save to a test store on this computer.',
        'The live editor would never see it.',
        '',
        'Check that a file named exactly .env.local (not .env.local.txt) is in this folder:',
        `  ${process.cwd()}`,
        'and that it contains SUPABASE_URL and SUPABASE_SERVICE_KEY.',
        '',
        '(To use the local test store on purpose, add --local.)',
      ].join('\n')
    );
    process.exit(1);
  }
  console.log(`Using the local test store (${target}), not Supabase.\n`);
}
