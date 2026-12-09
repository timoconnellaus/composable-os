import { PanelGroup, PanelRow, PanelText } from "../../../blocks/ui-side-panel/side-panel.tsx";

export const width = 360;

export default function Preview() {
  return (
    <PanelGroup
      label="Membership"
      content={
        <>
          <PanelRow content={<PanelText text="Unlimited" />} />
          <PanelRow content={<PanelText text="$65.00 a week" />} />
        </>
      }
    />
  );
}
