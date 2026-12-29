import { NextResponse } from "next/server";
import { InvalidTokenError } from "@/lib/errors";
import getTokenSession from "@/services/auth/getTokenSession";

export async function requireMemberApi(
  request: Request,
): Promise<
  { ok: true; userId: string } | { ok: false; response: NextResponse }
> {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "缺少成員驗證 token。" },
        { status: 401 },
      ),
    };
  }
  try {
    const userId = await getTokenSession(match[1].trim());
    return { ok: true, userId };
  } catch (error) {
    if (error instanceof InvalidTokenError) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            success: false,
            error: "token 無效或已過期，請從 Discord 重新取得連結。",
          },
          { status: 401 },
        ),
      };
    }
    console.error("Member token verification failed:", error);
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "無法驗證成員身分。" },
        { status: 500 },
      ),
    };
  }
}
