// The app's two schedules (stage 68 step 8): what `runAppCron` (entry.ts) is called with, and the
// times the worker's schedule list (src/node/worker.ts) fires them. Apart from entry.ts so the
// worker names them without loading the app.

/**
 * The ten-minute schedule: semantic search's embedding catch-up (ADR 0154), the policy
 * adjudicator's sweep (ADR 0204) and the blob deletion queue's retry (ADR 0320).
 */
export const EMBEDDING_CRON = "*/10 * * * *";
/** The daily maintenance schedule (03:17 UTC): purges and sweeps (purge.ts). */
export const MAINTENANCE_CRON = "17 3 * * *";
