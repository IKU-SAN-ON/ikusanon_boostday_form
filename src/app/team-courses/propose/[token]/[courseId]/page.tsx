import type { Metadata } from "next";
import { MemberProposalForm } from "@/components/MemberProposalForm";

export const metadata: Metadata = {
  title: "課題提案 | 幾三音",
};

export default async function MemberProposalPage({
  params,
}: {
  params: Promise<{ token: string; courseId: string }>;
}) {
  const { token, courseId } = await params;
  return <MemberProposalForm token={token} courseId={courseId} />;
}
