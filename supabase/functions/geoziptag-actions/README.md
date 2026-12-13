# geoziptag-actions

Supabase edge function (Deno) for GeoZipTag Pro: signed entitlements, redeem codes, team plans, and the
console's admin actions. Built against `sohum-contracts` at `0a2a17c` (`docs/GEOZIPTAG_ENTITLEMENT_SHAPE.md`
0.1.1; the store-purchase part follows 0.2, contracts `9cbc8d7`). The pinned schemas and examples used by the tests are copied to `tests/contract/`; `manifest.json` is
the contract's manifest example, byte for byte (a test fails if they differ).

Paths: `/geoziptag-actions/<action>`; `GET .../manifest`, `GET .../health` (`{ ok, version }`). Admin calls
need the console HMAC (`X-Console-*` headers, signed text `timestamp.METHOD.path.body`). Writes are
`POST .../<name>/propose` then `.../confirm`.

| File                                | What                                                                         |
| ----------------------------------- | ---------------------------------------------------------------------------- |
| `index.ts`                          | entry: reads env, builds the Postgres store                                  |
| `handler.ts`                        | routing, admin gate (HMAC, skew, replay, role), propose/confirm, envelope    |
| `hmac.ts`, `signing.ts`, `codes.ts` | HMAC check, ES256 signing and keyed hashes, code generation                  |
| `store.ts`, `pg_store.ts`           | the database interface; its Postgres implementation (parameterised SQL only) |
| `actions/`                          | `reads.ts`, `writes.ts`, `app.ts` (redeem, check, keys, join), `common.ts`   |
| `tests/`                            | contract and behaviour tests; `memory_store.ts` is the fake store            |

Environment (names only, see `.env.example`): `GEOZIPTAG_SIGNING_KEY`, `GEOZIPTAG_SIGNING_KEY_ID`,
`GEOZIPTAG_PUBLIC_KEYS`, `GEOZIPTAG_CONSOLE_SECRET`, `GEOZIPTAG_CODE_PEPPER`; provided: `SUPABASE_URL`,
`SUPABASE_DB_URL`.

## Checks (run from this folder)

```bash
deno fmt --check && deno lint
deno check index.ts
deno test --allow-read --allow-env tests/
```

Against a **throwaway local, empty** Postgres as well (applies the migration file to it, plus a stub
`public.geoziptag_teams`; never use a live URL):

```bash
GEOZIPTAG_TEST_DB_URL=postgres://postgres@127.0.0.1:5432/scratch deno test --allow-read --allow-env --allow-net=127.0.0.1 tests/
```

Notes: the readable redeem code is derived from the proposal id and the pepper (HMAC), so it is never stored
and a confirm retried with the same key still shows it. Rollback SQL is in `supabase/rollbacks/` (not
`migrations/`, so the CLI does not read it as a second version 0001).

## Paid Pro through Google Play (`verify_store_purchase`)

Server stage only: nothing here has been deployed, no migration has been applied to a live project, and no call to
Google has ever been made (every test uses a fake Play client).

- `verify_store_purchase` (app action, no sign-in): asks Google about the purchase token, acknowledges it, binds it to
  one phone place and one tablet place, writes a `source: store` entitlement with a `store` block, and returns the signed
  entitlement. A second device of the same kind gets `SLOT_TAKEN` unless the request has `move: true`. Restore is the same
  call without `move`.
- `check_entitlement` asks Google again when a purchase was last checked more than 24 hours ago (once a day per purchase).
  A refund or cancellation ends every install holding a place. A Google outage, a missing secret or an unclear answer never
  removes Pro.
- The purchase token is stored AES-256-GCM encrypted (`token_enc`), only so the daily check can ask Google. It is never in a
  response, error, audit row or log, and is deleted when the last install holding a place ends (a move keeps it).
- Migration `supabase/migrations/0003_geoziptag_store_purchases.sql` (additive; rollback in `supabase/rollbacks/`). It is a
  file for the owner to approve; it is not applied anywhere.
- Secrets, by name only (all three are needed, otherwise the action answers `503 NOT_CONFIGURED` and nothing else changes):
  `GEOZIPTAG_PLAY_SERVICE_ACCOUNT` (service-account JSON key), `GEOZIPTAG_PLAY_PRODUCT_IDS` (comma separated),
  `GEOZIPTAG_PURCHASE_KEY` (32 random bytes, base64). Optional `GEOZIPTAG_PLAY_PACKAGE` (default `cc.sohum.geoziptag`).
