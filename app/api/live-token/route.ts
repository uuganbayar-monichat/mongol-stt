import { NextResponse } from "next/server";

const GEMINI_KEY = process.env.GEMINI_API_KEY || "";

// Gemini Live WebSocket-д хэрэглэх түр (ephemeral) token гаргана.
// Ephemeral token үүсгэж чадахгүй бол key-г шууд буцаана (хувийн хэрэглээнд).
export async function POST() {
  if (!GEMINI_KEY) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY тохируулаагүй байна" },
      { status: 500 }
    );
  }

  try {
    const expire = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1alpha/auth_tokens",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_KEY,
        },
        body: JSON.stringify({ uses: 1, expireTime: expire }),
      }
    );
    if (res.ok) {
      const data = await res.json();
      if (data.name) {
        return NextResponse.json({ token: data.name, type: "ephemeral" });
      }
    }
  } catch {
    // доорх fallback руу унана
  }

  return NextResponse.json({ token: GEMINI_KEY, type: "key" });
}
