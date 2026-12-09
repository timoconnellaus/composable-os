// A toast as the design draws it: the call the variant names (toast.success, …), shown and kept.
import { Toaster, toast } from "@composable-os/ui/components/sonner";
import { useEffect } from "react";

const CALLS = {
  success: toast.success,
  info: toast.info,
  warning: toast.warning,
  error: toast.error,
  loading: toast.loading,
} as const;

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
  return <Toaster position="top-left" theme="light" />;
}
