// A name typed by one person goes into the business's email to another (stage 163, ADR 2232), and a
// mail app turns anything like a web address into a link. So such a name is refused where it is
// typed for that email, and left out of the words where it is on file already.
const SCHEME = /[a-z][a-z0-9+.-]*:\/\/|\bwww\b/iu;
/** Two words joined by a full stop, of any script: "evil.example", and "St.John" too. */
const JOINED = /[\p{L}\p{N}][.\u3002\uff0e\uff61]\p{L}[\p{L}\p{N}-]/u;

/** Whether a mail app could show part of `name` as a link. "J.R. Smith" and "St. John" are names. */
export const hasWebAddress = (name: string): boolean => {
  // What a reader doesn't see can't hide one.
  const seen = name.normalize("NFKC").replace(/\p{Cf}/gu, "");
  return SCHEME.test(seen) || JOINED.test(seen) || seen.includes("@");
};

/** `name` where it is safe in an email, else `instead`. */
export const mailName = (name: string, instead: string): string =>
  name && !hasWebAddress(name) ? name : instead;
