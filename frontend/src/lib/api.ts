import { useAuth } from "@/store/auth";

export const API = `${import.meta.env.VITE_API_URL ?? ""}/api/v1`;
export const WS_URL = (import.meta.env.VITE_API_URL || location.origin).replace(/^http/, "ws") + "/ws";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

type Params = Record<string, string | number | boolean | null | undefined | (string | number)[]>;
export function toQuery(p: Params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) {
    if (Array.isArray(v)) v.forEach((x) => q.append(k, String(x)));
    else if (v !== null && v !== undefined && v !== "") q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await useAuth.getState().accessToken();
  let r: Response;
  try {
    r = await fetch(API + path, { ...init, headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("The server cannot be reached. Check that the backend is running.", 0);
  }
  if (!r.ok) {
    const d = await r.json().catch(() => null);
    const m = typeof d?.detail === "string" ? d.detail : Array.isArray(d?.detail) ? d.detail.map((x: { msg: string }) => x.msg.replace(/^Value error, /, "")).join(". ") : `The server answered with status ${r.status}.`;
    if (r.status === 401 && token) useAuth.getState().signOut();
    throw new ApiError(m, r.status);
  }
  return r;
}

export const get = async <T>(path: string, params?: Params, signal?: AbortSignal): Promise<T> => (await request(path + toQuery(params), { signal })).json();
export const send = async <T>(method: "POST" | "PATCH", path: string, body: unknown = {}): Promise<T> => (await request(path, { method, body: JSON.stringify(body) })).json();
export const download = async (path: string, params?: Params) => (await request(path + toQuery(params))).blob();
