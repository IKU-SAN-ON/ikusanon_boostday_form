export type MemberApiResponse<T> =
  | { success: true; data: T }
  | { success: false; error: string };

export class MemberApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "MemberApiError";
    this.status = status;
  }
}

export async function memberApi<T>(
  token: string,
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError")
      throw error;
    throw new MemberApiError(0, "無法連接伺服器，請稍後再試。");
  }

  let payload: MemberApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as MemberApiResponse<T>;
  } catch {
    // Use the HTTP status fallback below.
  }
  if (!response.ok || !payload?.success) {
    const message =
      payload && !payload.success
        ? payload.error
        : `要求失敗（HTTP ${response.status}）。`;
    throw new MemberApiError(response.status, message);
  }
  return payload.data;
}
