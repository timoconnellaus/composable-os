// The generator's unit tests: plain Node (the generator is a Node script), run from a package that
// has vitest: pnpm test:design-gen.
export default {
  test: {
    root: new URL(".", import.meta.url).pathname,
    include: ["*.test.mjs"],
    globals: true,
    environment: "node",
  },
};
