---
title: "Shop: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `shop:read` | [stockLevels](/packs/shop/tools/#stocklevels), [shelf](/packs/shop/tools/#shelf) |   | yes |   | Shop stock: see every variant's stock, what is held by orders being paid and what is low. |
| `shop:stock` | [stockLevels](/packs/shop/tools/#stocklevels), [shelf](/packs/shop/tools/#shelf) |   |   | `shop.stockroom` |   |
| `shop:fulfil` | [shipmentsToSend](/packs/shop/tools/#shipmentstosend), [markPacked](/packs/shop/tools/#markpacked), [markSent](/packs/shop/tools/#marksent), [markReady](/packs/shop/tools/#markready), [markCollected](/packs/shop/tools/#markcollected) |   | yes |   | Shop orders: see what is to pack, send or hand over, and mark it packed, sent, ready or collected. |
| `shop:lend` | [hires](/packs/shop/tools/#hires), [findPeople](/packs/shop/tools/#findpeople), [whatsOut](/packs/shop/tools/#whatsout), [lendOne](/packs/shop/tools/#lendone), [handOut](/packs/shop/tools/#handout), [giveBack](/packs/shop/tools/#giveback), [putBackOut](/packs/shop/tools/#putbackout), [longer](/packs/shop/tools/#longer), [hireChoices](/packs/shop/tools/#hirechoices) |   | yes |   | Shop hire: lend gear and lockers, take them back, and see who has what and when it is due. To choose who borrows, it finds anybody by name and shows their email address. |
| `shop:hireSetup` | [hires](/packs/shop/tools/#hires), [saveHire](/packs/shop/tools/#savehire) |   | yes |   | Shop hire: set up what can be hired, how many there are and what it costs. |

## Roles

### Stockroom (`shop.stockroom`)

Sees the items, the variants and their stock levels, for someone who only receives and counts stock. Nothing else: no people, orders, prices to change or settings.

|  |  |
| --- | --- |
| Permissions | `shop:stock` |
| Reads | `shop.item`, `shop.variant` |

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [saveHire](/packs/shop/tools/#savehire) | yes |   |   |   |
| [lendOne](/packs/shop/tools/#lendone) |   | yes |   |   |
