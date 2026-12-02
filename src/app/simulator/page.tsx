import { Suspense } from "react";
import { SimulatorView } from "./SimulatorView";

export const metadata = { title: "Crucible | Knight Ledger" };

export default function SimulatorPage() {
  return (
    <Suspense fallback={null}>
      <SimulatorView />
    </Suspense>
  );
}
