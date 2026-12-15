// The chart parts (stage 95 step 3; design/README.md, Charts): a bar is its value's share of the
// scale and starts at zero, every figure a bar shows is also there in words for a screen reader,
// and a radar draws up to three shapes (current, earlier, intended) with their figures as a table.
import {
  Bar,
  BarCell,
  BarChart,
  BarColumn,
  LegendKey,
  MeasureRow,
  Tick,
} from "@composable-os/ui/components/bar-chart";
import { HeatCell } from "@composable-os/ui/components/heat-map";
import {
  ChartPair,
  LineChart,
  LineMark,
  lineGeometry,
} from "@composable-os/ui/components/line-chart";
import { RadarChart, RadarMark, radarGeometry } from "@composable-os/ui/components/radar-chart";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

/** The opening tag of the first element with that data-slot. */
function tag(html: string, slot: string): string {
  return new RegExp(`<[a-z]+ [^>]*data-slot="${slot}"[^>]*>`).exec(html)?.[0] ?? "";
}

describe("Bar and Tick", () => {
  it("draws a bar as long as its share of the track, in its tone", () => {
    const html = renderToStaticMarkup(<Bar tone="quiet" share={0.25} />);
    expect(html).toContain("width:25%");
    expect(html).toContain("bg-border");
    expect(html).toContain('aria-hidden="true"');
    expect(renderToStaticMarkup(<Bar />)).toContain("bg-chart-1");
    expect(renderToStaticMarkup(<Bar tone="strong" />)).toContain("bg-foreground");
  });

  it("fills its track when no share is given, and keeps a share inside it", () => {
    expect(renderToStaticMarkup(<Bar />)).not.toContain("width:");
    expect(renderToStaticMarkup(<Bar share={1.4} />)).toContain("width:100%");
    expect(renderToStaticMarkup(<Bar share={-2} />)).toContain("width:0%");
    expect(renderToStaticMarkup(<Bar share={Number.NaN} />)).toContain("width:0%");
  });

  it("draws a thin bar half as tall", () => {
    expect(tag(renderToStaticMarkup(<Bar thin />), "bar")).toContain("h-1");
    expect(tag(renderToStaticMarkup(<Bar />), "bar")).toContain("h-2");
  });

  it("places a tick along the track, and says what it marks when it is told", () => {
    const placed = renderToStaticMarkup(<Tick at={0.8} label="Target 80 kg" />);
    expect(placed).toContain("left:80%");
    expect(placed).toContain("absolute");
    expect(placed).toContain('<span class="sr-only">Target 80 kg</span>');
    expect(placed).not.toContain("aria-hidden");
    const plain = renderToStaticMarkup(<Tick />);
    expect(plain).toContain('aria-hidden="true"');
    expect(plain).not.toContain("absolute");
  });
});

describe("MeasureRow and LegendKey", () => {
  it("reads as the measure's name and its value, with the marks between", () => {
    const html = renderToStaticMarkup(
      <MeasureRow label="Strength" value="26%" marks={<Bar share={0.52} />} />,
    );
    expect(html.indexOf("Strength")).toBeLessThan(html.indexOf('data-slot="bar"'));
    expect(html.indexOf('data-slot="bar"')).toBeLessThan(html.indexOf("26%"));
    expect(html).toContain("width:52%");
  });

  it("draws a key's mark before what it stands for", () => {
    const html = renderToStaticMarkup(
      <LegendKey mark={<RadarMark shape="intended" />} label="Intended balance" />,
    );
    expect(html.indexOf('data-slot="radar-mark"')).toBeLessThan(html.indexOf("Intended balance"));
    expect(html).toContain('stroke-dasharray="4 3"');
  });
});

describe("BarChart and BarColumn", () => {
  const chart = (
    <BarChart
      label="Sets each week"
      barHeight={96}
      columns={
        <>
          <BarColumn value="63" label="Week 1" share={0.84} hasMark mark="Assessment" />
          <BarColumn tone="quiet" value="48" label="Week 4" share={0.64} />
          <BarColumn value="0" label="Week 7" share={0} />
        </>
      }
    />
  );

  it("is a named list of its columns, each read as its label, value and mark", () => {
    const html = renderToStaticMarkup(chart);
    expect(html).toContain('role="list" aria-label="Sets each week"');
    expect(html.match(/role="listitem"/g)).toHaveLength(3);
    expect(html).toContain('<span class="sr-only">Week 1: 63 (Assessment)</span>');
    expect(html).toContain('<span class="sr-only">Week 4: 48</span>');
  });

  it("draws each bar as its share of the tallest, from zero", () => {
    const html = renderToStaticMarkup(chart);
    expect(html).toContain("--bar-height:96px");
    expect(html).toContain("height:calc(var(--bar-height, 7.5rem) * 0.84)");
    expect(html).toContain("height:calc(var(--bar-height, 7.5rem) * 0.64)");
    expect(html).toContain("height:calc(var(--bar-height, 7.5rem) * 0)");
  });

  it("shows the mark only on a column that has one", () => {
    const html = renderToStaticMarkup(<BarColumn value="5" label="Week 2" mark="Assessment" />);
    expect(html).not.toContain("Assessment");
    // With no share the column is the design's height and the bar fills it.
    expect(tag(html, "bar-column")).toContain("h-40");
    expect(html).not.toContain("height:");
  });

  it("lays an overlay over the columns", () => {
    const html = renderToStaticMarkup(
      <BarChart label="Sets" columns={null} overlay={<svg data-line="" />} />,
    );
    expect(html).toContain('<div class="pointer-events-none absolute inset-0"><svg data-line="">');
    expect(renderToStaticMarkup(<BarChart label="Sets" />)).not.toContain("absolute inset-0");
  });
});

describe("BarCell and HeatCell", () => {
  it("keeps a cell's value for a screen reader when only its bar shows", () => {
    const shown = renderToStaticMarkup(<BarCell value="10%" bar={<Bar share={0.1} />} />);
    expect(shown).toContain(">10%</span>");
    expect(shown).not.toContain("sr-only");
    const hidden = renderToStaticMarkup(
      <BarCell value="10%" hasValue={false} bar={<Bar share={0.1} />} />,
    );
    expect(hidden).toContain('<span class="sr-only">10%</span>');
  });

  it("shades a heat cell by its level, and leaves an empty one unshaded and quiet", () => {
    const empty = renderToStaticMarkup(<HeatCell value="–" />);
    expect(empty).not.toContain("bg-chart-1");
    expect(empty).toContain("text-muted-foreground");
    const most = renderToStaticMarkup(<HeatCell level={4} value="16" />);
    expect(most).toContain("bg-chart-1 opacity-75");
    expect(most).toContain("text-foreground");
    expect(most).toContain(">16</span>");
    expect(renderToStaticMarkup(<HeatCell level={1} value="2" />)).toContain("opacity-14");
  });
});

describe("RadarChart", () => {
  const axes = ["Push", "Pull", "Legs", "Core", "Full body"];

  it("points the first axis up and goes round clockwise", () => {
    const five = radarGeometry(5);
    // Five axes stop short of the bottom, so the web sits 5 lower than the middle.
    expect([five.cx, five.cy]).toEqual([260, 155]);
    expect(five.point(0, 1)).toEqual([260, 55]);
    expect(five.point(1, 1)).toEqual([355.1, 124.1]);
    expect(five.labels.map((l) => l.anchor)).toEqual(["middle", "start", "start", "end", "end"]);
    const nine = radarGeometry(9);
    expect(nine.cy).toBe(150);
    expect(nine.point(0, 1)).toEqual([260, 50]);
    expect(radarGeometry(4).labels.map((l) => l.anchor)).toEqual([
      "middle",
      "start",
      "middle",
      "end",
    ]);
  });

  it("draws the web with three rings and no shape when it has no data", () => {
    const html = renderToStaticMarkup(<RadarChart label="Areas" axes={axes} />);
    expect(html.match(/<polygon /g)).toHaveLength(3);
    expect(html.match(/<line /g)).toHaveLength(5);
    expect(html).not.toContain("data-shape");
    expect(html).toContain("<caption>Areas</caption>");
  });

  it("draws up to three shapes: intended under, then earlier, the current line on top", () => {
    const html = renderToStaticMarkup(
      <RadarChart
        label="Areas trained"
        axes={axes}
        max={4}
        current={{ label: "Last 8 weeks", values: [4, 2, 0, 1, 3] }}
        earlier={{ label: "The 8 weeks before", values: [2, 2, 2, 2, 2] }}
        intended={{ label: "Goals need", values: [3, 3, 3, 3, 3] }}
      />,
    );
    const order = [...html.matchAll(/data-shape="([a-z-]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["intended", "current-area", "earlier", "current"]);
    // The first value is the scale's largest: on the outer ring, straight up.
    expect(html).toMatch(/data-shape="current" points="260,55 /);
    // A value of zero is the centre.
    expect(html).toMatch(/data-shape="current" points="260,55 [\d.]+,[\d.]+ 260,155 /);
    expect(html).toContain("stroke-chart-1");
    expect(html).toContain("fill-chart-1/16");
    expect(html).toContain("stroke-chart-2");
    expect(html).toMatch(/data-shape="intended"[^>]*stroke-dasharray="4 3"/);
  });

  it("gives a screen reader the figures as a table, and hides the drawing from it", () => {
    const html = renderToStaticMarkup(
      <RadarChart
        label="Areas trained"
        axes={axes}
        max={100}
        valueText={(v) => `${v}%`}
        current={{ label: "This program", values: [40, 25] }}
        intended={{ label: "Intended balance", values: [20, 20, 20, 20, 20] }}
      />,
    );
    expect(html).toMatch(/<svg aria-hidden="true"/);
    expect(html).toContain(
      '<th scope="col">This program</th><th scope="col">Intended balance</th>',
    );
    expect(html).toContain('<tr><th scope="row">Push</th><td>40%</td><td>20%</td></tr>');
    // A value the shape lacks is zero, in the table and in the drawing.
    expect(html).toContain('<tr><th scope="row">Legs</th><td>0%</td><td>20%</td></tr>');
  });

  it("draws no shape for fewer than three axes or a value below zero", () => {
    const two = renderToStaticMarkup(
      <RadarChart label="Two" axes={["A", "B"]} current={{ label: "Now", values: [1, 1] }} />,
    );
    expect(two).not.toContain("<polygon");
    const below = renderToStaticMarkup(
      <RadarChart
        label="Three"
        axes={["A", "B", "C"]}
        current={{ label: "Now", values: [-1, 0, 0] }}
      />,
    );
    expect(below).toMatch(/data-shape="current" points="260,165 260,165 260,165"/);
  });
});

describe("LineChart, LineMark and ChartPair", () => {
  const points = [
    { label: "70%", value: 70 },
    { label: "75%", value: 75 },
    { label: "80%", value: 80 },
  ];

  it("puts each point in the middle of its column, the highest at the top of the span", () => {
    const at = lineGeometry(points);
    expect(at.map((p) => p.y)).toEqual([70, 47, 24]);
    expect(at.map((p) => Number(p.x.toFixed(3)))).toEqual([0.167, 0.5, 0.833]);
    expect(lineGeometry([points[0], points[0]] as typeof points).map((p) => p.y)).toEqual([47, 47]);
  });

  it("says the chart and its values in words, and hides the drawing", () => {
    const html = renderToStaticMarkup(<LineChart label="Heaviest set" points={points} />);
    expect(tag(html, "line-chart")).toContain('aria-label="Heaviest set: 70%, 75%, 80%"');
    expect(tag(html, "line-chart")).toContain('role="img"');
    expect(html).toContain('<svg aria-hidden="true"');
    expect(html).toContain('points="0.16666666666666666,70 0.5,47 0.8333333333333334,24"');
    expect(html.match(/>(70|75|80)%</g)).toHaveLength(3);
  });

  it("keeps a column with no value as a gap: no dot, no words, the line stopped", () => {
    const gap = [...points, { label: "", value: null }];
    expect(lineGeometry(gap).map((p) => p.y)).toEqual([70, 47, 24, null]);
    const html = renderToStaticMarkup(<LineChart label="Heaviest set" points={gap} />);
    expect(tag(html, "line-chart")).toContain('aria-label="Heaviest set: 70%, 75%, 80%"');
    expect(html.match(/<polyline/g)).toHaveLength(1);
    expect(html).toContain('points="0.125,70 0.375,47 0.625,24"');
  });

  it("draws a key's mark as the line, or the quieter grey", () => {
    expect(renderToStaticMarkup(<LineMark />)).toContain("stroke-foreground");
    expect(renderToStaticMarkup(<LineMark tone="grey" />)).toContain("stroke-muted-foreground");
    expect(renderToStaticMarkup(<LineMark />)).toContain('aria-hidden="true"');
  });

  it("sets two charts side by side", () => {
    const html = renderToStaticMarkup(
      <ChartPair>
        <p>one</p>
        <p>two</p>
      </ChartPair>,
    );
    expect(tag(html, "chart-pair")).toContain("flex");
    expect(html).toContain("<p>one</p><p>two</p>");
  });
});
