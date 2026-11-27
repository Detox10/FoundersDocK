# INNOVANTA 2.0 — Disaster Recovery & Incident Response Runbook (`PROD-008`)

> **Certification Notice (2026-11-27 — `PROD-009`):** Live logical backup-and-restore DR drill (`innovanta-monorepo/scripts/dr-drill.ps1`) **PASSED** against PostgreSQL 16 (`innovanta_postgres_dev`, `innovanta_test` -> `innovanta_restore_verify`) with exact row-count parity across all 8 tables (`User: 6/6`, `Profile: 6/6`, `ConnectionRequest: 1/1`, `Idea: 1/1`, `Project: 1/1`, `Message: 1/1`, `Notification: 4/4`, `OutboxEvent: 5/5`). Managed PITR remains to be verified in the target cloud environment at deployment time.

## 1. Backup Frequency, Retention & RPO / RTO Targets
- **PostgreSQL 16:** Automated daily snapshots (30-day retention) + continuous WAL archiving / Point-in-Time Recovery (PITR, 7-day window).
- **Target RPO:** <= 15 minutes (via WAL/PITR) for production PostgreSQL; ephemeral cache loss acceptable for Redis (BullMQ outbox jobs remain backed by PostgreSQL `OutboxEvent`).
- **Target RTO:** <= 60 minutes for full service restoration.

## 2. PostgreSQL Dump & PITR Restoration Procedure
1. **Logical Backup (Pre-Migration / Manual):**
   - `pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" -f innovanta_backup.dump`
2. **Logical Restore (Target Clean DB):**
   - `pg_restore --clean --if-exists --no-owner --no-privileges -d "$TARGET_DATABASE_URL" innovanta_backup.dump`
3. **Managed PITR Restore:** Provision new point-in-time DB instance from managed console to target timestamp -> verify row counts & `OutboxEvent` pending backlog -> switch `DATABASE_URL` secret -> restart `api` and `worker`.

## 3. Application & Migration Rollback Procedure
- **Application Rollback:** Re-deploy previous immutable container image tags for `api`, `worker`, and `web` via CI/CD (`workflow_dispatch` with prior release tag).
- **Schema Rollback:** Prefer forward-fix migrations; if a migration must be reverted, restore the pre-migration snapshot/PITR and roll back application images together.

## 4. Incident Response Checklist
1. **Triage & Containment:** Inspect structured JSON logs (`requestId`, `correlationId`, `route`, `statusCode`), rotate compromised `SESSION_SECRET` / DB credentials immediately if secret exposure is suspected.
2. **Degraded Operation:** If Redis is unavailable, `api` automatically falls back to uncached reads and in-memory throttling while `OutboxEvent` rows remain safely persisted in PostgreSQL.
3. **Post-Incident Review:** Record root cause, timeline, and corrective actions before closing incident.
