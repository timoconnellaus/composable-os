// A record's bar of tabs as the design draws it: four, the second with a count.
import { RecordTabsBar } from "@composable-os/ui/components/record";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";

export default function RecordTabsBarPreview() {
  return (
    <RecordTabsBar
      tabs={
        <Tabs value="Overview" className="contents">
          <TabsList variant="line" className="contents">
            {["Overview", "Jobs", "Quotes", "History"].map((label) => (
              <div key={label} className="flex h-9 items-center gap-1.5">
                <TabsTrigger value={label}>{label}</TabsTrigger>
                {label === "Jobs" ? (
                  <span className="rounded-full bg-muted px-1.5 text-xs text-muted-foreground">
                    3
                  </span>
                ) : null}
              </div>
            ))}
          </TabsList>
        </Tabs>
      }
    />
  );
}
