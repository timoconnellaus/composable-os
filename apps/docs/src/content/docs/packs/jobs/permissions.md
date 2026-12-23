---
title: "Jobs: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `jobs:manage` | [enquire](/packs/jobs/tools/#enquire), [importJob](/packs/jobs/tools/#importjob), [jobSummary](/packs/jobs/tools/#jobsummary), [recordAcceptance](/packs/jobs/tools/#recordacceptance), [myVisits](/packs/jobs/tools/#myvisits), [myJob](/packs/jobs/tools/#myjob), [markOnTheWay](/packs/jobs/tools/#markontheway), [markOnSite](/packs/jobs/tools/#markonsite), [markDone](/packs/jobs/tools/#markdone), [markMissed](/packs/jobs/tools/#markmissed), [addMaterial](/packs/jobs/tools/#addmaterial), [removeMaterial](/packs/jobs/tools/#removematerial), [addPhoto](/packs/jobs/tools/#addphoto), [removePhoto](/packs/jobs/tools/#removephoto), [setPricing](/packs/jobs/tools/#setpricing), [followQuote](/packs/jobs/tools/#followquote), [clockIn](/packs/jobs/tools/#clockin), [clockOut](/packs/jobs/tools/#clockout), [jobTime](/packs/jobs/tools/#jobtime), [proposeVariation](/packs/jobs/tools/#proposevariation), [approveVariation](/packs/jobs/tools/#approvevariation), [declineVariation](/packs/jobs/tools/#declinevariation), [withdrawVariation](/packs/jobs/tools/#withdrawvariation), [writeWorkDone](/packs/jobs/tools/#writeworkdone), [startApproval](/packs/jobs/tools/#startapproval), [startSignOff](/packs/jobs/tools/#startsignoff) |   |   |   |   |
| `jobs:schedule` | [importVisit](/packs/jobs/tools/#importvisit), [bookVisit](/packs/jobs/tools/#bookvisit), [bookDays](/packs/jobs/tools/#bookdays), [crewDays](/packs/jobs/tools/#crewdays), [moveTimes](/packs/jobs/tools/#movetimes), [moveVisit](/packs/jobs/tools/#movevisit), [cancelVisit](/packs/jobs/tools/#cancelvisit), [assignCrew](/packs/jobs/tools/#assigncrew), [assignCrewTeam](/packs/jobs/tools/#assigncrewteam), [removeCrew](/packs/jobs/tools/#removecrew), [visitsToArrange](/packs/jobs/tools/#visitstoarrange) |   |   |   |   |
| `jobs:crew` | [moveMyVisit](/packs/jobs/tools/#movemyvisit), [moveTimes](/packs/jobs/tools/#movetimes), [myVisits](/packs/jobs/tools/#myvisits), [myJob](/packs/jobs/tools/#myjob), [markOnTheWay](/packs/jobs/tools/#markontheway), [markOnSite](/packs/jobs/tools/#markonsite), [markDone](/packs/jobs/tools/#markdone), [markMissed](/packs/jobs/tools/#markmissed), [addMaterial](/packs/jobs/tools/#addmaterial), [removeMaterial](/packs/jobs/tools/#removematerial), [addPhoto](/packs/jobs/tools/#addphoto), [removePhoto](/packs/jobs/tools/#removephoto), [clockIn](/packs/jobs/tools/#clockin), [clockOut](/packs/jobs/tools/#clockout), [proposeVariation](/packs/jobs/tools/#proposevariation), [writeWorkDone](/packs/jobs/tools/#writeworkdone), [startApproval](/packs/jobs/tools/#startapproval), [startSignOff](/packs/jobs/tools/#startsignoff) |   |   | `jobs.crew` |   |
| `jobs:prices` | [addLine](/packs/jobs/tools/#addline), [editLine](/packs/jobs/tools/#editline), [approveLine](/packs/jobs/tools/#approveline), [voidLine](/packs/jobs/tools/#voidline), [priceJob](/packs/jobs/tools/#pricejob), [jobPrice](/packs/jobs/tools/#jobprice), [addPriceListLine](/packs/jobs/tools/#addpricelistline), [quoteFor](/packs/jobs/tools/#quotefor), [jobQuote](/packs/jobs/tools/#jobquote), [draftLabour](/packs/jobs/tools/#draftlabour), [unbilled](/packs/jobs/tools/#unbilled), [exportUnbilled](/packs/jobs/tools/#exportunbilled) | yes | yes |   | Jobs: see and set prices, costs and rates on jobs, approve and void lines, and download what is unbilled |

## Roles

### Crew (`jobs.crew`)

Works on customers' jobs: sees the jobs, visits and sites they have a place on, from a week before the visit to a week after, and the name and phone of the customer and the tenant there, marks a visit on the way, on site and done, records materials and proposes extra work. Sees no prices.

|  |  |
| --- | --- |
| Permissions | `jobs:crew` |
| Reads | `jobs.job`, `jobs.visit`, `jobs.assignment`, `jobs.visittype` |

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [importVisit](/packs/jobs/tools/#importvisit) |   | yes |   |   |
| [recordAcceptance](/packs/jobs/tools/#recordacceptance) | yes |   |   |   |
| [bookVisit](/packs/jobs/tools/#bookvisit) |   | yes |   |   |
| [bookDays](/packs/jobs/tools/#bookdays) |   | yes |   |   |
| [moveMyVisit](/packs/jobs/tools/#movemyvisit) | yes |   |   |   |
| [moveVisit](/packs/jobs/tools/#movevisit) |   | yes |   |   |
| [cancelVisit](/packs/jobs/tools/#cancelvisit) |   | yes |   |   |
| [assignCrew](/packs/jobs/tools/#assigncrew) |   | yes |   |   |
| [assignCrewTeam](/packs/jobs/tools/#assigncrewteam) |   | yes |   |   |
| [removeCrew](/packs/jobs/tools/#removecrew) |   | yes |   |   |
| [markOnTheWay](/packs/jobs/tools/#markontheway) | yes |   |   |   |
| [markOnSite](/packs/jobs/tools/#markonsite) | yes |   |   |   |
| [markDone](/packs/jobs/tools/#markdone) | yes |   |   |   |
| [markMissed](/packs/jobs/tools/#markmissed) | yes |   |   |   |
| [removeMaterial](/packs/jobs/tools/#removematerial) | yes |   |   |   |
| [addPhoto](/packs/jobs/tools/#addphoto) | yes |   |   |   |
| [removePhoto](/packs/jobs/tools/#removephoto) | yes |   |   |   |
| [editLine](/packs/jobs/tools/#editline) |   | yes |   |   |
| [approveLine](/packs/jobs/tools/#approveline) |   | yes |   |   |
| [voidLine](/packs/jobs/tools/#voidline) |   | yes |   |   |
| [clockIn](/packs/jobs/tools/#clockin) | yes |   |   |   |
| [clockOut](/packs/jobs/tools/#clockout) | yes |   |   |   |
| [jobTime](/packs/jobs/tools/#jobtime) | yes |   |   |   |
| [draftLabour](/packs/jobs/tools/#draftlabour) | yes |   |   |   |
| [approveVariation](/packs/jobs/tools/#approvevariation) | yes |   |   |   |
| [declineVariation](/packs/jobs/tools/#declinevariation) | yes |   |   |   |
| [withdrawVariation](/packs/jobs/tools/#withdrawvariation) |   | yes |   |   |
| [startApproval](/packs/jobs/tools/#startapproval) | yes |   |   |   |
| [startSignOff](/packs/jobs/tools/#startsignoff) | yes |   |   |   |
| [exportUnbilled](/packs/jobs/tools/#exportunbilled) | yes |   |   |   |
