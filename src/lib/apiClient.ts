"use client";

const CODE_KEY = "lead-agent:access-code";

export function getAccessCode(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(CODE_KEY) ?? "";
}

export function setAccessCode(code: string) {
  window.localStorage.setItem(CODE_KEY, code.trim());
}

/** POST JSON to one of the app's API routes, sending the demo access code if one is saved. */
export function postJson(url: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const code = getAccessCode();
  if (code) headers["x-access-code"] = code;
  return fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal });
}
