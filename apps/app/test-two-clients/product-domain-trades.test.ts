// Two customers of one product under its domain (stage 133, criteria 1 to 4): the second product.
// The names are made up; the suite is product-domain-suite.ts, one deployment per file.
import { productDomainSuite } from "./product-domain-suite.ts";

productDomainSuite({ product: "fixture-b", domain: "tradesproduct.test" });
