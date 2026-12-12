---
title: "Signage: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `signage:screen` | [homeView](/packs/signage/tools/#homeview), [messageView](/packs/signage/tools/#messageview), [timerView](/packs/signage/tools/#timerview), [slidesView](/packs/signage/tools/#slidesview), [idleView](/packs/signage/tools/#idleview) |   |   |   |   |

## Roles

This pack declares no roles.

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [slides](/packs/signage/tools/#slides) |   |   |   | `screens:control` |
| [slideCheck](/packs/signage/tools/#slidecheck) |   |   |   | `screens:control` |
| [slideCreate](/packs/signage/tools/#slidecreate) |   |   |   | `screens:control` |
| [slideUpdate](/packs/signage/tools/#slideupdate) |   |   |   | `screens:control` |
| [slideRemove](/packs/signage/tools/#slideremove) |   |   |   | `screens:control` |
