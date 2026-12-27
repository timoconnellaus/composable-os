---
title: "Programs: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `programs:assign` | [assign](/packs/programs/tools/#assign), [classNext](/packs/programs/tools/#classnext), [classRefresh](/packs/programs/tools/#classrefresh), [classUnqueue](/packs/programs/tools/#classunqueue) |   |   | `programs.staffmember` |   |
| `programs:coach` | [today](/packs/programs/tools/#today), [sessionGet](/packs/programs/tools/#sessionget), [logAdd](/packs/programs/tools/#logadd), [logRemove](/packs/programs/tools/#logremove), [logUpdate](/packs/programs/tools/#logupdate), [sessionComplete](/packs/programs/tools/#sessioncomplete), [history](/packs/programs/tools/#history), [progress](/packs/programs/tools/#progress), [standing](/packs/programs/tools/#standing), [bankUsage](/packs/programs/tools/#bankusage), [levelSet](/packs/programs/tools/#levelset), [levelMove](/packs/programs/tools/#levelmove), [levels](/packs/programs/tools/#levels), [levelCounts](/packs/programs/tools/#levelcounts), [levelPick](/packs/programs/tools/#levelpick), [tests](/packs/programs/tools/#tests), [resultSave](/packs/programs/tools/#resultsave), [resultRemove](/packs/programs/tools/#resultremove), [workoutResult](/packs/programs/tools/#workoutresult), [scans](/packs/programs/tools/#scans), [clientScanAdd](/packs/programs/tools/#clientscanadd), [clientScanRemove](/packs/programs/tools/#clientscanremove), [targets](/packs/programs/tools/#targets), [clientTargetSave](/packs/programs/tools/#clienttargetsave), [clientTargetRemove](/packs/programs/tools/#clienttargetremove), [updates](/packs/programs/tools/#updates), [updateHistory](/packs/programs/tools/#updatehistory), [updateReply](/packs/programs/tools/#updatereply), [updateExcuse](/packs/programs/tools/#updateexcuse), [updateMessage](/packs/programs/tools/#updatemessage), [updateSetUps](/packs/programs/tools/#updatesetups), [updateSave](/packs/programs/tools/#updatesave) |   |   | `programs.staffmember` |   |
| `programs:bank` | [exercisesUpsert](/packs/programs/tools/#exercisesupsert), [progressionWrite](/packs/programs/tools/#progressionwrite) |   |   | `programs.staffmember` |   |
| `programs:screen` | [screenClass](/packs/programs/tools/#screenclass) |   |   |   |   |
| `programs:clients` | [clients](/packs/programs/tools/#clients), [clientProgram](/packs/programs/tools/#clientprogram), [clientRefresh](/packs/programs/tools/#clientrefresh), [clientUndo](/packs/programs/tools/#clientundo), [clientDid](/packs/programs/tools/#clientdid) |   |   |   |   |
| `programs:online` | [onlineList](/packs/programs/tools/#onlinelist), [onlineStartWaiting](/packs/programs/tools/#onlinestartwaiting), [keyDateSet](/packs/programs/tools/#keydateset) |   |   |   |   |

## Roles

### Staff member (`programs.staffmember`)

Clients: sees the clients they coach (an active program naming them their coach), their sessions, sets, history and progress, and logs sets and marks sessions for them; asks them for updates and answers them; sets and moves their levels on progressions; adds their test results, body scans and goals; builds and changes client programs (shared templates) and assigns them to their clients, and adds to the exercise bank and the progressions; no other clients, and no class programs.

|  |  |
| --- | --- |
| Permissions | `programs:coach`, `programs:assign`, `programs:bank` |
| Reads | `programs.assignment`, `programs.session`, `programs.exercise`, `programs.progression`, `programs.phase`, `programs.warmup`, `programs.test`, `programs.bodynumber`, `programs.update`, `programs.updatedue` |
| Only the People its holder looks after | `programs.update`, `programs.updatedue`, `programs.updateanswer`, `programs.assignment`, `programs.session`, `programs.log`, `programs.position`, `programs.move`, `programs.result`, `programs.scan`, `programs.target` |

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [classMove](/packs/programs/tools/#classmove) | yes |   |   |   |
| [clientScanAdd](/packs/programs/tools/#clientscanadd) | yes |   |   |   |
| [clientScanRemove](/packs/programs/tools/#clientscanremove) | yes |   |   |   |
| [clientTargetSave](/packs/programs/tools/#clienttargetsave) | yes |   |   |   |
| [clientTargetRemove](/packs/programs/tools/#clienttargetremove) | yes |   |   |   |
| [updates](/packs/programs/tools/#updates) | yes |   |   |   |
| [updateHistory](/packs/programs/tools/#updatehistory) | yes |   |   |   |
| [updateReply](/packs/programs/tools/#updatereply) | yes |   |   |   |
| [updateExcuse](/packs/programs/tools/#updateexcuse) | yes |   |   |   |
| [updateMessage](/packs/programs/tools/#updatemessage) | yes |   |   |   |
| [updateSave](/packs/programs/tools/#updatesave) | yes |   |   |   |
