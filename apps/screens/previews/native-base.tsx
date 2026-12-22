import { ArrowLeftRight, CalendarDays, Truck } from "lucide-react-native";
import { BackHeader } from "../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../blocks/native-base/button.tsx";
import { Field } from "../../../blocks/native-base/field.tsx";
import { List } from "../../../blocks/native-base/list.tsx";
import { PinDots } from "../../../blocks/native-base/pin-dots.tsx";
import { Row } from "../../../blocks/native-base/row.tsx";
import { Screen } from "../../../blocks/native-base/screen.tsx";
import { SearchField } from "../../../blocks/native-base/search-field.tsx";
import { Stepper } from "../../../blocks/native-base/stepper.tsx";
import { TabBar } from "../../../blocks/native-base/tab-bar.tsx";
import { TrendLine } from "../../../blocks/native-base/trend-line.tsx";

const tabs = [
  { key: "day", label: "My day", icon: CalendarDays },
  { key: "stock", label: "Van stock", icon: Truck },
  { key: "transfers", label: "Transfers", icon: ArrowLeftRight },
] as const;

const noop = () => {};

export default function Preview() {
  return (
    <>
      <Screen>
        <BackHeader
          back="Parts used"
          onBack={noop}
          title="Add a part"
          line="Replace toilet inlet valve · from Van 1"
        />
        <SearchField label="Search parts" value="valve" onChangeText={noop} />
        <List>
          {[
            <Row key="c" title="Cistern inlet valve" detail="2 in Van 1" onPress={noop} />,
            <Row key="t" title="Tempering valve 15 mm" detail="1 in Van 1" onPress={noop} />,
          ]}
        </List>
        <Stepper
          size="large"
          label="Cistern inlet valve"
          caption="2 in Van 1"
          value={1}
          max={2}
          onChange={noop}
        />
        <Field
          label="Job number"
          value="J-104"
          onChangeText={noop}
          error="No job has this number."
        />
        <Button size="large" label="Use 1 on this job" onPress={noop} />
        <PinDots entered="2" />
        <TrendLine values={[60, 60, 65, 65, 72.5, 85]} label="Squat, up from 60 kg to 85 kg" />
      </Screen>
      <TabBar tabs={tabs} current="stock" onChange={noop} />
    </>
  );
}
