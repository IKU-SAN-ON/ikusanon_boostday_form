import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "團隊課程管理 | 幾三音",
};

export default function AdminPage() {
  return (
    <section className="card card-border bg-base-100">
      <div className="card-body">
        <h1 className="card-title text-2xl">團隊課程管理</h1>
        <p className="opacity-70">管理介面建置中。</p>
      </div>
    </section>
  );
}
