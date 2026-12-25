# @composable-os/gatekeeper-push

The push gatekeeper's provider code, stage 148
([ADR 2080](../../docs/adr/2080-alerts-to-the-businesss-own-app.md)): alerts to the phones people are
signed in to the business's own app on, with **the business's own** Apple and Google keys. It is a
module of the connections process (`apps/runner/src/connections/modules/push.ts`), never a Worker.

- **Only the host sends an alert**: its routine messages (queue purpose `push`) and its staff notices
  (`staff-push`). Every other caller (a person, an extension, an automation's own call, the
  assistant, MCP, Code Mode) is refused, not reviewed.
- **The keys are the connections process's settings only.** No token, key or word of an alert is in
  an error, an answer or a log: what went wrong is a fixed line that names the platform and its
  status.
- **Once per phone.** Each send carries the host's key. What a phone was told under that key is kept
  as the resource's own state, so a retry reaches only the phones that were not.

## Providers

`PUSH_PROVIDER` names one of `PUSH_PROVIDERS` ([`src/provider.ts`](src/provider.ts)):

| Name | What it is |
| --- | --- |
| `direct` | Apple's push service over HTTP/2 and Google's over HTTPS, called from the connections process. No other company sees a token or a word. Untested on a real phone until a business has its own keys. |
| `fake` | Development, tests and staging: it keeps what each phone "showed" in memory, and a token's ending makes it answer that the phone is gone, busy or refused. |

`direct` reads `PUSH_APPLE_KEY` (the `.p8` key's text), `PUSH_APPLE_KEY_ID`, `PUSH_APPLE_TEAM_ID`,
`PUSH_APPLE_APP_ID` (the app's bundle id), `PUSH_APPLE_SANDBOX` (`true` for an app built for testing on
a phone) and `PUSH_GOOGLE_KEY` (the service account's key file, as JSON). Either platform may be left
out. The fake runs on localhost, or where `PUSH_FAKE_SECRET` is set.

## Resource and session

One resource, **The app**, `push://app` (binding name `PUSH`, session type `PushSession`,
[`src/types.d.ts`](src/types.d.ts)). `send({ phones, title, body, open, expiresAt, idempotencyKey })`
answers for each phone: `sent`, `dead` (its app is gone: the host forgets it), `later` (not taken yet,
to try again), `refused`, or `unknown` (the call was cut off: never sent again).

## Exports

`./provider`, `./direct`, `./fake`, `./message` (the alert's own rules: one line each, a title of at
most 60 characters and a body of at most 140, no web address to open) and `./types`.
