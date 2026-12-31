---
title: "courses-catalogue"
description: "The course catalogue for a studio's site (stage 42): courses by theme and level, and bundles, with their prices."
editUrl: false
---

The course catalogue for a studio's site (stage 42): courses by theme and level, and bundles, with their prices. What is published and what it costs are the host's (`useCatalogue`); this lays them out.

<img class="cos-screen" src="/screens/courses-catalogue.png" alt="courses-catalogue, drawn with dummy data" width="1024" height="1927" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | [courses](/packs/courses/screens/) |
| Add it | `cos add courses-catalogue` |
| Files | `catalogue.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-card](/reference/blocks/ui-card/), [ui-field](/reference/blocks/ui-field/), [ui-empty-state](/reference/blocks/ui-empty-state/), [ui-page-skeleton](/reference/blocks/ui-page-skeleton/) |
| Packages | `@composable-os/pack-courses` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`x.courses.catalogue`](/packs/courses/tools/#catalogue)

Source: [packs/courses/blocks/courses-catalogue](https://github.com/timoconnellaus/composable-os/tree/main/packs/courses/blocks/courses-catalogue).
