import { Button } from "../../../blocks/native-base/button.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";
import { Page } from "../../../packs/shop/blocks/shop-native-parts/page.tsx";

export default function Preview() {
  return (
    <Page
      back="Shop"
      onBack={() => {}}
      title="Give up Locker 14?"
      foot={<Button size="large" destructive label="Give it up" onPress={() => {}} />}
    >
      <Text>Take your things out first. Nothing more is charged.</Text>
    </Page>
  );
}
