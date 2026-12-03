// The product test on the fixture product (products/test/fixtures), whose setup has an upgrade
// entry that no shipped product's has yet: it reaches the running business that renamed every
// set-up record, and nothing else changes. Not a shipped product: it has no demo.
import { productTest } from "../../src/testing/suite.ts";
import { fixtureProduct } from "../fixtures/fixture-product.ts";

productTest(fixtureProduct, { demo: false });
