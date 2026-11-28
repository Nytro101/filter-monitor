// The admin key lives only in this browser tab (sessionStorage) and goes only to this site's own API.
let key = "";
try { key = sessionStorage.getItem("fm_admin") ?? ""; } catch { /* blocked */ }
export const hasKey = () => key.length > 0;
export function setKey(k: string) { key = k.trim(); try { key ? sessionStorage.setItem("fm_admin", key) : sessionStorage.removeItem("fm_admin"); } catch { /* ignore */ } }
export async function admin<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/admin/${path}`, {
    method, headers: { Authorization: `Bearer ${key}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `${r.status}`);
  return j as T;
}
