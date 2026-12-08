**Automations now run on hosts installed with `cos` (PR #550, COS-18).**

- Until this release no automation ever ran on a host installed with `cos`: its Workflows were
  never created. Every batch of events that matched an enabled automation failed and went to the
  dead-letter queue.
- The search embeddings and the Slack notification routes of those failed batches were lost.
- Search is re-indexed automatically at this upgrade, once: nothing to do.
- The Slack notifications those batches should have sent cannot be recovered.
- Automation runs that were waiting from before the upgrade (queued, or held back by the
  runs-a-minute limit) are expired with the reason "host had no Workflows". They are not run late.
