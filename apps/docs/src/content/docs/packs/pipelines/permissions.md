---
title: "Pipelines: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `pipelines:setup` | [stepRemove](/packs/pipelines/tools/#stepremove), [moveRemove](/packs/pipelines/tools/#moveremove) |   |   |   |   |

## Roles

This pack declares no roles.

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [stepRemove](/packs/pipelines/tools/#stepremove) |   | yes |   |   |
| [moveRemove](/packs/pipelines/tools/#moveremove) |   | yes |   |   |
