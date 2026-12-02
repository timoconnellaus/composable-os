# ADR 1060: A clock an invocation carries into a tool run

Status: accepted, 2026-12-01 (the coordinator's decision on the demo gym, option H1, with its
limits). Builds on ADR [0553](0553-attendance-the-coach-role-moves-and-cancelling-a-class.md) (a
tool run carrying its caller's limits, which this carries the same way).

## Context

The owner asked for a staging app with realistic demo data: about 180 members, a timetable with
eight weeks of bookings and attendance, passes, programs, a roster. The brief said to write it
through operations as a staff actor, never straight to tables, so behaviours, allowances and
audit are real.

History is the hard part. The host decides every window, allowance and state move by its clock: a
class that is over refuses a booking, a pass is valid from when it is given, a list is ticked from
an hour before its class. The fields that hold a member's history (a pass's dates, a booking paid
at the desk, who ticked a name) are written by the packs' own tools only, and a tool runs in
cos-runner, whose calls back to the host read the real clock. A test clock existed on an
invocation, but nothing carried it into a tool run, and it was for tests.

The alternatives were writing history straight to tables (ruled out by the brief), or no history at
all (classes over the last weeks with nobody in them, and empty dashboards).

## Decision

**An invocation may carry a clock**: a fixed past instant (`carriedAt`) it runs at, kept by every
call it makes, and carried into every tool run those start, on the run's caller marks, as the
caller's pack role limits already are. Under it, `now` is that instant: windows, allowances and
state moves are the host's as they were then, through the packs' own tools.

Its limits, each enforced and tested:

1. **Never on live.** It is honoured only on a host known not to be live: a staging client of a host
   of many clients (its stamp `staging:<client>`), or a single-client deployment that says it is a
   test environment (`COS_TEST_ENVIRONMENT` "true", which `pnpm dev` sets in `.dev.vars` and no
   deployment sets). Anywhere else it is refused, not ignored.
2. **Only the demo job sets it.** A nested call carrying a clock it was not given is refused unless
   its caller is `demo.step` (`NestedInvocation.carriedAt`). Nothing from outside the host can set
   one: it is no field of a request or an operation's input, a tool's code cannot pass it in a call
   (the runner takes it from the run's caller marks, which the host writes from the calling
   invocation alone), and a carried mark in an origin that came with no carried clock is dropped.
3. **Only in the past.** A carried instant later than the real time is refused.
4. **Never passed off as genuine.** Every audit row written under it keeps the real time beside it
   (`origin.carried: { at, realAt }`), and a system activity it posts is created at the real time,
   happening on the carried day. The records themselves are a demo's, kept in `core_demo_records`
   and removed by its Clear.

## Consequences

- The demo gym's history is real: made by Bookings', Memberships' and the other packs' own tools
  on the days it happened, with uses spent and places taken as they would have been.
- A test can use it the same way, with `setDeployedTestEnvironment` and a carried instant.
- What arrives from outside in real time (a payment provider's events) is not carried: a
  membership a provider confirms starts the day it is confirmed. The demo's paid parts are a
  follow-up (they need a pretend provider's checkout completed by the host).
- Amended 2026-12-02: the paid parts are made. With no payments connected, the demo connects the
  payments gatekeeper's pretend provider itself (and sets the order currency and return site only
  where unset), and pays its checkouts through the gatekeeper's own pretend Pay, never outside it;
  with a real provider connected (a test mode included) they are skipped and the result says so.
  They happen on the day loaded, as above. Clear ends the subscriptions it started, disconnects
  the connection it made once their endings have arrived, and unsets the return site it set; paid
  orders, the currency they are in and events with sold tickets stay, and Clear says so.
- A new reader of the audit log sees two times on a demo's rows: the day it happened and the day
  it was written.
