---
title: "Rewards: operations"
sidebar:
  label: "Operations"
  order: 1
editUrl: false
---

The core operations that are this capability's (named `reward.`, `me.friends`, `me.rewards`, `me.perks`, `friend.`). Each links to its full reference, with its input and output.

| Operation | What it does | Audiences | Risk | Permission |
| --- | --- | --- | --- | --- |
| [`reward.settings`](/reference/operations/reward/#rewardsettings) | What the business gives: for bringing a friend (what each gets, how long the friend stays first, which plans count, the most in 12 months), a visit a customer can give away, milestones by visits or years, and perks from other businesses. All off until set. choices names the plans, passes and locations there are. Read-only. | `staff` | `read` | `records:read` |
| [`reward.updateSettings`](/reference/operations/reward/#rewardupdatesettings) | Change what the business gives (reward.settings): only the parts named, each given whole. A friend who has used a link already keeps what they were promised, and milestones count from the day they are turned on. Admins, and only a person: never the assistant, an MCP client or code. | `staff` | `write` | `settings:manage` |
| [`reward.list`](/reference/operations/reward/#rewardlist) | One person's rewards: the friends they brought and how far each has got, who brought them, the milestones they reached, and all they were given, newest first. Read-only. | `staff` | `read` | `records:read` |
| [`reward.takeBack`](/reference/operations/reward/#rewardtakeback) | Take back a reward somebody was given, with a reason kept for staff: one that is not used yet, or as much credit as they have not spent. Refused once it is on a payment. Only a person can do this. | `staff` | `write` | `orders:discount` |
| [`reward.handOver`](/reference/operations/reward/#rewardhandover) | Say that a gift a person earned (words, such as a T-shirt) was handed over at the desk. Refused when it was handed over or taken back already. | `staff` | `write` | `records:write` |
| [`reward.shoutOut`](/reference/operations/reward/#rewardshoutout) | From a pack's own code: the next milestone to post a shout-out for, marked as posted with this call. The host picks it and says the name, a first name and last initial, only for somebody who said yes to shout-outs and is grown. Null when there is none. | `staff` | `write` | `records:write` |
| [`reward.step`](/reference/operations/reward/#rewardstep) | Platform use only (the minute cron, as the host): move one friend, one reward or one milestone a step on. moved is false when there is nothing to do yet. | `staff` | `write` | `records:write` |
| [`me.friends`](/reference/operations/me/#mefriends) | Bringing a friend, as a signed-in customer: what each of you gets and when, your link, how far each friend has got (a first name only), and a visit you can give away. Read-only. | `customer` | `read` | `records:read` |
| [`me.friends.link`](/reference/operations/me/#mefriendslink) | Your own link to send a friend, as a signed-in customer: made the first time, the same one after that. | `customer` | `write` | `records:write` |
| [`me.friends.use`](/reference/operations/me/#mefriendsuse) | Say whose link you came through, as a signed-in customer who has not joined yet. Refused with the reason when you are a customer already, were one in the last two years, or used another friend's link first. | `customer` | `write` | `records:write` |
| [`me.friends.visit`](/reference/operations/me/#mefriendsvisit) | A link that gives a friend their own free visit, as a signed-in customer: the one not used yet, or a new one when you have one to give. It is for somebody new, and runs out. | `customer` | `write` | `records:write` |
| [`me.rewards`](/reference/operations/me/#merewards) | What you were given for a friend or a milestone, as a signed-in customer, newest first, and the milestone you just reached, until you close it. Read-only. | `customer` | `read` | `records:read` |
| [`me.rewards.seen`](/reference/operations/me/#merewardsseen) | Close the card about a milestone you reached, as a signed-in customer. | `customer` | `write` | `records:write` |
| [`me.perks`](/reference/operations/me/#meperks) | The offers from other businesses you may use, as a signed-in customer: by your plan, your location and how long you have been one. A code is not here: me.perks.code gives it. Read-only. | `customer` | `read` | `records:read` |
| [`me.perks.code`](/reference/operations/me/#meperkscode) | The code of one offer you may use, as a signed-in customer; null for one that is used by showing the screen. Judged afresh, and each showing is recorded. | `customer` | `write` | `records:read` |
| [`friend.page`](/reference/operations/friend/#friendpage) | The page a friend opens from a customer's link: the first name of who sent it, the business, and what it gives. Either for joining, or a free visit of their own. A wrong code is not found. Read-only. | `staff`, `customer`, `public` | `read` | `records:read` |
| [`friend.join`](/reference/operations/friend/#friendjoin) | Leave your first name and email from a customer's link, so that joining later counts for you both. The answer is the same for everybody: an email to that address says what is true. | `staff`, `customer`, `public` | `write` | `records:write` |
| [`friend.visit`](/reference/operations/friend/#friendvisit) | Take the free visit a customer's link gives, for somebody who has not been before: it goes on a record of your own, and an email says how to use it. Under 18, a parent or guardian arranges it at the desk. | `staff`, `customer`, `public` | `write` | `records:write` |
