import { Button } from "../../../blocks/native-base/button.tsx";
import { DatePickerField } from "../../../blocks/native-base/date-picker.tsx";
import { EmptyState } from "../../../blocks/native-base/empty-state.tsx";
import { Field } from "../../../blocks/native-base/field.tsx";
import { List } from "../../../blocks/native-base/list.tsx";
import { Row } from "../../../blocks/native-base/row.tsx";
import { Screen } from "../../../blocks/native-base/screen.tsx";
import { TabBar } from "../../../blocks/native-base/tab-bar.tsx";

const tabs = [
  { key: "classes", label: "Classes" },
  { key: "bookings", label: "Bookings" },
  { key: "account", label: "Account" },
] as const;

const noop = () => {};

export default function Preview() {
  return (
    <>
      <Screen title="Account">
        <List>
          {[
            <Row key="m" title="Unlimited monthly" detail="Renews on 2 April" onPress={noop} />,
            <Row key="a" title="My agreements" detail="1 to agree to" onPress={noop} />,
          ]}
        </List>
        <Field label="Name" value="Jordan Lee" onChangeText={noop} />
        <Field
          label="Phone"
          value="0400 12"
          onChangeText={noop}
          error="Enter a full phone number."
        />
        <DatePickerField
          mode="day-month"
          label="Birthday"
          caption="Birthday (optional): day and month only"
          value={{ day: 14, month: 3 }}
          onSave={noop}
          onRemove={noop}
        />
        <Button label="Save" onPress={noop} />
        <EmptyState
          icon="◎"
          title="You have no subscription"
          line="Memberships are set up on the business's website."
          action={{ label: "See memberships", onPress: noop }}
        />
      </Screen>
      <TabBar tabs={tabs} current="account" onChange={noop} />
    </>
  );
}
