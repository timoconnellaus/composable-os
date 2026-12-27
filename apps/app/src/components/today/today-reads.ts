// What Today reads as it opens (docs/ui-rules.md U54), for the person it is: today-page.tsx's parts,
// each only where this person's Today has it, and the packs' screens on it.
import { type PageRead, read } from "#/lib/page-reads";
import { readMyPlaces, todayScreenRefs } from "#/lib/places";
import { EACH_OPENING_MS } from "#/lib/query";
import { browserTimeZone } from "#/lib/time-zones";
import { AWAITING_REVIEW } from "../approvals/awaiting-review.tsx";
import { isBuiltScreen, prepareScreen, readMyScreens } from "../screens/screens.tsx";

interface Reader {
  user: { id: string };
  isAdmin: boolean;
  packRole: { name: string } | null;
  navPermissions: readonly string[];
}

export function todayReads(reader: Reader): (PageRead | false)[] {
  const { user, isAdmin, packRole, navPermissions } = reader;
  const screens: PageRead = async (client) => {
    const [{ places }, mine] = await Promise.all([
      readMyPlaces(client, user.id),
      readMyScreens(client, user.id),
    ]);
    const refs = todayScreenRefs(places);
    await Promise.all(
      mine.screens
        .filter((s) => refs.includes(`${s.pack}/${s.key}`) && isBuiltScreen(s.pack, s.key))
        .map((screen) =>
          prepareScreen(client, screen, { reader, words: mine.words, ahead: false }),
        ),
    );
  };
  return [
    read("today.get", {}),
    screens,
    navPermissions.includes("agreements:health") && read("health.waiting", {}),
    !packRole && ((client) => read("task.listMine", { timezone: browserTimeZone() })(client)),
    !packRole && read("approval.list", AWAITING_REVIEW, { staleTime: EACH_OPENING_MS }),
    !packRole && isAdmin && read("setup.status", {}),
  ];
}
