"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LoginButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function login() {
    setPending(true);
    setError(null);
    const result = await authClient.signIn.social({
      provider: "discord",
      callbackURL: "/admin",
      errorCallbackURL: "/login?error=oauth",
    });
    if (result.error) {
      setError(result.error.message ?? "Discord 登入失敗。");
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        className="btn btn-primary"
        onClick={login}
        disabled={pending}
      >
        {pending ? "正在前往 Discord…" : "使用 Discord 登入"}
      </button>
      {error ? <p className="text-error text-sm">{error}</p> : null}
    </div>
  );
}
