import type { Metadata } from "next";
import { TeamCourseEditForm } from "@/components/TeamCourseEditForm";

export const metadata: Metadata = {
  title: "編輯課題 | 幾三音",
};

export default async function EditTeamCoursePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TeamCourseEditForm courseId={id} />;
}
