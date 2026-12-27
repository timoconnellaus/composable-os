---
title: "wording.* operations"
description: "The core operations named wording.*"
sidebar:
  label: "wording"
editUrl: false
---

## wording.numbers

The numbers this business's own words may state and what each says now: {free cancel time} in a house rule, a "Good to know" line or a paper people sign is always the number in its settings. With `texts`, those texts with the numbers put in; with `of`, one record's own numbers first (a class type with its own free cancel time). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Also | host-internal (`hostInternal`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `texts` | array of string |   | at most 200, default `[]` |   |
| `of` | object |   |   | A record that may have numbers of its own |
| `of.object` | string | yes | min length 1, max length 81 |   |
| `of.id` | string | yes | min length 1, max length 64 |   |
| `at` | object |   |   | A record at a location (a class): the numbers as they are there |
| `at.object` | string | yes | min length 1, max length 81 |   |
| `at.id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `numbers` | array of object | yes |   |   |
| `numbers[].name` | string | yes |   |   |
| `numbers[].words` | string | yes |   |   |
| `numbers[].label` | string | yes |   |   |
| `texts` | array of string | yes |   | The texts given, in order, with the numbers put in |
