"use client";

import { useSyncExternalStore } from "react";

function subscribe() {
  return () => undefined;
}

function getSnapshot() {
  return typeof document !== "undefined" && "startViewTransition" in document;
}

export function useSupportsViewTransition() {
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
