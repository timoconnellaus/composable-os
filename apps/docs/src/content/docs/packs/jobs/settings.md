---
title: "Jobs: settings"
sidebar:
  label: "Settings"
  order: 6
editUrl: false
---

Settings are typed, edited in Settings → Extensions. They are about the place `jobs` of the menu. A setting that is a person's to change waits for a person when anyone else changes it.

| Setting | Type | Label | Default | Limits | Description |
| --- | --- | --- | --- | --- | --- |
| `defaultPipeline` | `text` | Default pipeline | `"Trades"` |   | The pipeline (by name or id) a new job goes in when none is chosen. |
| `trade` | `select` | Trade |   | one of plumbing, electrical, airConditioning, building, carpentry, painting, landscaping, roofing, tiling, plastering, flooring, concreting, bricklaying, fencing, glazing, locksmithing, handyman, pestControl, cleaning, other | The business's trade. It gives the word for the people who do the work and the types of work a new business starts with; nothing else depends on it. |
| `workerWord` | `text` | The word for a person who does the work |   |   | Singular and lower case ("plumber"). Empty: the trade's own word, or "technician" where no trade is set. |
| `state` | `select` | State or territory |   | one of NSW, VIC, QLD, WA, SA, TAS, ACT, NT | Where the business works. Used to say the legal limit on a deposit for home building work. |
| `ordersWork` | `boolean` | Other businesses order work from us | `false` | a person's to change | On: work orders, spending limits and the people on a job besides its customer (a tenant, a site supervisor). Off: the business has customers' jobs only. |
| `ordersFromAgencies` | `boolean` | Agencies order work from us | `true` |   | Counts only while other businesses order work. Agencies are then a kind of account. |
| `ordersFromStrata` | `boolean` | Strata managers order work from us | `false` |   | Counts only while other businesses order work. Strata managers are then a kind of account. |
| `ordersFromBuilders` | `boolean` | Builders order work from us | `false` |   | Counts only while other businesses order work. Builders are then a kind of account. |
| `ordersFromInsurers` | `boolean` | Insurers order work from us | `false` |   | Counts only while other businesses order work. Insurers are then a kind of account. |
| `ordersFromFacilities` | `boolean` | Facilities managers order work from us | `false` |   | Counts only while other businesses order work. Facilities managers are then a kind of account. |
| `usualLimit` | `number` | Spending limit where an account has none | `300` | min 0; max 100000; a person's to change | What a work order may cost without asking, where the business that ordered it has no limit of its own. |
| `noAnswerTries` | `number` | Tries before a person is marked as not answering | `2` | min 1; max 10 |   |
| `approvalLateDays` | `number` | Days before an approval is marked late | `3` | min 1; max 30 | Counted from when the business that ordered the work was asked. |
| `firstContact` | `select` | First ask for a time by | `"text"` | one of text, call, email, none | How the office first asks the customer or the person at the place for a time. With no contact, a new job goes straight to booking. |
| `visitWindow` | `select` | A visit's window | `"120"` | one of 60, 120, 240, halfDay, exact, day | What the customer is told: a window of hours, half a day, a time or a day. |
| `travelGapMinutes` | `number` | Minutes between visits at different sites | `30` | min 0; max 240 | Kept clear either side of a visit when the times it can move to are worked out. Two visits at the same site need none. |
| `textDayBefore` | `boolean` | Text the customer the day before a visit | `true` | a person's to change |   |
| `textOnTheWay` | `boolean` | Text the customer when the crew is on the way | `true` | a person's to change |   |
| `textsNamePerson` | `boolean` | Texts name the person coming | `false` | a person's to change |   |
| `tellOnCrewChange` | `boolean` | Tell the customer when only the crew changes | `false` | a person's to change | Off unless texts name the person coming. |
| `quoteValidDays` | `number` | Days a quote is valid for | `30` | min 1; max 365; a person's to change |   |
| `deposit` | `select` | Deposit when a quote is accepted | `"10"` | one of none, 5, 10, 20, 30, 50, amount; a person's to change | The usual deposit, as a share of the quote or an amount (depositAmount). It can be changed on one quote. Home building law limits a deposit in most states. |
| `depositAmount` | `number` | Deposit amount | `0` | min 0; max 100000; a person's to change | Asked for when the deposit is an amount. |
| `stagedPayments` | `boolean` | A bigger job can be paid in stages | `false` | a person's to change | The stages are set on the job's quote. Off: one invoice when the work is done. |
| `variationsWait` | `boolean` | Work that is not on the quote waits until the customer accepts it | `true` | a person's to change | Off: the work goes ahead and the job is marked for the office. |
| `callOutFee` | `number` | Call-out fee | `0` | min 0; max 100000; a person's to change | Charged on a job priced by call-out, then by the hour. |
| `callOutIncludesMinutes` | `number` | Minutes the call-out includes for each tradie | `30` | min 0; max 240; a person's to change |   |
| `afterHours` | `boolean` | Out-of-hours prices | `false` | a person's to change | On: a job done out of hours takes the out-of-hours call-out and hourly rate. |
| `afterHoursCallOutFee` | `number` | Out-of-hours call-out fee | `0` | min 0; max 100000; a person's to change | Charged in place of the call-out. |
| `outOfHours` | `select` | Out of hours is | `"17wh"` | one of 17, 17w, 17wh, 18, 18w, 18wh; a person's to change | Before 7 am counts as out of hours in each. |
