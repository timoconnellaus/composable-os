---
title: "Feedback: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `feedback:review` | [commentAdd](/packs/feedback/tools/#commentadd), [commentList](/packs/feedback/tools/#commentlist), [commentGet](/packs/feedback/tools/#commentget), [commentMove](/packs/feedback/tools/#commentmove), [commentDone](/packs/feedback/tools/#commentdone), [replyAdd](/packs/feedback/tools/#replyadd), [commentWait](/packs/feedback/tools/#commentwait) | yes | yes |   | Feedback: review the app on local development and staging, leave comments on its screens, and answer the questions about them |

## Roles

This pack declares no roles.

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [commentDone](/packs/feedback/tools/#commentdone) | yes |   |   |   |
