/**
 * Callers: useStore.ts, secrets.ts, useApi.ts. Tauri app-data when available else localStorage.
 * User: "Store all data … in the app's data folder so it survives restarts and updates."
 */
"use client";

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;

function getInvoke(): Invoke | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    __TAURI_INTERNALS__?: { invoke: Invoke };
    __TAURI__?: { core?: { invoke: Invoke } };
  };
  if (w.__TAURI_INTERNALS__?.invoke) return w.__TAURI_INTERNALS__.invoke.bind(w.__TAURI_INTERNALS__);
  if (w.__TAURI__?.core?.invoke) return w.__TAURI__.core.invoke.bind(w.__TAURI__.core);
  return null;
}

export function isTauriDesktop(): boolean {
  return Boolean(getInvoke());
}

const storeUrl = (name: string) => `/api/store?name=${encodeURIComponent(name)}`;

export async function readAppJson<T>(name: string): Promise<T | null> {
  const invoke = getInvoke();
  try {
    // Desktop: app data folder over IPC. Browser: the local server's .data folder (survives the browser clearing site data).
    const fromDisk = invoke
      ? await invoke<T | null>("read_json_file", { name })
      : await fetch(storeUrl(name), { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<T | null>) : null));
    if (fromDisk != null) return fromDisk;
  } catch {
    /* fall through to localStorage */
  }
  try {
    const raw = localStorage.getItem(name);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function writeAppJson(name: string, value: unknown): Promise<void> {
  // Always mirror to localStorage so first-launch skip works even if IPC is denied.
  try {
    localStorage.setItem(name, JSON.stringify(value));
  } catch {
    /* quota / private mode */
  }
  const invoke = getInvoke();
  if (invoke) {
    await invoke("write_json_file", { name, value });
    return;
  }
  const res = await fetch(storeUrl(name), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(value),
  });
  if (!res.ok) throw new Error(`Could not save ${name} (HTTP ${res.status})`);
}

export async function getSecret(key: string): Promise<string | null> {
  const invoke = getInvoke();
  if (!invoke) return null;
  try {
    return (await invoke<string | null>("get_secret", { key })) ?? null;
  } catch {
    return null;
  }
}

export async function setSecret(key: string, value: string): Promise<void> {
  const invoke = getInvoke();
  if (!invoke) return;
  await invoke("set_secret", { key, value });
}

export async function deleteSecret(key: string): Promise<void> {
  const invoke = getInvoke();
  if (!invoke) return;
  await invoke("delete_secret", { key });
}

export async function getLaunchAtStartup(): Promise<boolean> {
  const invoke = getInvoke();
  if (!invoke) return false;
  try {
    return await invoke<boolean>("get_launch_at_startup");
  } catch {
    return false;
  }
}

export async function setLaunchAtStartup(enabled: boolean): Promise<void> {
  const invoke = getInvoke();
  if (!invoke) return;
  await invoke("set_launch_at_startup", { enabled });
}
