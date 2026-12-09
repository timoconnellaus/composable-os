import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { findUnmasked, MASK, maskPaths, maskText, readZip, writeZip } from "./mask-report.mjs";

// A made-up id in an account id's shape, and one given by its own value (not hex).
const ID = "0123456789abcdef0123456789abcdef";
const NAMED = "test-account-named-by-env";
const SHA256 = "862142043aabba75ad3cc647c3915a922bd51964d3e9d788115e0a32da478a9a";

function withFolder(run) {
  const dir = mkdtempSync(join(tmpdir(), "mask-report-"));
  try {
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const entry = (zip, name) =>
  readZip(zip)
    .find((e) => e.name === name)
    ?.data.toString("utf8");

test("masks a 32-hex id and the named id in text, and leaves a sha256 and the rest alone", () => {
  const text = `POST /accounts/${ID}/hyperdrive/configs/x failed; ${NAMED.toUpperCase()}; sha256 ${SHA256}`;
  assert.equal(
    maskText(text, [NAMED]),
    `POST /accounts/${MASK}/hyperdrive/configs/x failed; ${MASK}; sha256 ${SHA256}`,
  );
});

test("masks upgrade.log, a trace zip, a zip inside it and the HTML report's base64 zip", () => {
  withFolder((dir) => {
    const report = join(dir, "playwright-report");
    mkdirSync(join(report, "data"), { recursive: true });
    writeFileSync(join(dir, "upgrade.log"), `update failed: POST /accounts/${ID}/query\n`);

    const inner = writeZip([{ name: "network", data: Buffer.from(`{"url":"/accounts/${ID}"}`) }]);
    const trace = writeZip([
      { name: "trace.trace", data: Buffer.from(`{"account":"${ID}","named":"${NAMED}"}`) },
      { name: "resources/inner.zip", data: inner },
    ]);
    writeFileSync(join(report, "data", "trace.zip"), trace);

    const reportZip = writeZip([{ name: "report.json", data: Buffer.from(`{"error":"${ID}"}`) }]);
    writeFileSync(
      join(report, "index.html"),
      `<html><script id="playwrightReportBase64" type="application/zip">data:application/zip;base64,${reportZip.toString("base64")}</script></html>`,
    );

    // Unmasked before: every place is found.
    const before = readFileSync(join(report, "data", "trace.zip"));
    assert.equal(findUnmasked(before, [NAMED]).length, 3);

    assert.deepEqual(
      maskPaths([join(dir, "upgrade.log"), report, join(dir, "absent")], [NAMED]),
      [],
    );

    assert.equal(
      readFileSync(join(dir, "upgrade.log"), "utf8"),
      `update failed: POST /accounts/${MASK}/query\n`,
    );
    const masked = readFileSync(join(report, "data", "trace.zip"));
    assert.equal(entry(masked, "trace.trace"), `{"account":"${MASK}","named":"${MASK}"}`);
    const maskedInner = readZip(masked).find((e) => e.name === "resources/inner.zip")?.data;
    assert.ok(maskedInner);
    assert.equal(entry(maskedInner, "network"), `{"url":"/accounts/${MASK}"}`);

    const html = readFileSync(join(report, "index.html"), "utf8");
    assert.ok(!html.includes(ID));
    const base64 = /base64,([A-Za-z0-9+/=]+)/.exec(html)?.[1] ?? "";
    assert.equal(entry(Buffer.from(base64, "base64"), "report.json"), `{"error":"${MASK}"}`);
  });
});

test("refuses a zip it cannot read rather than pass it on unmasked", () => {
  withFolder((dir) => {
    const broken = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from(ID)]);
    writeFileSync(join(dir, "trace.zip"), broken);
    assert.throws(() => maskPaths([dir]), /no end of central directory/);
  });
});
