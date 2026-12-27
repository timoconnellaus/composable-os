---
title: "Programs: messages"
sidebar:
  label: "Messages"
  order: 5
editUrl: false
---

Routine mail is email about this pack's records that the host sends without a person's approval; an admin can turn each kind off.

## Routine message kinds

| Kind | Label | About | When and to whom | Values it fills |
| --- | --- | --- | --- | --- |
| `updateDue` | Update due | `updatedue` | In the morning of the day an update for their coach is due, or when one is set up for that day. Not while their membership is paused or the coach is on leave. | `coach`, `by` |
| `updateReplied` | Coach replied | `updatedue` | When a coach answers an update. It doesn't say what they wrote. | `coach` |
| `updateNote` | Coach's message | `updatedue` | What a coach writes to someone who has missed several updates in a row, in the coach's words. | `coach`, `words` |
| `updateNotice` | Missed updates notice | `updatedue` | After as many updates missed in a row as Programs settings say, in the business's own words. Only when that is turned on. | `words` |

## Journey signals

This pack declares no journey signals.
