// The parts checks' drawing of Card, as its code link's template draws it: a membership's card with its facts and two actions (stage 95).
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";

const FACTS = [
  ["Classes this month", "11"],
  ["Next payment", "$129.00 on 2 Apr 2026"],
  ["Paused weeks left", "8"],
];

export default function CardPreview({
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{texts.title}</CardTitle>
        <CardDescription>{texts.description}</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm">
            Change
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {FACTS.map(([term, value]) => (
          <p key={term} className="flex">
            <span className="text-muted-foreground">{term}</span>
            <span className="ml-auto">{value}</span>
          </p>
        ))}
      </CardContent>
      <CardFooter className="gap-2">
        <Button>Book a class</Button>
        <Button variant="ghost">Pause membership</Button>
      </CardFooter>
    </Card>
  );
}
