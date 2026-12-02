import { BrandImg } from "@/components/brand/BrandImg";

/** Original duck PNG (hi-res). Callers: AppShell, NewsBriefing, SimulatorView, menu. */
export function DuckMark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return <BrandImg name="duck" size={size} className={className} alt="Duck" />;
}
