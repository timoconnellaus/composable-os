import { type WidgetSpecInput, widgetSpecSchema } from "@composable-os/core/client";
import { type Row, WidgetBody } from "#/components/dashboards/widget-renderers";
import { definePart } from "../../src/define.ts";

// Drawn through the dashboard widgets (`apps/app/src/components/dashboards/widget-renderers.tsx`),
// the chart's one user: Recharts is the ui package's dependency and the app's, not the
// workbench's, so a scenario can't compose a ChartContainer with Recharts' own parts directly.

const WEEKS = ["5 Jan", "12 Jan", "19 Jan", "26 Jan", "2 Feb", "9 Feb", "16 Feb", "23 Feb"];
const CLASSES = ["HIIT", "Barbell club", "Mobility", "Kettlebells", "Rowing intervals"];
const LONG_CLASSES = [
  "HIIT, weekday mornings before work",
  "Barbell club, Tuesday and Thursday evenings",
  "Mobility and recovery, Sunday mornings",
  "Kettlebells for beginners",
  "Rowing intervals on the ergs",
];

const oneSeries: Row[] = WEEKS.map((week, i) => ({ week, bookings: 180 + ((i * 37) % 90) }));
const longFormat = (names: string[]): Row[] =>
  WEEKS.flatMap((week, i) =>
    names.map((name, s) => ({ week, class: name, bookings: 15 + ((i * 13 + s * 29) % 60) })),
  );

function Widget({ spec, rows }: { spec: Omit<WidgetSpecInput, "id" | "sql">; rows: Row[] }) {
  const widget = widgetSpecSchema.parse({ id: "w", sql: "select 1", ...spec });
  const columns = rows[0] ? Object.keys(rows[0]) : [];
  return (
    <div className="h-72 p-4">
      <WidgetBody widget={widget} data={{ columns, rows, previous: null }} />
    </div>
  );
}

export default definePart({
  name: "Chart",
  source: "packages/ui/src/components/chart.tsx",
  category: "Layout and data",
  scenarios: {
    "1 series, columns": () => (
      <Widget
        spec={{ type: "bar", title: "Bookings a week", mapping: { x: "week", y: "bookings" } }}
        rows={oneSeries}
      />
    ),
    "1 series, area": () => (
      <Widget
        spec={{
          type: "line",
          title: "Bookings a week",
          mapping: { x: "week", y: "bookings" },
          options: { area: true },
        }}
        rows={oneSeries}
      />
    ),
    "5 series with a legend": () => (
      <Widget
        spec={{
          type: "line",
          title: "Bookings by class",
          mapping: { x: "week", y: "bookings", series: "class" },
        }}
        rows={longFormat(CLASSES)}
      />
    ),
    "5 series stacked, long legend": {
      note: "legend labels at 390",
      render: () => (
        <Widget
          spec={{
            type: "bar",
            title: "Bookings by class",
            mapping: { x: "week", y: "bookings", series: "class" },
            options: { stacked: true },
          }}
          rows={longFormat(LONG_CLASSES)}
        />
      ),
    },
    "Horizontal bars, long categories": () => (
      <Widget
        spec={{
          type: "bar",
          title: "Bookings by class",
          mapping: { x: "class", y: "bookings" },
          options: { orientation: "horizontal" },
        }}
        rows={LONG_CLASSES.map((name, i) => ({ class: name, bookings: 40 + i * 17 }))}
      />
    ),
    Donut: () => (
      <Widget
        spec={{
          type: "donut",
          title: "Members by plan",
          mapping: { label: "plan", value: "members" },
        }}
        rows={[
          { plan: "Unlimited", members: 112 },
          { plan: "3 a week", members: 64 },
          { plan: "Casual pass", members: 41 },
          { plan: "Student", members: 22 },
          { plan: "Paused", members: 9 },
        ]}
      />
    ),
    "Weeks with nothing": {
      note: "the chart has no empty state of its own: every value is nothing",
      render: () => (
        <Widget
          spec={{ type: "bar", title: "Bookings a week", mapping: { x: "week", y: "bookings" } }}
          rows={WEEKS.map((week) => ({ week, bookings: 0 }))}
        />
      ),
    },
  },
});
