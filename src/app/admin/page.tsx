import type { Metadata } from "next";
import { TeamCourseList } from "@/components/TeamCourseList";

export const metadata: Metadata = {
  title: "課題管理 | 幾三音",
};

export default function AdminPage() {
  return <TeamCourseList />;
}
