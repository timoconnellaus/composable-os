# Design interviews with FigCraft mockups, in Multica and Orca

**Goal.** Interview the owner the way kim does now, but draw the mockups in FigCraft from the library's real components, not in HTML. It runs natively in Multica and in Orca. kim stays the backend.

## Decisions

**Shape**
- **kim stays the backend.** An interview lives in kim. Multica, Orca, kim web and the phone are windows onto it.
- **Answering happens in Multica, Orca, kim web and on the phone.** Answering inside FigCraft (a kim plugin) is parked; its mockups are kept in this interview.

**FigCraft**
- **Local only, no AWS.** figcraft-server runs on the agent's Mac, on loopback only, with `max_file_mb` raised (256). This replaces the earlier pick of the AWS box.
- **The agent draws with the real components.** It joins the server headless and draws from the worktree's `design/library.figcraft`. On joining a file published from another worktree, it adds its own library, which re-points the link.
- **The master copy** is the live server file while drafting. The agreed version is saved into `design/` with `file.saveAs`, checked with `check.mjs` and committed.
- **The live file is only at the agent's Mac.** You open it in FigCraft desktop or an Orca browser tab, and you and the agent are in one live session.
- **kim is the cross-device view.** Away from the agent's Mac (the other Mac, Multica, the phone), you review in kim, and the agent turns your picks and pins into edits.

**kim**
- **A new `figcraft` artifact kind.** The agent exports each frame as a picture plus a map of its layers. kim draws it at 1280, 834 and 390, a pin lands on a layer, and an Open in FigCraft link goes to the live file.
- **One comment thread.** kim pins and FigCraft comments mirror each other: the agent does the mirroring, and each pin carries a layer id.

**Multica**
- **The kim embed now, a Multica plugin panel later.** The embed uses Multica's own design (Inter, its type steps and tokens) and is kept compact. The plugin panel on the issue comes once Multica's plugins reach us.
- **Embed layout B, the compact list.** Answered questions show as one-line rows. The current question is open with its frames. The rest are below with Accept recommended, and a chat box sits at the foot.
- **Multica chat.** The Chat agent opens a kim interview and embeds it in the chat. When it's agreed, the agent makes the issue, carrying the plan, the frames and the interview link.

**Orca**
- **Both surfaces.** Orca's chat pickers (AskUserQuestion) for quick questions; a kim plugin for design interviews.
- **The plugin is a custom editor plus a worker,** opened as an editor tab beside the agent's terminal (layout A). The worker talks to kim, opens the tab when the agent starts an interview, and wakes the agent.

## Rules for every surface
- **A frame is the option.** When an option has a FigCraft frame, you pick the frame. There's no second list of the same options.
- **Commenting is its own mode,** so tapping a frame never does two things.
- **Each surface uses its host's design:** Multica's tokens in Multica, kept compact; Orca's theme in Orca.

## Test: local server, repo library (2026-12-14, passed)
figcraft-server 0.20 ran in a container on the M5, on loopback only. The headless agent was confined to a test folder and allowed only that server.
- **Publish works,** but `gym.figcraft` (28 MB of document) is over the default 64 MiB message limit. Raising `max_file_mb` to 256 worked.
- **Wait for live before drawing.** Edits are refused while the upload finishes.
- **A fresh agent joined by the edit link and placed real library parts** (Button, Badge). They're linked instances, with their variables bound to the library.
- **Another worktree:** with the publisher's library gone, `library.add` of the worktree's own library re-pointed it, with no duplicate.
- **`file.saveAs` into `design/apps/` wrote `../library.figcraft`.** `check.mjs` gave exactly the same result as on the untouched file (exit 0).
- **Not tested yet:** FigCraft desktop or the browser build joining the local server for your live view.

## Build plan

**kim (keep-it-moving)**
1. **The `figcraft` artifact kind.**
   - Source: frame pictures, a layer map and the live link.
   - A viewer page that speaks `kim-pick`, so pins name layers.
   - CLI: `artifact add --kind figcraft`, plus screenshot support.
   - A frame is the option in choice questions.
2. **The Multica embed redesign:** layout B in Multica's tokens, compact, with light and dark themes.
3. **The Orca plugin.**
   - A custom editor (layout A) and a trusted worker. The worker syncs with kim, opens the tab, wakes the agent, and shows a waiting dot.
   - Built with `orca plugin dev watch` shots and checked against the mockup.

**composable-os**
4. **An ADR for the design flow:** a local figcraft-server, kim as the cross-device view, and the master copy rule. It amends ADR 1120 and drops FigCraft from ADR 1310 / stage 70.
5. **The design skill rewritten around the flow** (`design-screens`, `design/README.md`).
   - Start the server and join headless; add the worktree's library; wait for live.
   - Draw the options; export to kim; mirror comments.
   - Save the agreed version into `design/` and run `check.mjs`.
6. **A server setup script for each Mac.** It runs the Linux binary in a container, on loopback only, with `max_file_mb` raised and a data folder outside the repo, and keeps it up.
7. **Multica agents.**
   - Clarify uses the new embed and the `figcraft` kind.
   - The Chat agent opens interviews in chat and makes issues from them.

**Next test, with you:** an agent draws while you watch the same file live in FigCraft desktop on the agent's Mac.

## Parked
- **Answering inside FigCraft:** a kim plugin, with a sidebar panel and cards beside frames. Mockups are kept in this interview.
- **A Multica plugin panel:** waits on Multica's `plugins_v1` flag.
- **A hosted figcraft-server:** only if a live file away from the agent's Mac turns out to matter.
