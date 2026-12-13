# AWS move: the open questions

The questions left in the stage specs after ADR 1310, answered 2026-12-14. Recorded as ADR 1310 decisions 34 to 40 and applied to stages 68 to 74 and 97.

## Decided
- **34. Stage 70: plain Docker on the box, driven by SSM Run Command** (not ECS). Fewer moving parts on one box.
- **35. Stage 70: client domains are CloudFront tenants;** a distribution per domain only if step 1 finds tenants unfit.
- **36. Stage 73: Telnyx for text messages,** because calls come later and Telnyx does both under one account. Google calendar first, then Microsoft. Start the Australian number's business identity check early.
- **37. Stage 74: a notice carries its topic** (an id, never content), so a phone hears only about its own records. Amends decision 16 (kind only).
- **38. Stage 74: Front desk, Class list, the appointments day view and the roster go live;** the till and the door's check-in list in their own stages.
- **39. Stage 97: no window.** The cut-over runs as soon as it's ready, with approval of each live step; no one uses the live fleet.
- **40. Stages 68 to 74 and 97 are agreed** for building. Stage 68 step 1 is next.
