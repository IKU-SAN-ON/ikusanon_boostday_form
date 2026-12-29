import Link from "next/link";
import { SignOutButton } from "@/components/SignOutButton";
import { requireAdmin } from "@/lib/authz";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const access = await requireAdmin();

  return (
    <div className="min-h-screen bg-base-200">
      <header className="navbar bg-base-100 border-b border-base-300 px-4">
        <div className="flex-1">
          <Link className="font-bold" href="/admin">
            幾三音課題管理
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm opacity-70">{access.userName}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-6">{children}</main>
    </div>
  );
}
