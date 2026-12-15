// Run before each extension test file (extension-test.ts): `fetch` throws at once, as it does for
// the code in the sandbox (`globalOutbound: null` before stage 69, the narrowed globals after). In
// the checks function a fetch has no route anyway; this makes it fail the same way, at once, on a
// developer's machine too. A test that stubs `fetch` itself (`vi.stubGlobal`) still can.
const refuse = (): never => {
  throw new Error("An extension's code has no network: fetch is not available in its tests");
};

globalThis.fetch = (async () => refuse()) as typeof fetch;
