---
title: "Community: settings"
sidebar:
  label: "Settings"
  order: 6
editUrl: false
---

Settings are typed, edited in Settings → Extensions. They are about the place `community` of the menu. A setting that is a person's to change waits for a person when anyone else changes it.

| Setting | Type | Label | Default | Limits | Description |
| --- | --- | --- | --- | --- | --- |
| `on` | `boolean` | Customers' posts | `false` | a person's to change | People post, comment and like. Off, only the business's news shows. Before you turn it on, have a lawyer look at your age rule and at who answers for what people post. |
| `chats` | `boolean` | Chat in groups | `false` | a person's to change | You make the groups. Turn a chat on in each group that should have one. Off, every chat is closed, and nothing in them is deleted. Before you turn it on, have a lawyer look at your age rule. |
| `childrenPhotos` | `boolean` | Photos in children's chats | `false` | a person's to change | Parents and staff members can send photos in the chat of a children's class. Before you turn it on, have a lawyer look at photos of children. |
| `clearOldChats` | `boolean` | Delete old chat messages | `false` | a person's to change | Deletes what was said in a group chat after the number of months below. A reported message stays until you answer the report. It can't be undone. Before you turn it on, have a lawyer look at how long you must keep messages. |
| `keepChatsMonths` | `number` | Keep chat messages for this many months | `24` | min 1; max 120; a person's to change |   |
| `likeAndComment` | `boolean` | Like and comment | `true` |   | People like and comment on posts. |
| `postToHome` | `boolean` | Post to everyone | `true` |   | People post to everyone. Off, they post in their groups only. |
| `sharePhotos` | `boolean` | Share photos | `true` | a person's to change | People add photos to their posts. Off, only the business does. |
| `holders` | `boolean` | Only people with a plan or pass | `true` | a person's to change | Only someone with a plan or pass that is running reads and posts. |
| `hideAfter` | `number` | Hide a post for everyone after this many reports | `2` | min 1; max 3; a person's to change | It stays hidden until one of you looks. |
| `blockedWords` | `text` | Words you added to the blocked list |   | a person's to change | Words or phrases with commas between them, refused beside the starter list. |
| `allowedWords` | `text` | Words you allow from the starter list |   | a person's to change | Words or phrases with commas between them. |
| `houseRules` | `text` | House rules | `"Be kind. Talk to people here as you would in the room.\nOnly post photos of people who said yes.\nNo selling.\nThe business's team can read the group chats."` | a person's to change | Shown once, the first time someone posts. One rule on each line. |
| `contact` | `text` | How people reach you |   |   | An email address or a phone number, shown under Community for anyone worried about a post. |
