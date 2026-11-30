export class HttpError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "HttpError";
  }
}

/** fetch + JSON with a timeout and a readable error. */
export const fetchJSON = async <T = unknown>(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15_000
): Promise<T> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!res.ok) {
      const detail = (body as { error?: string; message?: string } | null);
      throw new HttpError(`${res.status} ${detail?.error ?? detail?.message ?? res.statusText}`.trim(), res.status);
    }
    return body as T;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw new Error("Request timed out");
    throw err;
  } finally {
    clearTimeout(timer);
  }
};
