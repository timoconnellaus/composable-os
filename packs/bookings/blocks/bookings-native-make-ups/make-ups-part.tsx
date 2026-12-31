// "You have 2 make-ups. Use one by Wed 31 Mar" on Home, under the next booking (stage 182): a row
// for the member and one for each child with a make-up to use, each opening what it can be used
// for. Nothing is drawn when nobody has one. No drawing shows it: it is made from the shared parts.
import { type BookingsHooks, haveWords, soonestWords } from "@composable-os/pack-bookings/client";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import type { TabPartContext } from "../native-base/tab-parts.tsx";
import { type MakeUpHooks, MakeUpsScreen } from "./make-ups-screen.tsx";

export type { MakeUpHooks } from "./make-ups-screen.tsx";

export function MakeUpsPart({
  bookings,
  context,
}: {
  bookings: MakeUpHooks & Pick<BookingsHooks, "useMakeUps">;
  context: Pick<TabPartContext, "from" | "show">;
}) {
  const people = bookings.useMakeUps().data?.people ?? [];
  if (!people.length) return null;
  return (
    <List>
      {people.map((person, i) => (
        <ItemRow
          key={person.personId}
          title={haveWords(person)}
          detail={soonestWords(person)}
          hasStatus={false}
          divider={i > 0}
          onPress={() =>
            context.show((onBack) => (
              <MakeUpsScreen
                bookings={bookings}
                personId={person.personId}
                back={context.from}
                onBack={onBack}
              />
            ))
          }
        />
      ))}
    </List>
  );
}
