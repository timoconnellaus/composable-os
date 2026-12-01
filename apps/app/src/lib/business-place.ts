// Where the business is (Settings → General): its time zone, and its country when one is set,
// for the place pickers to list first and to say what an empty field means (U22). The likely
// country, from the zone (`Australia/Sydney` is in Australia), only orders the list: what the
// host fills in is the setting alone.
import { countryOfZone } from "@composable-os/ui/lib/places";
import { useOp } from "#/lib/query";

export interface BusinessPlace {
  /** The business's IANA zone, once read. */
  zone: string | null;
  /** The business's country (ISO code), when Settings → General has one. */
  country: string | null;
  /** The country set, else the one its zone is in: listed first. */
  likelyCountry: string | null;
}

export function useBusinessPlace(): BusinessPlace {
  const settings = useOp("settings.get", {}, { staleTime: 5 * 60_000 });
  const zone = settings.data?.timezone ?? null;
  const country = settings.data?.country ?? null;
  return { zone, country, likelyCountry: country ?? countryOfZone(zone) };
}
