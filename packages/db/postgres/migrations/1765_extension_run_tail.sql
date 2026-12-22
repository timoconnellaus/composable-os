-- The sandbox's numbers for a run (stage 69 step 3): from the end of the sandbox function's log,
-- whether the run was cold (a new environment, or its code fetched), a new environment's start in
-- ms, and the environment's peak memory in MB. Numbers only: the log's text can quote a record
-- (ADR 0320) and is never stored. Null for runs from before, and for a run with no report.
ALTER TABLE core_extension_runs ADD COLUMN sandbox_cold boolean;
ALTER TABLE core_extension_runs ADD COLUMN sandbox_init_ms bigint;
ALTER TABLE core_extension_runs ADD COLUMN sandbox_memory_mb bigint;
