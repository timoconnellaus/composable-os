#!/bin/sh
# Records every flow of the message mock-ups from the steps in flows/, and prints each
# recording's length and any step that could not be taken.
#   sh .kim/walkthrough/messages/record.sh [page ...]
cd "$(dirname "$0")/../../.." || exit 1
out="${TMPDIR:-/tmp}/messages-recordings"
mkdir -p "$out"
[ $# -gt 0 ] || set -- 1-the-message-writer 2-a-gym-campaign 3-tradies-texts
for n in "$@"; do
  kim record ".kim/mockups/messages/$n.html" --json - < ".kim/walkthrough/messages/flows/$n.json" > "$out/$n.json" 2>/dev/null
  node -e '
    const t = require("fs").readFileSync(process.argv[1], "utf8");
    const j = JSON.parse(t.slice(t.indexOf("{\"mockup\"")));
    for (const r of j.recorded ?? []) console.log(process.argv[2], "|", r.name, "|", r.seconds + " s", "|", r.sheet);
    for (const f of j.failed ?? []) console.log(process.argv[2], "| FAILED |", f.name, "|", f.error.slice(0, 300));
  ' "$out/$n.json" "$n"
done
