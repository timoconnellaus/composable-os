// @vitest-environment happy-dom
// A job on the Work orders and Customer jobs lists: with no name to show, the row starts at its
// next words, with no dot in front of them.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CustomerJobsView } from "../blocks/jobs-work-orders/customer-jobs-view.tsx";

const list = (name: string) =>
  renderToStaticMarkup(
    <CustomerJobsView
      pageCount="1"
      queueGroups={[
        {
          id: "grp",
          label: "Not contacted",
          count: 1,
          workRows: [
            {
              id: "job",
              title: "Replace the kitchen tap",
              name,
              line: "22 Frederick Street",
              fact1: "",
              fact3: "",
              divider: false,
            },
          ],
        },
      ]}
    />,
  );

describe("a job's row", () => {
  it("draws the name and its dot when there is a name", () => {
    expect(list("Karen Whitfield")).toContain("·");
  });

  it("draws no dot when there is no name", () => {
    const html = list("");
    expect(html).toContain("22 Frederick Street");
    expect(html).not.toContain("·");
  });
});
