// The demo gym's two locations, as the steps name them: the gym's own, which the host made, and the
// second (locations.ts). With two open, whatever happens somewhere has to say where.
import { type Find, type Ref, ref } from "@composable-os/demo-data";

export const HARBOUR = "location:harbour";
export const AT_HARBOUR: Ref = ref(HARBOUR);

/** The gym's own first location: used, never made, so Clear leaves it. */
export const AT_MAIN: Find = {
  $find: { key: "location:main", object: "location", where: { main: true }, kept: true },
};
