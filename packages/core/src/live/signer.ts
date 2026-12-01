// What signs a live read's ticket for one client (stage 83, ADR 1030): the adapter makes one from
// the client's environment and hands it to the HTTP surface and the desk origin.
import { type LiveAnswer, type LiveCaller, liveTicketKey, signLiveTicket } from "./ticket.ts";

export interface LiveTicketSigner {
  sign(caller: LiveCaller, topics: readonly string[]): Promise<LiveAnswer>;
}

/** A signer for `client` ("" on a single client) under its staff auth secret. */
export function liveTicketSigner(input: {
  secret: string;
  client: string;
  clock?: () => number;
}): LiveTicketSigner {
  return {
    async sign(caller, topics) {
      return signLiveTicket(await liveTicketKey(input.secret), {
        client: input.client,
        caller,
        topics,
        now: (input.clock ?? Date.now)(),
      });
    },
  };
}
