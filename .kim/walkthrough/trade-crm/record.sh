#!/bin/sh
# Records every flow of the Tradies CRM click-throughs from the steps in flows/, one page at a time
# through the heavy command lock.
#   sh .kim/walkthrough/trade-crm/record.sh <out dir> [page ...]
cd "$(dirname "$0")/../../.." || exit 1
out="$1"; shift
mkdir -p "$out"
[ $# -gt 0 ] || set -- 1-quotes-board 2-past-customers-and-marketing 3-make-it-your-own
for n in "$@"; do
  /Users/tim/.cos/heavy kim record ".kim/mockups/trade/crm/$n.html" --json ".kim/walkthrough/trade-crm/flows/$n.json" > "$out/$n.json" 2> "$out/$n.err"
done
touch "$out/done"
