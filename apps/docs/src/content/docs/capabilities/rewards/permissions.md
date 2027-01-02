---
title: "Rewards: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`reward.settings`](/reference/operations/reward/#rewardsettings), [`reward.list`](/reference/operations/reward/#rewardlist), [`me.friends`](/reference/operations/me/#mefriends), [`me.rewards`](/reference/operations/me/#merewards), [`me.perks`](/reference/operations/me/#meperks), [`me.perks.code`](/reference/operations/me/#meperkscode), [`friend.page`](/reference/operations/friend/#friendpage) | `friend.page` |
| `settings:manage` | [`reward.updateSettings`](/reference/operations/reward/#rewardupdatesettings) | `reward.updateSettings` |
| `orders:discount` | [`reward.takeBack`](/reference/operations/reward/#rewardtakeback) | `reward.takeBack` |
| `records:write` | [`reward.handOver`](/reference/operations/reward/#rewardhandover), [`reward.shoutOut`](/reference/operations/reward/#rewardshoutout), [`reward.step`](/reference/operations/reward/#rewardstep), [`me.friends.link`](/reference/operations/me/#mefriendslink), [`me.friends.use`](/reference/operations/me/#mefriendsuse), [`me.friends.visit`](/reference/operations/me/#mefriendsvisit), [`me.rewards.seen`](/reference/operations/me/#merewardsseen), [`friend.join`](/reference/operations/friend/#friendjoin), [`friend.visit`](/reference/operations/friend/#friendvisit) | `friend.join`, `friend.visit` |
