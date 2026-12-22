// The host's address lookup (ADR 1690) for an address field in a client app: the two calls the
// shared field makes, from a generated client that holds them. A client that does not (an older
// one, or a product without them) gives none, and the field is typed by hand.

/** An address's parts as the host gives them: the one shape an address is stored in. */
export interface AddressParts {
  line1: string | null;
  line2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
}

/** What an address field calls: `address.suggest` as it is typed, `address.pick` once chosen. */
export interface AddressLookupCalls {
  suggest(query: { input: string; session: string; countries?: string[] }): Promise<{
    status: string;
    suggestions: { id: string; main: string; detail: string }[];
    attribution: string | null;
  }>;
  pick(query: { id: string; session: string }): Promise<{
    status: string;
    address: AddressParts | null;
  }>;
}

/** The lookup over `api`, or undefined when it does not hold both operations. */
export function addressLookupOf(api: {
  readonly operations: object;
  // biome-ignore lint/suspicious/noExplicitAny: any generated client fits; the two names are checked below.
  call: (name: any, input: any) => Promise<unknown>;
}): AddressLookupCalls | undefined {
  if (!("address.suggest" in api.operations) || !("address.pick" in api.operations)) {
    return undefined;
  }
  return {
    suggest: (query) =>
      api.call("address.suggest", query) as ReturnType<AddressLookupCalls["suggest"]>,
    pick: (query) => api.call("address.pick", query) as ReturnType<AddressLookupCalls["pick"]>,
  };
}
