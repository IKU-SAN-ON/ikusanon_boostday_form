import type { Metadata } from "next";
import { MemberCourseList } from "@/components/MemberCourseList";

export const metadata: Metadata = {
  title: "幾三音 | 課題一覧",
};

export default async function MemberCourseListPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <MemberCourseList token={token} />;
}
