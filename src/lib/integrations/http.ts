import type { FetchFn } from "./types";
import { HttpError } from "../rbac";

export class ApiError extends Error {
  constructor(public status: number, public body: string, url: string) {
    super(`${status} from ${new URL(url).host}: ${body.slice(0, 300)}`);
  }
}

export async function api<T = any>(
  f: FetchFn,
  url: string,
  opts: { method?: string; headers?: Record<string, string>; json?: unknown; form?: Record<string, string>; token?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json", ...opts.headers };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let body: string | undefined;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = new URLSearchParams(opts.form).toString();
  }
  const res = await f(url, { method: opts.method ?? (body ? "POST" : "GET"), headers, body });
  const text = await res.text();
  if (!res.ok) throw new ApiError(res.status, text, url);
  return (text ? JSON.parse(text) : {}) as T;
}

export const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new HttpError(501, `Not configured: set ${k} in .env (see README → OAuth / service setup)`);
  return v;
};
