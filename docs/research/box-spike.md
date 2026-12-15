# The box on AWS: the spike (stage 70 step 1)

2026-12-15. [Stage 70](../stages/70-deploy-to-aws.md) step 1 asks whether both fleets' processes
fit on one box, whether CloudFront reaches a box with its own public address through a VPC origin,
what wal-g's archive lag is, and what a month costs. The spike's configuration (OpenTofu, a
driver on the box) was thrown away after the run; the private repository's module (step 6) is
written from what it found.

It ran once in the owner's account in Sydney, on a t4g.small, and was destroyed the same hour.

## What it found

| Question | Answer |
| --- | --- |
| A VPC origin to a box with its own public IP | **Works.** Each fleet answered 200 through its own distribution, the box saw the viewer address header, and the box's public IP refused every port (8081, 8082, 22, 5432, 8080, 80, 443), checked from the box and from outside. One VPC origin per fleet on the same instance is accepted. |
| Load through CloudFront | About 980 requests a second per fleet for two minutes, no errors, p50 15 ms, p99 49 ms (placeholder responders). |
| wal-g's archive lag | A segment closed by `pg_switch_wal()` is in S3 in 0.5 s (p90 0.51 s, max 0.78 s). A quiet write waits for `archive_timeout = 60`: 53 to 55 s. 13 archived, none failed. A 203 MiB base backup took 3.5 s. |
| Isolation on the shared box | A container cannot reach the instance metadata (hop limit 1); staging's network cannot reach live's Postgres; staging's role cannot list live's backup bucket. |
| One SSM command deploys | Both fleets (Postgres, web, worker, connections each) up in 43 s from one `AWS-RunShellScript` command. |
| A month's cost | About US$25 on a t4g.small at public prices (EC2 15.48, gp3 4.80, IPv4 3.65, S3 and logs about 1.30). The bill is to be read in Cost Explorer. |
| Memory with both fleets | **Not answered.** The placeholders meant to hold 400 MiB each held 15 to 35 MiB, so the "fits" verdict means nothing. It is measured again with the real host image once step 2 publishes it. |
| A distribution tenant for a client domain | Not run (no domain given). |

## What the module must do differently

- **AWS's credentials for a long apply.** A VPC origin takes 15 minutes or more to deploy; keys
  exported from a sign-in expired before it finished, and the apply failed on `ExpiredToken`. Run
  OpenTofu with the profile (`AWS_PROFILE`), which refreshes, not with exported keys.
- **Security group descriptions** take only `a-zA-Z0-9. _-:/()#,@[]+=&;{}!$*`: no apostrophe.
- Stage 71's note stands: Docker on the box needs the metadata hop limit at 2 if a container is to
  use the instance role; the spike kept 1 and gave each fleet its credentials through a file.
