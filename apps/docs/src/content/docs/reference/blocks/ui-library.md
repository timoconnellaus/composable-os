---
title: "ui-library"
description: "A library, and a catalogue (stage 86 Part G; the \"library\" and \"catalogue\" patterns of U35; L1 to L3, L6): things kept and picked from."
editUrl: false
---

A library, and a catalogue (stage 86 Part G; the "library" and "catalogue" patterns of U35; L1 to L3, L6): things kept and picked from. A search field and a filter for each attribute people choose by, each value with how many have it (L1); rows that say enough to pick the right one, with a thumbnail where the thing has a picture (L2); the one open beside the list marked, the list staying put (L3). A catalogue of things sold is the same library as tiles: the picture, the name, and a line for its price or state. Plain text throughout: colour is the caller's, for what needs attention only (U34.8). It fetches nothing and holds no words: every label comes in from the caller's message file (U32). What a library filters by and how its values are counted is the client package's (`facetsOf`, `libraryFilter`, `facetCounts`, `thumbnailOf`).

<img class="cos-screen" src="/screens/ui-library.png" alt="ui-library, drawn with dummy data" width="760" height="1037" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add ui-library` |
| Files | `library.tsx`, `LICENSE` |
| Depends on | [ui-button](/reference/blocks/ui-button/), [ui-dropdown-menu](/reference/blocks/ui-dropdown-menu/), [ui-input](/reference/blocks/ui-input/), [ui-utils](/reference/blocks/ui-utils/) |
| Packages | `lucide-react` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [blocks/ui-library](https://github.com/timoconnellaus/composable-os/tree/main/blocks/ui-library).
