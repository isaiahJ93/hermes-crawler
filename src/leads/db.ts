// Super Saiyan Hermes — durable leads schema (additive; reuses the crawler's
// Postgres pool; never touches the crawler's own tables).
//
// Tables:
//   leads_sources         — Source Registry persistence (Phase 1)
//   leads_missions        — mission state + plan versions (Phase 4)
//   leads_mission_events  — graph revision / audit log (Phase 4)
//   leads_entities        — commercial intelligence graph nodes (Phase 5)
//   leads_relationships   — graph edges w/ per-edge provenance (Phase 5)
//   leads_source_outcomes — per-source performance metrics (Phase 13)

import { pool } from "../db/pg";

let ensured: Promise<void> | undefined;

export function ensureLeadsSchema(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS leads_sources (
          source_id   text PRIMARY KEY,
          record      jsonb NOT NULL,
          updated_at  timestamptz NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS leads_missions (
          mission_id   text PRIMARY KEY,
          objective    text NOT NULL,
          status       text NOT NULL DEFAULT 'planned',
          plan_version int  NOT NULL DEFAULT 1,
          plan         jsonb NOT NULL,
          coverage     jsonb,
          budget       jsonb,
          created_at   timestamptz NOT NULL DEFAULT now(),
          updated_at   timestamptz NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS leads_mission_events (
          id          bigserial PRIMARY KEY,
          mission_id  text NOT NULL REFERENCES leads_missions(mission_id) ON DELETE CASCADE,
          kind        text NOT NULL,
          detail      jsonb NOT NULL,
          at          timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_mission_events ON leads_mission_events (mission_id, at DESC);
        CREATE TABLE IF NOT EXISTS leads_entities (
          entity_id   text PRIMARY KEY,
          entity_type text NOT NULL,
          name        text NOT NULL,
          record      jsonb NOT NULL,
          first_seen_at timestamptz NOT NULL DEFAULT now(),
          last_confirmed_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_entities_type ON leads_entities (entity_type);
        CREATE TABLE IF NOT EXISTS leads_relationships (
          id          bigserial PRIMARY KEY,
          from_id     text NOT NULL,
          rel         text NOT NULL,
          to_id       text NOT NULL,
          provenance  jsonb NOT NULL,
          confidence  double precision NOT NULL DEFAULT 1.0,
          conflicting boolean NOT NULL DEFAULT false,
          first_seen_at timestamptz NOT NULL DEFAULT now(),
          last_confirmed_at timestamptz NOT NULL DEFAULT now(),
          UNIQUE (from_id, rel, to_id)
        );
        CREATE INDEX IF NOT EXISTS idx_rel_from ON leads_relationships (from_id, rel);
        CREATE INDEX IF NOT EXISTS idx_rel_to   ON leads_relationships (to_id, rel);
        CREATE TABLE IF NOT EXISTS leads_source_outcomes (
          id          bigserial PRIMARY KEY,
          source_id   text NOT NULL,
          mission_id  text,
          outcome     text NOT NULL,
          meaningful  boolean,
          latency_ms  int,
          cost_usd    double precision,
          failure_class text,
          at          timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_outcomes_source ON leads_source_outcomes (source_id, at DESC);
      `);
      // ── D3: jurisdiction partitioning (ADDITIVE — never a rewrite) ──────────
      // Every pre-overlay row is Gulf by construction, so the column lands with
      // DEFAULT 'gulf' (PostgreSQL fast default: no table rewrite, no data
      // mutation). New Australian rows are stamped 'australia' by their writers;
      // cross-jurisdiction edges are refused in graph/store.ts.
      await pool.query(`
        ALTER TABLE leads_sources         ADD COLUMN IF NOT EXISTS jurisdiction text NOT NULL DEFAULT 'gulf';
        ALTER TABLE leads_missions        ADD COLUMN IF NOT EXISTS jurisdiction text NOT NULL DEFAULT 'gulf';
        ALTER TABLE leads_entities        ADD COLUMN IF NOT EXISTS jurisdiction text NOT NULL DEFAULT 'gulf';
        ALTER TABLE leads_relationships   ADD COLUMN IF NOT EXISTS jurisdiction text NOT NULL DEFAULT 'gulf';
        ALTER TABLE leads_source_outcomes ADD COLUMN IF NOT EXISTS jurisdiction text NOT NULL DEFAULT 'gulf';
        CREATE INDEX IF NOT EXISTS idx_sources_jurisdiction  ON leads_sources (jurisdiction);
        CREATE INDEX IF NOT EXISTS idx_missions_jurisdiction ON leads_missions (jurisdiction);
        CREATE INDEX IF NOT EXISTS idx_entities_jurisdiction ON leads_entities (jurisdiction);
        CREATE INDEX IF NOT EXISTS idx_rel_jurisdiction      ON leads_relationships (jurisdiction);
      `);
    })();
  }
  return ensured;
}
