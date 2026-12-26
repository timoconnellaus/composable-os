// Someone's levels and skills on their own page (agreed mock-up:
// .kim/mockups/gym/levels-and-skills/mock.html, #move-someone-up).
import { type PersonHooks, PersonLevelsView } from "../levels-parts/person-view.tsx";

export function PersonLevels({ levels, personId }: { levels: PersonHooks; personId: string }) {
  return <PersonLevelsView levels={levels} personId={personId} />;
}
