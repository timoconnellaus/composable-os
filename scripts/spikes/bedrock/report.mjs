// The probe's report: per role, the model, the route (decision 23) and each check.
const routeText = (r) =>
  r ? `${r.profile} (\`${r.modelId}\`, ${r.region})` : "no Australian or US route";

export function renderReport({ at, catalogue, roles }) {
  const lines = [
    `# Bedrock probe, ${at}`,
    "",
    "Stage 71 step 1 (COS-120). Written by `scripts/spikes/bedrock/probe.mjs`.",
    "",
    "## Roles",
    "",
    "| Role | Model | Called through | Checks |",
    "| --- | --- | --- | --- |",
  ];
  for (const r of roles) {
    const checks = r.checks
      .map((c) => `${c.name}: ${c.ok ? "pass" : "FAIL"}${c.detail ? ` (${c.detail})` : ""}`)
      .join("; ");
    lines.push(
      `| ${r.role} | ${r.model} | ${routeText(r.route)} | ${checks.replaceAll("|", "\\|")} |`,
    );
  }
  lines.push("", "## Catalogue", "");
  for (const [name, entries] of Object.entries(catalogue)) {
    lines.push(`### ${name}`, "");
    if (!entries.length) lines.push("(none)");
    for (const e of entries)
      lines.push(`- \`${e.id}\` (${e.region})${e.note ? `: ${e.note}` : ""}`);
    lines.push("");
  }
  return `${lines.join("\n")}\n`;
}
