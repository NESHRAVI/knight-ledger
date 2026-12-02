/// <reference lib="webworker" />
import { runOptionsTimeMachine, type OptionsSimInput } from "@/lib/timemachine/options";

self.onmessage = (e: MessageEvent<{ id: number; input: OptionsSimInput }>) => {
  const { id, input } = e.data;
  try {
    const result = runOptionsTimeMachine(input);
    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : "simulation failed" });
  }
};
