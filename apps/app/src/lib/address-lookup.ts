// The staff app's side of the one address field (ADR 1690): the host's rules for places and its
// lookup, as `AddressField` takes them. Every screen that asks for an address passes these two.
import {
  COUNTRY_CODES,
  postcodeProblem,
  postcodeRuleOf,
  regionNamesOf,
} from "@composable-os/core/client";
import type { AddressLookup, AddressRules } from "@composable-os/ui/components/address-field";
import { callOp } from "#/lib/operations";

export const ADDRESS_RULES: AddressRules = {
  countries: COUNTRY_CODES,
  regionNamesOf,
  postcodeRuleOf,
  postcodeProblem,
};

export const addressLookup: AddressLookup = {
  suggest: (query) => callOp("address.suggest", query),
  pick: (query) => callOp("address.pick", query),
};
