import type { Metadata } from "next";
import { MemberCourseList } from "@/components/MemberCourseList";

export const metadata: Metadata = {
  title: "團隊課題提案 | 幾三音",
};

export default async function MemberCourseListPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <MemberCourseList token={token} />;
}
