// Every shared module on the Gym product, in its own words (products/src/testing/modules.ts).
import { gym } from "../../gym/product.ts";
import { modulesTest } from "../../src/testing/modules.ts";

modulesTest(gym, {
  words: ["tradie", "tradesperson", "plumb", "electrician", "apprentice"],
  except: ["jobs"],
});
