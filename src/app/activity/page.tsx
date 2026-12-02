import { Suspense } from "react";
import { ActivityView } from "./ActivityView";

export const metadata = { title: "Activity | Knight Ledger" };

export default function ActivityPage() {
  return (
    <Suspense fallback={null}>
      <ActivityView />
    </Suspense>
  );
}
