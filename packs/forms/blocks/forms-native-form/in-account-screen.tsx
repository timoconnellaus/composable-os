// The forms a business shows in Account, for the mobile app (stage 187, ADR 2476): feedback, or a
// complaint. One form opens at once; several are a list, each opening on its own screen. The host
// says which forms there are (`x.forms.accountForms`); the rest is the form screen's.
import type { FormsHooks } from "@composable-os/pack-forms/client";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { FormScreen } from "./form-screen.tsx";

export function FormsInAccountScreen({
  forms,
}: {
  forms: Pick<FormsHooks, "useAccountForms" | "useForm" | "useAnswer">;
}) {
  const { data, isPending } = forms.useAccountForms();
  const [open, setOpen] = useState<string | null>(null);
  const only = data?.items.length === 1 ? data.items[0]?.slug : undefined;
  if (only) return <FormScreen forms={forms} slug={only} />;
  if (open) {
    return (
      <View style={styles.fill}>
        <View style={styles.back}>
          <Button quiet label="Back to Feedback" onPress={() => setOpen(null)} />
        </View>
        <FormScreen forms={forms} slug={open} onDone={() => setOpen(null)} />
      </View>
    );
  }
  return (
    <Screen title="Feedback">
      {isPending ? (
        <PageSkeleton shape="list" label="the forms" />
      ) : !data ? (
        <Text accessibilityRole="alert">
          The forms could not be opened just now. Try again shortly.
        </Text>
      ) : data.items.length ? (
        <List>
          {data.items.map((form) => (
            <ItemRow
              key={form.slug}
              title={form.title}
              hasDetail={false}
              hasStatus={false}
              onPress={() => setOpen(form.slug)}
            />
          ))}
        </List>
      ) : (
        <Text tone="muted">No forms to fill in just now.</Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: theme.color.background },
  back: { paddingHorizontal: theme.space.md, paddingTop: theme.space.sm },
});
