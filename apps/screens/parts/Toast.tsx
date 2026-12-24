// A toast as the design draws it: the call the variant names (toast.success, …), shown and kept.
import { Toaster, toast } from "@composable-os/ui/components/sonner";
import { useEffect, useSyncExternalStore } from "react";

const CALLS = {
  success: toast.success,
  info: toast.info,
  warning: toast.warning,
  error: toast.error,
  loading: toast.loading,
} as const;

// As the app does (apps/app/src/routes/__root.tsx), the toast is told the theme the page is in.
const isDark = () => document.documentElement.classList.contains("dark");
const watchTheme = (changed: () => void) => {
  const watcher = new MutationObserver(changed);
  watcher.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => watcher.disconnect();
};

export default function ToastPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const title = texts.title ?? "Visit saved";
  const description = values["has description"] === "false" ? undefined : (texts.description ?? "");
  const action = values.action === "true";
  const type = values.type ?? "default";
  useEffect(() => {
    const call = CALLS[type as keyof typeof CALLS] ?? toast;
    const id = call(title, {
      duration: Number.POSITIVE_INFINITY,
      ...(description ? { description } : {}),
      ...(action ? { action: { label: "Undo", onClick: () => {} } } : {}),
    });
    return () => {
      toast.dismiss(id);
    };
  }, [title, description, action, type]);
  const dark = useSyncExternalStore(watchTheme, isDark);
  return <Toaster position="top-left" theme={dark ? "dark" : "light"} />;
}
