---
title: "Programs: settings"
sidebar:
  label: "Settings"
  order: 6
editUrl: false
---

Settings are typed, edited in Settings → Extensions. They are about the place `programs` of the menu. A setting that is a person's to change waits for a person when anyone else changes it.

| Setting | Type | Label | Default | Limits | Description |
| --- | --- | --- | --- | --- | --- |
| `plateStep` | `select` | Round weights to | `"2.5"` | one of 1, 2.5, 5 | A set written as a percentage of someone's best shows in kilos, to the nearest weight your plates make. |
| `bodyScans` | `boolean` | Body scans | `false` | a person's to change | Body scans are health information, and the law has rules about keeping it. Talk to a lawyer before you turn this on. Only the customer and their coach see one, and nobody under 18 has any. |
| `memberScans` | `boolean` | Customers add their own scans | `false` | a person's to change | Off, only their coach adds them. |
| `ownWorkouts` | `boolean` | Customers can make their own workouts | `true` |   | They pick exercises, tick off sets and save it, with no program. What they have made stays theirs when this is turned off. |
| `ownExercises` | `boolean` | They can add an exercise you don't have | `true` |   | It is seen by them and their coach, and never goes in your exercise bank. |
| `weeklyGoal` | `number` | Weekly goal to begin with | `3` | min 1; max 7 | Workouts a week. Each customer can pick their own number. |
| `updates` | `boolean` | Weekly updates | `false` |   | A staff member asks their customers a few questions each week and answers them. Only the two of them read the answers. |
| `updatesEvery` | `select` | How often | `"week"` | one of day, week, fortnight, month | What a new one starts with. The staff member can change it. |
| `updatesDay` | `select` | Due on | `"sun"` | one of mon, tue, wed, thu, fri, sat, sun |   |
| `updatesHour` | `select` | Due by | `"18"` | one of 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22 |   |
| `updatesTellAfter` | `number` | Tell the staff member after this many missed in a row | `2` | min 1; max 10 |   |
| `updatesNotice` | `boolean` | Send a notice after more are missed | `false` |   |   |
| `updatesNoticeAfter` | `number` | Send it after this many missed in a row | `4` | min 1; max 20 |   |
| `updatesNoticeWords` | `text` | What the notice says | `"You've missed your last few updates. Send one in the next 7 days, or tell us why you can't."` | a person's to change | Up to 300 letters, with no links or phone numbers. |
