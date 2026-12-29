export type ApiResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };

export class AdminApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "AdminApiError";
    this.status = status;
  }
}

export async function adminApi<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      headers:
        options.body === undefined
          ? undefined
          : { "Content-Type": "application/json" },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
    });
  } catch {
    throw new AdminApiError(0, "無法連接伺服器，請檢查網路連線。");
  }

  let payload: ApiResult<T> | null = null;
  try {
    payload = (await response.json()) as ApiResult<T>;
  } catch {
    // The status code below still gives a useful fallback message.
  }
  if (!response.ok || !payload?.success) {
    const message =
      payload && !payload.success
        ? payload.error
        : `要求失敗（HTTP ${response.status}）。`;
    throw new AdminApiError(response.status, message);
  }
  return payload.data;
}
