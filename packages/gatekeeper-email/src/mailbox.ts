// A mailbox's address and its resource URL (ours, stage 73 step 6). A mailbox is a local part at
// the domain the deployment receives mail for (SES receiving); its resource URL is
// `<base>/mailbox/<name>` under the gatekeeper's own base, as upstream's Worker named it, so the
// configurator's pattern holds. The local-part rule is upstream's `validateEmailName`.

/** Checks and canonicalises a mailbox's local part (lower case). */
export function validateEmailName(
  value: string | null | undefined,
): { ok: true; emailName: string } | { ok: false; message: string } {
  const emailName = value?.trim().toLowerCase();
  if (!emailName) return { ok: false, message: "Choose an email address." };
  if (!/^[a-z0-9._+-]{1,64}$/.test(emailName)) {
    return {
      ok: false,
      message: "Use letters, numbers, dots, underscores, plus signs, or hyphens.",
    };
  }
  if (emailName.startsWith(".") || emailName.endsWith(".") || emailName.includes("..")) {
    return {
      ok: false,
      message: "Email names cannot start or end with a dot or contain consecutive dots.",
    };
  }
  return { ok: true, emailName };
}

/** The resource pattern under the gatekeeper's base URL (`<origin>/gatekeeper/email`). */
export function mailboxPattern(baseUrl: string): string {
  return `${baseUrl}/mailbox/:user`;
}

/** The resource URL of the mailbox `name`. */
export function mailboxUrl(baseUrl: string, name: string): string {
  const checked = validateEmailName(name);
  if (!checked.ok) throw new Error(checked.message);
  return `${baseUrl}/mailbox/${encodeURIComponent(checked.emailName)}`;
}

/** The mailbox a resource URL names, or throws. */
export function mailboxFromUrl(baseUrl: string, url: string): string {
  const prefix = `${baseUrl}/mailbox/`;
  if (typeof url !== "string" || !url.startsWith(prefix) || url.length > 1024) {
    throw new Error("Not a mailbox of this host's email gatekeeper.");
  }
  let name: string;
  try {
    name = decodeURIComponent(url.slice(prefix.length));
  } catch {
    throw new Error("The mailbox URL is not encoded properly.");
  }
  const checked = validateEmailName(name);
  if (!checked.ok) throw new Error(checked.message);
  return checked.emailName;
}

/** The local part of a recipient's address, lower case, or null when it is not an address. */
export function localPartOf(address: string): string | null {
  const at = address.lastIndexOf("@");
  if (at <= 0) return null;
  const checked = validateEmailName(address.slice(0, at));
  return checked.ok ? checked.emailName : null;
}
