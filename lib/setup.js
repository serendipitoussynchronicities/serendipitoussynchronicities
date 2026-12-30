// Wires config, storage and the handlers. Loaded lazily inside try/catch so a
// missing key can never take the public site down: visitors then just see the
// text and pictures the site was built with.
import fs from 'node:fs';
import config from './config.js';
import { createSupabaseAdapter } from './adapters/supabase.js';
import { createMemoryAdapter } from './adapters/memory.js';
import { createHandlers } from './handler.js';

const manifest = JSON.parse(fs.readFileSync(new URL('./manifest.json', import.meta.url), 'utf8'));
const DEV_SECRET = 'dev-only-secret-not-for-production-use-0123456789';
const isDeployed = () => Boolean(process.env.VERCEL_ENV) || process.env.NODE_ENV === 'production';

let cached;
export async function setup() {
  if (cached) return cached;
  const { SUPABASE_URL, SUPABASE_SERVICE_KEY, EDITOR_SESSION_SECRET } = process.env;
  let adapter;
  let kind;
  let target;
  if (process.env.EDITOR_DEV_DIR) {
    adapter = createMemoryAdapter({ dir: process.env.EDITOR_DEV_DIR });
    kind = 'memory';
    target = process.env.EDITOR_DEV_DIR;
  } else if (SUPABASE_URL && SUPABASE_SERVICE_KEY) {
    adapter = createSupabaseAdapter({ url: SUPABASE_URL, serviceKey: SUPABASE_SERVICE_KEY });
    kind = 'supabase';
    target = new URL(SUPABASE_URL).hostname;
  } else if (!isDeployed()) {
    adapter = createMemoryAdapter({ dir: '.editor-dev' });
    kind = 'memory';
    target = '.editor-dev';
  } else {
    throw new Error('Editor is not configured: set SUPABASE_URL and SUPABASE_SERVICE_KEY.');
  }
  const secret = EDITOR_SESSION_SECRET || (!isDeployed() ? DEV_SECRET : null);
  if (!secret || secret.length < 32) throw new Error('Editor is not configured: set EDITOR_SESSION_SECRET (32+ characters).');
  const handlers = createHandlers({
    config,
    adapter,
    manifest,
    env: { sessionSecret: secret, requireOwnCode: process.env.EDITOR_REQUIRE_OWN_CODE !== '0' },
  });
  cached = { config, adapter, kind, target, manifest, ...handlers };
  return cached;
}
