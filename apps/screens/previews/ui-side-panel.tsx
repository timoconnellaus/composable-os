import {
  PanelGroup,
  PanelNote,
  PanelRow,
  PanelText,
  SidePanel,
} from "../../../blocks/ui-side-panel/side-panel.tsx";

export const width = 400;

export default function Preview() {
  return (
    <div className="flex h-96">
      <SidePanel
        title="Back squat"
        hasClose
        closeLabel="Close"
        content={
          <>
            <PanelGroup label="Sets" content={<PanelText text="4 × 5 at 70% · rest 3:00" />} />
            <PanelGroup
              label="Note"
              content={<PanelRow content={<PanelText text="Stop a rep short of failure." />} />}
            />
            <PanelNote text="Changes are saved as you type." />
          </>
        }
      />
    </div>
  );
}
