// What signs the addresses of members' photos (stage 150, ADR 2102): keys derived from the client's
// staff auth secret, for that client alone.
import { type PhotoLinks, photoLinks } from "@composable-os/core";

/** `{ photoLinks }` for a context, or nothing on a host with no auth secret. */
export function photoLinksEntry(env: { BETTER_AUTH_SECRET?: string; COS_CLIENT_ID?: string }): {
  photoLinks?: PhotoLinks;
} {
  const secret = env.BETTER_AUTH_SECRET;
  return secret ? { photoLinks: photoLinks({ secret, client: env.COS_CLIENT_ID ?? "" }) } : {};
}
