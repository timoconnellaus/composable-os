# ADR 1520: The headers every answer of the staff address carries

Status: proposed, 2026-12-22. Built on the branch `cloud/security-hardening`; waits for the
owner's yes. Extends [ADR 0619](0619-hostnames-and-cos-front.md) ("Security headers on everything
it answers"), which gave them to a client's own web address only.

## Context

A client's web address has answered with `X-Content-Type-Options`, `Referrer-Policy`,
`X-Frame-Options` and a `frame-ancestors` policy since the front was written (`withFrontHeaders`).
The staff address had no such rule. A few of its routes set headers of their own (the desk's pages,
the MCP consent page, the native sign-in page, served files and the calendar feeds), and every
other answer, the app's pages among them, went out with none. Nothing said which hostname is
reached over HTTPS only.

## Decision

1. **Every answer of a staff or desk address** gets, where it does not already set them:
   `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`.
2. **A page** (`text/html`) also gets `X-Frame-Options: SAMEORIGIN` and, when it sets no content
   security policy of its own, `Content-Security-Policy: frame-ancestors 'self'`. The app's pages
   are framed by the app and by nobody else.
3. **Over HTTPS** an answer also gets `Strict-Transport-Security: max-age=86400` (one day), without
   `includeSubDomains`: a hostname speaks for itself, never for the fleet's domain or a client's.
   A request that came over plain HTTP (local development) gets none. A browser keeps the rule
   for as long as the header says and nothing takes it back sooner, so it starts at a day. The
   owner may raise it to a year (`max-age=31536000`) once every deployment is known to stay on
   HTTPS; that is one constant in `staff-headers.ts`.
4. **An answer's own header stands.** The rule adds and never replaces, so the stricter routes
   keep what they say (`DENY`, `no-referrer`, a sandboxing policy).
5. **Where it is applied:** once, in the entry (`hostFetch`, `apps/app/src/server/entry.ts`), by
   `withStaffHeaders` (`staff-headers.ts`), on a single-client deployment and on a host of many
   clients alike. Not on the builder's preview, whose pages the Build page frames from another
   origin and which names that one framer itself (`build/preview.ts`); not on a client's web
   address, which has the front's headers; not on the callback address, whose answers are a
   provider's.

## What it does not decide

A full content security policy for the app's pages (which scripts, styles and connections a page
may use) is a larger piece of work: the app's inline theme script, its live sockets and each
pack's blocks would have to be listed first. This record adds only the framing rule.

## Consequences

- A page of another site cannot show the staff app in a frame. The app's own frames are of other
  origins (the builder's preview, a video in rich text) or have no origin (a slide's `srcdoc`),
  and none of them is the app framed by somebody else.
- A browser that has reached a staff address over HTTPS will not go back to plain HTTP for that
  hostname for a day after its last visit. A self-hosted deployment that drops HTTPS on the same
  hostname is refused by those browsers until then.
- A socket's answer (101) is left as it is.
