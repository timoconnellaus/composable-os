---
title: "Signage: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Slide (`signage.slide`)

A poster a screen turns through: HTML for a 1920 by 1080 canvas, shown on its days, for its seconds. Never runs script; pictures from the media library only.

|  |  |
| --- | --- |
| Plural | Slides |
| Title field | `title` |
| Listed in | no menu: reached by links and search |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title | yes |   |   |
| `html` | `longText` | HTML |   | read-only | The slide itself. Written only by the slide tools, which refuse a script, an event attribute, a javascript: link, a frame or form, and a picture from outside the media library. |
| `enabled` | `boolean` | On the screens |   | default `false` | Off keeps it as a draft. |
| `order` | `number` | Order |   | default `100`; min 0; max 10000 | Where it comes in the turn: lower first. |
| `startsOn` | `date` | First day |   |   |   |
| `endsOn` | `date` | Last day |   |   |   |
| `seconds` | `number` | Seconds |   | min 5; max 300 | How long it shows; empty, each screen's interval. |
