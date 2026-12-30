#!/usr/bin/env bash
# Runs the database tests against a throwaway database on a Postgres you control.
#   PGHOST=/tmp/pg PGPORT=5544 PGUSER=postgres supabase/tests/run.sh [only-001]
# It creates and drops a database called snagzo_test. Never point it at your Supabase project.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mig="$here/../migrations"
db=snagzo_test
export PGOPTIONS="-c client_min_messages=warning"
psqlq() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }

psqlq -d postgres -c "drop database if exists $db" -c "create database $db"
# Supabase has these roles already; a plain Postgres does not.
psqlq -d "$db" -c "do \$\$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
end \$\$"
psqlq -d "$db" -f "$mig/001_init.sql" >/dev/null
if [ "${1:-}" != "only-001" ]; then
  for m in 002_harden_holds 003_reviews 004_events 005_pii 006_fulfilment 007_many_stock 008_admin 009_funnel 010_drop_alerts; do psqlq -d "$db" -f "$mig/$m.sql" >/dev/null; done
fi

fail=0
for t in "$here"/[0-9]*.sql; do
  if psqlq -d "$db" -f "$t" >/dev/null 2>"$here/.err"; then echo "PASS  $(basename "$t")"
  else echo "FAIL  $(basename "$t"): $(grep -m1 -i 'error\|assert' "$here/.err" | sed 's/^psql:[^ ]* //')"; fail=1; fi
  # each test cleans up after itself, so a failure never poisons the next one
  if [ "${1:-}" = "only-001" ]; then tables="sold_pieces, piece_holds, referral_uses, referral_codes, orders"
  else tables="drop_alerts, funnel_steps, page_views, visit_salts, stock_counts, admins, ops_shipments, event_receipts, order_events, idempotency_keys, sold_pieces, piece_holds, referral_uses, referral_codes, orders"; fi
  psqlq -d "$db" -c "truncate $tables cascade" >/dev/null
done
rm -f "$here/.err"

if [ "${1:-}" != "only-001" ]; then
  # Many connections fighting for the same pieces at once.
  psqlq -d "$db" -f "$here/race_setup.sql" >/dev/null
  for script in race_single race_multi; do
    out="$(pgbench -n -c 8 -j 2 -t 300 -f "$here/$script.pgbench" "$db" 2>&1)" || { echo "FAIL  $script: $out" | head -5; fail=1; continue; }
    failed="$(printf '%s\n' "$out" | sed -n 's/^number of failed transactions: \([0-9]*\).*/\1/p')"
    if [ "${failed:-0}" != "0" ]; then echo "FAIL  $script: $failed transactions failed"; fail=1; else echo "PASS  $script ($(printf '%s\n' "$out" | sed -n 's/^number of transactions actually processed: //p') transactions, 0 errors, 0 deadlocks)"; fi
  done
  if psqlq -d "$db" -f "$here/race_check.sql" >/dev/null 2>"$here/.err"; then echo "PASS  race_check: exactly one winner per piece"; else echo "FAIL  race_check: $(grep -m1 -i 'error\|assert' "$here/.err")"; fail=1; fi
  rm -f "$here/.err"
fi
psqlq -d postgres -c "drop database $db" >/dev/null
exit $fail
