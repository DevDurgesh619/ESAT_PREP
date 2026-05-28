import { Info } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { shouldShowDevFixtureBanner } from "@/lib/dev-mode/fixture-banner";

export async function DevFixtureBanner() {
  const show = await shouldShowDevFixtureBanner();
  if (!show) return null;
  return (
    <Alert
      data-testid="dev-fixture-banner"
      className="border-warning-border bg-warning-soft text-warning [&>svg]:text-warning"
    >
      <Info aria-hidden="true" />
      <AlertTitle>Demo mode</AlertTitle>
      <AlertDescription className="text-warning/90">
        Using placeholder content. Readiness ranges are for system testing only.
      </AlertDescription>
    </Alert>
  );
}
