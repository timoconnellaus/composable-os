// At the desk: pay an order with the credit of the person it is for (order.useCredit, stage 155).
// Shown when they have some, with how much.
import { creditNameInline } from "@composable-os/client";
import { Button } from "@composable-os/ui/components/button";
import { toast } from "sonner";
import { formatMoney } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { useCreditAccess } from "./access.ts";

export function UseCreditButton({ orderId, personId }: { orderId: string; personId: string }) {
  const { takesPayment } = useCreditAccess();
  const credit = useOp("credit.get", { personId }, { enabled: takesPayment });
  const spend = useOpMutation("order.useCredit", { invalidates: ["credit."] });
  if (!takesPayment || !credit.data?.balance) return null;
  const { balance, currency } = credit.data;

  async function onUse() {
    try {
      const { used } = await spend.mutateAsync({ id: orderId });
      toast.success(`Used ${formatMoney(used, currency)} of their ${creditNameInline()}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <Button size="sm" variant="outline" disabled={spend.isPending} onClick={() => void onUse()}>
      Use their {creditNameInline()} ({formatMoney(balance, currency)})
    </Button>
  );
}
