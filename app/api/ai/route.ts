import { NextRequest, NextResponse } from "next/server";

const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || "";
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";
const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "gemma4";

const hasAnthropicKey = ANTHROPIC_KEY.startsWith("sk-ant-");

async function askAnthropic(prompt: string): Promise<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: ANTHROPIC_MODEL,
      max_tokens: 2048,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Anthropic алдаа ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  return data.content?.[0]?.text ?? "";
}

// Google Translate-ийн нээлттэй endpoint — key шаардахгүй, Vercel дээр ажиллана
async function googleTranslate(text: string, target: string): Promise<string> {
  const url =
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=mn&tl=" +
    encodeURIComponent(target) +
    "&dt=t&q=" +
    encodeURIComponent(text);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Орчуулгын алдаа: ${res.status}`);
  }
  const data = await res.json();
  // Хариу: [[["орчуулга","эх",...],...],...]
  const segments: string[] = (data?.[0] ?? []).map(
    (seg: unknown[]) => (seg?.[0] as string) ?? ""
  );
  return segments.join("");
}

async function askOllama(prompt: string): Promise<string> {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      messages: [{ role: "user", content: prompt }],
      stream: false,
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama алдаа: ${res.status}`);
  }
  const data = await res.json();
  return data.message?.content ?? "";
}

export async function POST(req: NextRequest) {
  const { text, action, targetLang } = await req.json();

  if (!text?.trim()) {
    return NextResponse.json({ error: "Текст хоосон байна" }, { status: 400 });
  }

  const prompts: Record<string, string> = {
    grammar: `Дараах Монгол текстийн дүрмийн алдааг засч, зөв хэлбэрт оруул. Зөвхөн засагдсан текстийг буцаа, тайлбар өгөхгүй:\n\n${text}`,
    spellcheck: `Чи Монгол хэлний зөв бичгийн дүрмийн шалгагч. Дараах текстээс зөв бичгийн болон дүрмийн алдаатай үгсийг ол. Хариуг ЗӨВХӨН дараах JSON массив хэлбэрээр буцаа, өөр юу ч бичихгүй:
[{"wrong":"алдаатай үг текстэд байгаагаараа","suggestions":["зөв хувилбар 1","зөв хувилбар 2"],"reason":"алдааны товч тайлбар"}]
Алдаа байхгүй бол хоосон массив [] буцаа.

Текст:
${text}`,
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
    let result: string;
    if (action === "translate") {
      // Орчуулга — Google Translate (key шаардахгүй)
      result = await googleTranslate(text, targetLang);
    } else {
      result = hasAnthropicKey ? await askAnthropic(prompt) : await askOllama(prompt);
    }
    if (action === "spellcheck") {
      // Модель заримдаа ```json ... ``` хүрээтэй буцаадаг — цэвэрлэж parse хийнэ
      const cleaned = result.replace(/```json|```/g, "").trim();
      const start = cleaned.indexOf("[");
      const end = cleaned.lastIndexOf("]");
      let errors: unknown[] = [];
      if (start !== -1 && end > start) {
        try {
          errors = JSON.parse(cleaned.slice(start, end + 1));
        } catch {
          errors = [];
        }
      }
      return NextResponse.json({ errors });
    }
    return NextResponse.json({ result });
  } catch (err) {
    let msg = err instanceof Error ? err.message : "AI алдаа гарлаа";
    if (action !== "translate" && !hasAnthropicKey) {
      msg = "AI түлхүүр тохируулаагүй байна (ANTHROPIC_API_KEY). Орчуулга key-гүйгээр ажиллана.";
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
