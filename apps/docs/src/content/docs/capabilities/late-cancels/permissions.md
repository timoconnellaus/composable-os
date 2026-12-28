---
title: "Late cancels and no-shows: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`misses.preview`](/reference/operations/misses/#missespreview), [`misses.terms`](/reference/operations/misses/#missesterms), [`misses.mine`](/reference/operations/misses/#missesmine) |   |
| `records:write` | [`misses.letOff`](/reference/operations/misses/#missesletoff), [`misses.settle`](/reference/operations/misses/#missessettle) |   |
