#!/bin/bash
# Stage 71 step 1 (COS-120): pgvector on Postgres 17. Does a query filtered by object on the HNSW
# index return a full page (50) for a small client, and how does an exact scan compare?
# Needs only Docker; no AWS. Throwaway container on port 55471, removed at the end.
#   bash scripts/spikes/pgvector/filtered-query.sh [dimensions]
set -euo pipefail
DIM=${1:-1024}
NAME=cos120-pgvector
docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=spike -p 127.0.0.1:55471:5432 --shm-size=1g pgvector/pgvector:pg17 >/dev/null
trap 'docker rm -f "$NAME" >/dev/null' EXIT
until docker exec "$NAME" pg_isready -U postgres -q; do sleep 1; done
sleep 2
psql() { docker exec -i "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
psql -c "CREATE EXTENSION vector"
psql -c "ALTER SYSTEM SET maintenance_work_mem = '512MB'" -c "SELECT pg_reload_conf()" >/dev/null
echo "hnsw.iterative_scan default: $(psql -c "LOAD 'vector'" -c 'SHOW hnsw.iterative_scan')  hnsw.ef_search: $(psql -c "LOAD 'vector'" -c 'SHOW hnsw.ef_search')"
echo "postgres: $(psql -c 'SHOW server_version')  pgvector: $(psql -c "SELECT extversion FROM pg_extension WHERE extname='vector'")  dimensions: $DIM"

# One client's table, as the spec designs it: the vector id, the object, the record id, the embedding.
run_case() {
  local rows=$1 small=$2 label=$3
  psql <<SQL
DROP TABLE IF EXISTS core_vector;
CREATE TABLE core_vector (id text PRIMARY KEY, object text NOT NULL, record_id text NOT NULL, embedding vector($DIM) NOT NULL);
INSERT INTO core_vector
SELECT 'v' || g, CASE WHEN g <= $small THEN 'deal' ELSE 'note' END, 'r' || g,
       (SELECT array_agg(random() - 0.5)::vector FROM generate_series(1, $DIM) WHERE g > 0)
FROM generate_series(1, $rows) g;
CREATE INDEX ON core_vector USING hnsw (embedding vector_cosine_ops);
CREATE INDEX ON core_vector (object);
ANALYZE core_vector;
DROP TABLE IF EXISTS q, truth;
CREATE TABLE q AS SELECT (SELECT array_agg(random() - 0.5)::vector FROM generate_series(1, $DIM)) AS v;
SET enable_indexscan = off; SET enable_bitmapscan = off;
CREATE TABLE truth AS SELECT id FROM core_vector, q WHERE object = 'deal' ORDER BY embedding <=> q.v LIMIT 50;
SQL
  # The app passes the query vector as a parameter: a constant to the planner, so HNSW can order by it.
  local QV
  QV=$(psql -c "SELECT v::text FROM q")
  echo "--- $label: $rows rows, filter matches $small ('deal'), LIMIT 50"
  # "planner": what Postgres picks with both indexes. The forced modes hide the object index
  # (dropped inside a transaction that rolls back) so the HNSW index must serve the query.
  local FORCE="BEGIN; DROP INDEX core_vector_object_idx; SET LOCAL enable_seqscan = off; SET LOCAL enable_sort = off;"
  for mode in "planner" "hnsw, iterative off" "hnsw, iterative strict (1.0 default)" "hnsw, iterative relaxed" "exact"; do
    local setup=""
    case $mode in
      "hnsw, iterative off") setup="$FORCE SET LOCAL hnsw.iterative_scan = off;" ;;
      "hnsw, iterative strict (1.0 default)") setup="$FORCE SET LOCAL hnsw.iterative_scan = strict_order;" ;;
      "hnsw, iterative relaxed") setup="$FORCE SET LOCAL hnsw.iterative_scan = relaxed_order;" ;;
      exact) setup="SET enable_indexscan = off; SET enable_bitmapscan = off;" ;;
    esac
    local out
    out=$(psql 2>/dev/null <<SQL
$setup
EXPLAIN (ANALYZE, FORMAT JSON)
  SELECT id, 1 - (embedding <=> '$QV') AS similarity FROM core_vector WHERE object = 'deal' ORDER BY embedding <=> '$QV' LIMIT 50;
ROLLBACK;
SQL
)
    out=$(echo "$out" | grep -v -E '^(BEGIN|ROLLBACK|DROP INDEX|SET)$' | grep -v WARNING)
    local ms rows_out
    ms=$(echo "$out" | python3 -c "import json,sys; d=json.loads(sys.stdin.read()); print(round(d[0]['Execution Time'],2))")
    rows_out=$(echo "$out" | python3 -c "import json,sys; d=json.loads(sys.stdin.read()); print(d[0]['Plan']['Actual Rows'])")
    local plan
    plan=$(echo "$out" | python3 -c "
import json,sys
def walk(n):
    s=n['Node Type']+('('+n['Index Name']+')' if 'Index Name' in n else '')
    return [s]+[x for c in n.get('Plans',[]) for x in walk(c)]
print(' > '.join(walk(json.loads(sys.stdin.read())[0]['Plan'])))")
    local recall
    recall=$(psql 2>/dev/null <<SQL
$setup
SELECT count(*) FROM (SELECT id FROM core_vector WHERE object = 'deal' ORDER BY embedding <=> '$QV' LIMIT 50) r
WHERE id IN (SELECT id FROM truth);
ROLLBACK;
SQL
)
    echo "$mode: $rows_out rows returned, $recall of the exact top 50, $ms ms [$plan]"
  done
}

run_case 2000 100 "small client"
run_case 20000 200 "medium client, rare object"
run_case 20000 5000 "medium client, common object"
run_case 100000 500 "large client, rare object"
run_case 100000 20000 "large client, common object"
