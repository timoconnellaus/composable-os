-- Search by meaning in the client's own schema (stage 71 step 3, ADR 1310 decision 23), in place
-- of the index it had on Cloudflare: one row per record's embedding, its vector id as before
-- (`<object>:<id>`, or a hash past 64 bytes), the object and record it belongs to, and the vector.
-- @composable-os/core's pgvectorStore reads and writes it; core_embedding keeps the bookkeeping
-- (the text's hash, the model), and a drain writes both in one unit of work.
--
-- 512 dimensions: the shipped embed model, Amazon Titan Text Embeddings V2 at 512 (stage 71's
-- spike; `VECTOR_DIMENSIONS` in core's vectors.ts says the same, and the embed role's check refuses
-- a model of another size). A B-tree on the object and an HNSW cosine index: a query filters by
-- object in SQL and the planner chooses, an exact scan of the object's rows for a small client and
-- the approximate index for a large one (the spike's measurements; pgvector's default iterative
-- scan fills a filtered page).
--
-- The `vector` type is pgvector's, installed in the shared `extensions` schema by prepareDatabase
-- (or by the box's Postgres image, stage 70). A server without pgvector (an older local container)
-- gets no table: the host then searches by words only. The fleet's box always has it.
DO $$
BEGIN
  IF to_regtype('vector') IS NOT NULL THEN
    CREATE TABLE core_vectors (
      vector_id text COLLATE "C" PRIMARY KEY,
      object_type text COLLATE "C" NOT NULL,
      record_id text COLLATE "C" NOT NULL,
      embedding vector(512) NOT NULL
    );
    CREATE INDEX core_vectors_object ON core_vectors (object_type);
    CREATE INDEX core_vectors_embedding ON core_vectors USING hnsw (embedding vector_cosine_ops);
  END IF;
END
$$;
