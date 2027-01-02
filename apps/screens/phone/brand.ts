// The phone theme's brand for this page: the Gym product's own (products/gym/product.ts).
import { brand as own } from "../../../blocks/brand.ts";

export const brand = { ...own, product: { name: "Gym", mode: "light" } } as const;
