import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function POST(req: NextRequest) {
  const { text, action, targetLang } = await req.json();

  if (!text?.trim()) {
    return NextResponse.json({ error: "Текст хоосон байна" }, { status: 400 });
  }

  const prompts: Record<string, string> = {
    grammar: `Дараах Монгол текстийн дүрмийн алдааг засч, зөв хэлбэрт оруул. Зөвхөн засагдсан текстийг буцаа, тайлбар өгөхгүй:\n\n${text}`,
    summarize: `Дараах Монгол текстийг товчлон хураангуйл. Зөвхөн хураангуйг буцаа:\n\n${text}`,
    translate_en: `Translate the following Mongolian text to English. Return only the translation:\n\n${text}`,
    translate_ja: `次のモンゴル語テキストを日本語に翻訳してください。翻訳のみ返してください:\n\n${text}`,
    translate_zh: `将以下蒙古语文本翻译成中文。只返回翻译结果：\n\n${text}`,
  };

  const key = action === "translate" ? `translate_${targetLang}` : action;
  const prompt = prompts[key];

  if (!prompt) {
    return NextResponse.json({ error: "Тодорхойгүй үйлдэл" }, { status: 400 });
  }

  try {
    const message = await client.messages.create({
      model: "claude-haiku-4-5-20251001",
      max_tokens: 2048,
      messages: [{ role: "user", content: prompt }],
    });

    const content = message.content[0];
    const result = content.type === "text" ? content.text : "";
    return NextResponse.json({ result });
  } catch {
    return NextResponse.json({ error: "AI алдаа гарлаа" }, { status: 500 });
  }
}
