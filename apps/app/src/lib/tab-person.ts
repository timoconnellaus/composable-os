// Whose tab this is. What a tab keeps for a refresh (`sessionStorage`: a program's change that was
// not saved yet) outlives a sign-out and a session that ran out, so the same person finds it again;
// another person signing in on the tab must not, and it must never be saved as theirs.

const PERSON = "cos.tab.person";

/** Empties the tab's storage when the last person signed in on it was someone else. */
export function keepTabFor(userId: string, storage: Storage): void {
  const last = storage.getItem(PERSON);
  if (last === userId) return;
  if (last !== null) storage.clear();
  storage.setItem(PERSON, userId);
}
