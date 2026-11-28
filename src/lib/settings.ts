import "server-only";
import { db } from "./library";

export function getSetting<T>(key: string, fallback: T): T {
  const r = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return r ? (JSON.parse(r.value) as T) : fallback;
}
export function setSetting(key: string, value: unknown) {
  db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, JSON.stringify(value));
}

/** Local engine choices made in the app (kept in the local database, never sent anywhere). */
export type LocalLlm = { ollamaModel?: string; url?: string; model?: string; apiKey?: string };
export const localLlm = () => getSetting<LocalLlm>("llm.local", {});
export const saveLocalLlm = (patch: LocalLlm) => setSetting("llm.local", { ...localLlm(), ...patch });
