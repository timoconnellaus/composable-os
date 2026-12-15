# @composable-os/gatekeeper-email

Inbound email: a mailbox at the deployment's own domain, `<name>@<domain>`, whose mail reaches the
host as a synced mailbox's mail does. Vendored from cloudflare-os ([`UPSTREAM.md`](UPSTREAM.md)),
where it was a Cloudflare Email Worker. Since stage 73 step 6 it is a module of the connections
process (`apps/runner/src/connections/modules/email.ts`, ADR 1310 decisions 17 and 22), and mail
arrives through Amazon SES receiving in Sydney. This package keeps the mailbox rules, the parser,
the configurator and the agent-facing types, with no Worker imports.

## How mail arrives

1. SES receives mail for the deployment's domain (`EMAIL_RECEIVE_DOMAIN`). A receipt rule stores
   each message's raw MIME in the deployment's bucket, under `inbound-mail/`, and notifies an SNS
   topic.
2. The topic's HTTPS subscription posts to `/gatekeeper/email/in/ses`. The connections process
   checks the SNS signature (the certificate only from `sns.<region>.amazonaws.com`) and the topic
   (`EMAIL_SNS_TOPIC_ARN`), confirms the subscription once, refuses a message SES marked as a
   virus, and stores one event for each bound mailbox the message was addressed to, with its
   delivery job.
3. The worker reads the message from the bucket, parses it with
   [postal-mime](https://www.npmjs.com/package/postal-mime) (`src/parse.ts`), hands it to the
   host's ingest (`sync.ingest`) as the connection's owner, keeps its body in the client's part of
   the bucket (`email-bodies/`) and deletes the raw message.

Receiving is offered on a host of one business only: on a host of many, one local part would be
every client's.

## Mailboxes

A mailbox is the resource `<base>/mailbox/<name>`, for the address `<name>@<domain>`
(`src/mailbox.ts`). Names are lowercased; they may hold letters, numbers, dots, underscores, plus
signs and hyphens, and may not start or end with a dot or hold two dots together.

The session has one method:

```typescript
interface EmailSession {
  getAddress(): Promise<string>; // e.g. "desk@example.com"
}
```

Received mail goes to the host's ingest, not to an extension's hook: `subscribe` does nothing.

## Settings

| Name | What |
| --- | --- |
| `EMAIL_RECEIVE_DOMAIN` | The domain SES receives for. |
| `EMAIL_SNS_TOPIC_ARN` | The SNS topic SES notifies; any other topic is refused. |

These are the connections process's settings; stage 70 sets up the receipt rule, the topic and its
subscription.
