---
title: "Levels and skills: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `levels:coach` | [sets](/packs/levels/tools/#sets), [people](/packs/levels/tools/#people), [person](/packs/levels/tools/#person), [find](/packs/levels/tools/#find), [tickSkill](/packs/levels/tools/#tickskill), [untick](/packs/levels/tools/#untick), [move](/packs/levels/tools/#move), [undoMove](/packs/levels/tools/#undomove), [grade](/packs/levels/tools/#grade), [undoGrade](/packs/levels/tools/#undograde), [holds](/packs/levels/tools/#holds) |   |   | `levels.staffmember` |   |
| `levels:setup` | [sets](/packs/levels/tools/#sets), [save](/packs/levels/tools/#save), [remove](/packs/levels/tools/#remove), [putBack](/packs/levels/tools/#putback) |   | yes |   | Levels: set up the levels and skills, and what each takes |

## Roles

### Staff member (`levels.staffmember`)

Levels: sees where everyone is on each set of levels, ticks skills and moves people up; does not change what a level takes.

|  |  |
| --- | --- |
| Permissions | `levels:coach` |
| Reads | no records |

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [save](/packs/levels/tools/#save) |   | yes |   |   |
| [remove](/packs/levels/tools/#remove) |   | yes |   |   |
| [putBack](/packs/levels/tools/#putback) |   | yes |   |   |
