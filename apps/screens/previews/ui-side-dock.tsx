import { Button } from "../../../blocks/ui-button/button.tsx";
import { DockPanel, SideDock } from "../../../blocks/ui-side-dock/side-dock.tsx";

export const width = 1280;

export default function Preview() {
  return (
    <div className="h-96">
      <SideDock className="h-full border" pageClassName="p-6">
        <h1 className="text-xl font-semibold">Week of 21 Dec</h1>
        <DockPanel
          title="Hips and Hammies"
          line="Mon and Thu 6:00 am, Tue and Thu 6:00 pm"
          footer={<Button>Done</Button>}
          onClose={() => {}}
        >
          <p className="text-sm">9 of 14 booked</p>
        </DockPanel>
      </SideDock>
    </div>
  );
}
