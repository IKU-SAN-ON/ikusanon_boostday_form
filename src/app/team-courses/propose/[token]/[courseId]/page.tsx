import type { Metadata } from "next";
import { MemberProposalForm } from "@/components/MemberProposalForm";

export const metadata: Metadata = {
  title: "幾三音 | 課題詳情",
};

export default async function MemberProposalPage({
  params,
}: {
  params: Promise<{ token: string; courseId: string }>;
}) {
  const { token, courseId } = await params;
  return <MemberProposalForm token={token} courseId={courseId} />;
}
