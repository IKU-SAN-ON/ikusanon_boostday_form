import type { Metadata } from "next";
import Link from "next/link";
import { LoginButton } from "@/components/LoginButton";

export const metadata: Metadata = {
  title: "幾三音 - 登入",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <main className="hero min-h-screen">
      <div className="card card-border bg-base-100 w-full max-w-md">
        <div className="card-body gap-4">
          <h1 className="card-title text-2xl">需要登入</h1>
          <p className="opacity-75">
            你正在訪問受限頁面。請使用 Discord 登入以繼續。
          </p>
          {error ? (
            <div className="alert alert-error" role="alert">
              <span>Discord 登入未完成，請再試一次。</span>
            </div>
          ) : null}
          <LoginButton />
        </div>
      </div>
    </main>
  );
}
