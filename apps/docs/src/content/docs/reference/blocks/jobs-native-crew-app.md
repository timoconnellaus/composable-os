---
title: "jobs-native-crew-app"
description: "The crew's phone app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/ the-crew-app.html): the tabs a trade's crew gets on the shared app shell (native-app)."
editUrl: false
---

The crew's phone app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/ the-crew-app.html): the tabs a trade's crew gets on the shared app shell (native-app). My day, Van stock when the app has the Stock screens, and Account, where an iPhone's maps app is changed. The app signs staff in (`staffSession`), makes the hooks and starts the shell: const tabs = useMemo(() =&gt; crewTabs({ jobs, vanStock: &lt;MyStockScreen … /&gt;, storage }), […]); &lt;AppShell session={staff} tabs={tabs} email={kept} onSignedIn={keep} onSignedOut={clear} /&gt;

<img class="cos-screen cos-screen-native" src="/screens/jobs-native-crew-app.png" alt="jobs-native-crew-app, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | [jobs](/packs/jobs/screens/) |
| Add it | `cos add jobs-native-crew-app` |
| Files | `crew-app.tsx`, `LICENSE` |
| Depends on | [jobs-native-my-day](/reference/blocks/jobs-native-my-day/), [native-app](/reference/blocks/native-app/), [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/pack-jobs`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

None.

Source: [packs/jobs/blocks/jobs-native-crew-app](https://github.com/timoconnellaus/composable-os/tree/main/packs/jobs/blocks/jobs-native-crew-app).
