import type { Metadata } from "next";
import { TeamCourseDetail } from "@/components/TeamCourseDetail";

export const metadata: Metadata = {
  title: "課題詳情 | 幾三音",
};

export default async function TeamCourseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TeamCourseDetail courseId={id} />;
}
