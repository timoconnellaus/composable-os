---
title: "Reviews: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `reviews:ask` | [ask](/packs/reviews/tools/#ask), [cancelAsk](/packs/reviews/tools/#cancelask), [withdrawFor](/packs/reviews/tools/#withdrawfor) |   | yes |   | Reviews: ask people for a review, cancel an ask and record a withdrawal |
| `reviews:feedback` | [feedback](/packs/reviews/tools/#feedback) | yes | yes |   | Reviews: read what unhappy reviewers told the business privately |

## Roles

This pack declares no roles.

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [ask](/packs/reviews/tools/#ask) |   | yes |   |   |
| [withdrawFor](/packs/reviews/tools/#withdrawfor) | yes |   |   |   |
| [feedback](/packs/reviews/tools/#feedback) | yes |   |   |   |
