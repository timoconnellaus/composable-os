// The top bar as the design draws it: the business's name, and a sample in each place the app fills.
import { TopBarSample } from "./shell/samples.tsx";

export default function TopBarPreview({ values }: { values: Record<string, string> }) {
  return (
    <TopBarSample
      phone={values.breakpoint === "phone"}
      businessName="Business name"
      userName="User name"
    />
  );
}
