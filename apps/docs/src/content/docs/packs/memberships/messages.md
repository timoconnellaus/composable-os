---
title: "Memberships: messages"
sidebar:
  label: "Messages"
  order: 5
editUrl: false
---

Routine mail is email about this pack's records that the host sends without a person's approval; an admin can turn each kind off.

## Routine message kinds

| Kind | Label | About | When and to whom | Values it fills |
| --- | --- | --- | --- | --- |
| `passRunningOut` | A pass running out | `pass` | When a pass has 14 days left and when it has 3, with a link to book. Not once it is used up, nor when they have a membership or a pass that goes on longer. | `pass`, `day`, `short`, `link` |
| `passEnding` | What comes after an intro | `pass` | Three days before a pass ends, when its pass type says which plan to suggest. Once, and never to someone who has a membership or another pass that goes on longer. | `pass`, `plan`, `day`, `link` |

## Journey signals

| Signal | Label | Object | State |
| --- | --- | --- | --- |
| `started` | Membership started | `membership` |   |
| `joined` | Joined after a trial | `membership` |   |
| `ended` | Membership ended | `membership` |   |
| `trialEnded` | Trial ended without joining | `membership` |   |
| `passStarted` | Pass started | `pass` |   |
