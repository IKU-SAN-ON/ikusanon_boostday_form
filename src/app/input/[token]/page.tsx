"use server";

import type { Metadata } from "next";
import { forbidden, unauthorized } from "next/navigation";

import { validateRequestSchema } from "@/lib/definitions";
import { InvalidTokenError } from "@/lib/errors";
import getTokenSession from "@/services/auth/getTokenSession";
import getUserDates from "@/services/userdata/boostdays/getUserDates";
import InputPageClientSide from "./InputPageClientSide";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "幾三音 | 加成日提案",
  };
}

const InputPageServerWrapper = async ({
  params,
}: {
  params: Promise<{ token: string }>;
}) => {
  const { token } = await params;
  try {
    validateRequestSchema.parse({ token });
  } catch (error) {
    console.error("Invalid token format:", error);
    unauthorized();
  }

  try {
    const userId = await getTokenSession(token);
    const selectedDates = await getUserDates(userId);

    return <InputPageClientSide token={token} previousData={selectedDates} />;
  } catch (error) {
    if (error instanceof InvalidTokenError) {
      console.warn("InputPageServerWrapper: Invalid token:", error);
      forbidden();
    }
    console.error("Error in InputPageServerWrapper:", error);
    throw error;
  }
};

export default InputPageServerWrapper;
