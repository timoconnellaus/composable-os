---
title: "Community: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `community:chats` | [staffChats](/packs/community/tools/#staffchats), [staffChatOpen](/packs/community/tools/#staffchatopen), [staffSay](/packs/community/tools/#staffsay) |   |   | `community.staffmember` |   |
| `community:check` | [toCheck](/packs/community/tools/#tocheck), [checkItem](/packs/community/tools/#checkitem), [removeIt](/packs/community/tools/#removeit), [putBack](/packs/community/tools/#putback), [removeAndPause](/packs/community/tools/#removeandpause), [endPause](/packs/community/tools/#endpause), [starterWords](/packs/community/tools/#starterwords) | yes | yes |   | Community: look at what was reported, remove it or put it back |

## Roles

### Staff member (`community.staffmember`)

Community: reads the group chats, a children's class chat too, and writes in them under their first name, marked Staff; no reports, posts or settings.

|  |  |
| --- | --- |
| Permissions | `community:chats` |
| Reads | no records |

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [staffSay](/packs/community/tools/#staffsay) |   | yes |   |   |
| [gymPost](/packs/community/tools/#gympost) |   | yes |   |   |
| [changeGymPost](/packs/community/tools/#changegympost) |   | yes |   |   |
| [takeDownGymPost](/packs/community/tools/#takedowngympost) |   | yes |   |   |
| [removeIt](/packs/community/tools/#removeit) | yes |   |   |   |
| [putBack](/packs/community/tools/#putback) | yes |   |   |   |
| [removeAndPause](/packs/community/tools/#removeandpause) | yes |   |   |   |
| [endPause](/packs/community/tools/#endpause) | yes |   |   |   |
| [saveChallenge](/packs/community/tools/#savechallenge) |   | yes |   |   |
| [callOffChallenge](/packs/community/tools/#calloffchallenge) |   | yes |   |   |
| [addToChallenge](/packs/community/tools/#addtochallenge) |   | yes |   |   |
| [takeOutOfChallenge](/packs/community/tools/#takeoutofchallenge) |   | yes |   |   |
| [putCountRight](/packs/community/tools/#putcountright) |   | yes |   |   |
| [messageChallenge](/packs/community/tools/#messagechallenge) |   | yes |   |   |
| [givePrizes](/packs/community/tools/#giveprizes) | yes |   |   |   |
| [undoPrize](/packs/community/tools/#undoprize) | yes |   |   |   |
| [shoutOutChallenge](/packs/community/tools/#shoutoutchallenge) | yes |   |   |   |
