// Supabase edge function entry: geoziptag-property. Uses only what Supabase provides (no secrets to set):
//   SUPABASE_URL, and SUPABASE_SECRET_KEYS (new keys) or SUPABASE_SERVICE_ROLE_KEY (older projects).
import { createHandler } from './handler.ts'

function serverKey(): string | undefined {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')
    if (typeof keys.default === 'string') return keys.default
  } catch { /* use the older key */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || undefined
}

Deno.serve(createHandler({ url: Deno.env.get('SUPABASE_URL'), key: serverKey() }))
