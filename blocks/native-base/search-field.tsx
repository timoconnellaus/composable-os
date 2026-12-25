import { Search, X } from "lucide-react-native";
import { Pressable, StyleSheet, TextInput, type TextInputProps, View } from "react-native";
import { Icon } from "./icon.tsx";
import { theme } from "./theme.ts";

/**
 * A search box: a magnifying glass, what to look for, and a press that clears it once something
 * is typed. `label` is read to screen readers and shown until something is typed ("Search
 * parts"). The block filters or asks the host as the words change.
 */
export function SearchField({
  label,
  value,
  onChangeText,
  ...input
}: Omit<TextInputProps, "value" | "onChangeText" | "placeholder"> & {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
}) {
  return (
    <View style={styles.field}>
      <Icon icon={Search} size={24} tone="muted" />
      <TextInput
        accessibilityRole="search"
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={theme.color.muted}
        keyboardAppearance={theme.dark ? "dark" : "light"}
        returnKeyType="search"
        autoCorrect={false}
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        {...input}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={theme.space.sm + 2}
          onPress={() => onChangeText("")}
        >
          <Icon icon={X} size={24} tone="muted" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.space.sm,
    minHeight: theme.target,
    paddingHorizontal: theme.space.sm + 4,
    borderRadius: theme.radius,
    backgroundColor: theme.color.surface,
  },
  input: {
    flex: 1,
    minHeight: theme.target,
    fontSize: theme.font.body,
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
});
