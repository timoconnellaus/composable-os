---
title: "Memberships: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `memberships:passes` | [givePass](/packs/memberships/tools/#givepass), [voidPass](/packs/memberships/tools/#voidpass), [movePass](/packs/memberships/tools/#movepass) |   | yes |   |   |
| `memberships:plans` | [savePassType](/packs/memberships/tools/#savepasstype), [savePlan](/packs/memberships/tools/#saveplan), [roomPlans](/packs/memberships/tools/#roomplans), [roomPlansSave](/packs/memberships/tools/#roomplanssave) |   | yes |   |   |

## Roles

This pack declares no roles.

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [givePass](/packs/memberships/tools/#givepass) | yes |   |   |   |
| [voidPass](/packs/memberships/tools/#voidpass) | yes |   |   |   |
| [savePassType](/packs/memberships/tools/#savepasstype) |   | yes |   |   |
| [movePass](/packs/memberships/tools/#movepass) | yes |   |   |   |
| [savePlan](/packs/memberships/tools/#saveplan) |   | yes |   |   |
| [roomPlansSave](/packs/memberships/tools/#roomplanssave) | yes |   |   |   |
