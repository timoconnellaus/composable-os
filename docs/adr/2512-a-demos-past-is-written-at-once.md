# ADR 2512: A demo's past is written at once

Status: accepted, 2027-01-02 (stage 191). Builds on the demo dataset (`demo.step`).

## Context

The gym's demo is a year's worth of a real one: 200 members, 1,000 classes and six months of bookings and
visits. Made one call at a time, as the smaller demos are, that is thousands of calls, and every booking in
the past started the emails and follow-ups a booking starts today.

## Decision

1. **`demo.records` makes or changes many records of one object in one call,** by the object's own rules. One
   the rules refuse is left out and named. Nobody can call it: only the host, from a demo's step. It is
   refused on a live client.
2. **The past starts nothing.** What it writes sends no events to automations, so nobody is emailed about a
   class in August.
3. **The same demo every time.** People, bookings and times come from a fixed sequence of numbers and the
   day it is loaded; no clock or chance is read anywhere else.
4. **`pnpm demo:load`** signs the first owner up, sets the name, time zone and currency, and runs the steps to
   the end.
5. **Clear takes away what was made and nothing else,** as for every demo.
