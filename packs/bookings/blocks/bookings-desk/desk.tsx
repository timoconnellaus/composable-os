// Book someone in, as a screen of its own (stage 86 step 2): the front desk's and a coach's way
// to put a name into a class. Type a name, see who is on file with what they hold, tap them, tap
// the class. The work is the `BookIn` part the class list's block holds, which a roll's sheet
// uses too, so booking someone in is the same wherever it is done.
import { BookIn, type BookInHooks } from "../bookings-class-list/book-in.tsx";
import { type Glossary, useWords } from "../bookings-class-list/words.ts";

/** The screen as the product's admin shows it (stage 47): the pack's hooks and the glossary. */
export function FrontDesk({ bookings, glossary }: { bookings: BookInHooks; glossary?: Glossary }) {
  const t = useWords(glossary);
  return (
    <div className="max-w-xl">
      <BookIn bookings={bookings} t={t} glossary={glossary} />
    </div>
  );
}
