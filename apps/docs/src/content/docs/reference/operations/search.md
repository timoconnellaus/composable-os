---
title: "search.* operations"
description: "The core operations named search.*"
sidebar:
  label: "search"
editUrl: false
---

## search.global

Search everything by name, email, domain or text: people (names, emails), organisations (name, domains), activities (subject, body), tasks (title, notes) and every pack's records (by name). Every word must match the start of a word in the record, so partial input works ('ada lov', 'acme.co'); a word of three letters or more also finds people whose name holds it ('ess' finds Jess). People named as typed come first, each with what they hold; then other matches by how well the name matches; bookings, notes and set-up items last, at most three. related adds up to three hits related by meaning after the word matches, never when nothing matched. Restrict with objects. Returns typed hits with title, subtitle, how each matched and highlighted parts. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `query` | string | yes | max length 200 | What the user typed |
| `objects` | array of string |   | at least 1, at most 50 | Object types to search (default all, including extension objects) |
| `limit` | integer |   | ≥ 1, ≤ 50, default `20` |   |
| `related` | boolean |   | default `false` | Also hits related by meaning, after the word matches (slower: ask once typing pauses) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `hits` | array of object | yes |   |   |
| `hits[].object` | string | yes |   | person, organisation, activity, task or &lt;extension&gt;.&lt;object&gt; |
| `hits[].id` | string | yes |   |   |
| `hits[].title` | string | yes |   |   |
| `hits[].subtitle` | string or null | yes |   |   |
| `hits[].titleHighlight` | array of object | yes |   |   |
| `hits[].titleHighlight[].text` | string | yes |   |   |
| `hits[].titleHighlight[].match` | boolean | yes |   |   |
| `hits[].snippet` | array of object or null | yes |   |   |
| `hits[].snippet.text` | string | yes |   |   |
| `hits[].snippet.match` | boolean | yes |   |   |
| `hits[].match` | `"exact"`, `"prefix"`, `"substring"`, `"text"`, `"meaning"` | yes |   | How it matched: a word of its name is a typed word (exact), starts with one (prefix), holds the typed letters (substring), only its other text matched (text), or it is related by meaning (only when asked for, and only after word matches) |
| `hits[].holds` | array of object | yes |   | A person's: each pass or membership they hold now. Empty for other records |
| `hits[].holds[].object` | string | yes |   |   |
| `hits[].holds[].id` | string | yes |   |   |
| `hits[].holds[].kind` | string | yes |   |   |
| `hits[].holds[].title` | string or null | yes |   |   |

## search.hybrid

Search by meaning as well as words: full-text matches and semantic (embedding) matches merged and ranked together, so 'customers worried about pricing' finds notes that never use those words. Use it for natural-language questions; search.global is faster for names as you type. withText adds each hit's indexed text (for answering from the results). Falls back to full-text only when semantic search is not configured. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `query` | string | yes | min length 1, max length 500 |   |
| `objects` | array of string |   | at least 1, at most 50 |   |
| `limit` | integer |   | ≥ 1, ≤ 30, default `10` |   |
| `withText` | boolean |   | default `false` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `hits` | array of object | yes |   |   |
| `hits[].object` | string | yes |   | person, organisation, activity, task or &lt;extension&gt;.&lt;object&gt; |
| `hits[].id` | string | yes |   |   |
| `hits[].title` | string | yes |   |   |
| `hits[].subtitle` | string or null | yes |   |   |
| `hits[].titleHighlight` | array of object | yes |   |   |
| `hits[].titleHighlight[].text` | string | yes |   |   |
| `hits[].titleHighlight[].match` | boolean | yes |   |   |
| `hits[].snippet` | array of object or null | yes |   |   |
| `hits[].snippet.text` | string | yes |   |   |
| `hits[].snippet.match` | boolean | yes |   |   |
| `hits[].score` | number | yes |   |   |
| `hits[].matchedBy` | array of `"text"`, `"meaning"` | yes |   |   |
| `hits[].text` | string |   |   |   |
| `semantic` | boolean | yes |   |   |
