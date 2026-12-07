# Learner persistence API (`faultline-log`)

Optional sync for the Marshal's Log (ADR 0004 §2, §3, §7, §9). The browser stays the
store the app reads; this service keeps a copy in PostgreSQL so a learner can carry
their history to another device with a recovery code.

- **Identity:** an anonymous learner ID and a 128-bit secret, both generated in the
  browser. The server stores the ID and SHA-256 of the secret only.
- **Records:** quiz attempts, challenge attempts, lab runs, expedition stage results
  (outcomes only), lesson and simulation completions, and bounty assignments. Every
  write is idempotent. The browser checks the same rules: `contract/records.json`.
- **Never stored:** learner source code, IP addresses, user agents.
- **Security:** this service owns the database. The runner API and the sandbox never
  get database access or credentials.

## Develop

```bash
cd services/log
uv sync
docker run -d --name faultline-log-db -e POSTGRES_PASSWORD=dev -p 127.0.0.1:55432:5432 postgres:17-alpine
export LOG_DATABASE_URL=postgresql://postgres:dev@127.0.0.1:55432/postgres
uv run pytest
uv run faultline-log            # http://127.0.0.1:8200
```

Migrations in `src/faultline_log/migrations/` run forward only, at start-up.
