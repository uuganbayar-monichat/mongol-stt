import { NextRequest, NextResponse } from "next/server";

// Vercel дээр урт аудио боловсруулахад хугацаа хэрэгтэй
export const maxDuration = 60;

const GEMINI_KEY = process.env.GEMINI_API_KEY || "";

// Эхний загвар амжилтгүй бол дараагийнх руу унана.
// gemini-flash-latest нь үргэлж одоогийн flash хувилбар руу заадаг alias.
const MODELS = [
  ...new Set([process.env.GEMINI_STT_MODEL || "gemini-3.5-flash", "gemini-flash-latest"]),
];

// Gemini inline аудионы дээд хэмжээ. Vercel serverless body ~4.5MB гэдгийг
// клиент талд анхааруулна — энд зөвхөн туйлын хязгаарыг шалгана.
const MAX_BYTES = 20 * 1024 * 1024;

const PROMPT = `Энэ аудио бичлэгийн яриаг үгчлэн бичвэр болго. Яриа голдуу Монгол хэлээр байна.
Зөв бичгийн дүрмийн дагуу, цэг таслалтай бич. Зөвхөн бичвэрийг буцаа — тайлбар, гарчиг, тэмдэглэгээ бүү нэм.
Яриа огт байхгүй бол хоосон хариу буцаа.`;

async function transcribeWithModel(model: string, mime: string, base64: string): Promise<string> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": GEMINI_KEY,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: PROMPT },
              { inline_data: { mime_type: mime, data: base64 } },
            ],
          },
        ],
        generationConfig: { temperature: 0 },
      }),
    }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gemini ${model} алдаа ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p: { text?: string }) => p.text ?? "")
    .join("");
  if (typeof text !== "string") {
    throw new Error(`Gemini ${model}: бичвэр буцаасангүй`);
  }
  return text.trim();
}

export async function POST(req: NextRequest) {
  if (!GEMINI_KEY) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY тохируулаагүй байна" },
      { status: 500 }
    );
  }

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Аудио файл ирсэнгүй" }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Файл 20MB-аас том байна. Богиносгож эсвэл шахаж оруулна уу." },
      { status: 413 }
    );
  }

  const mime = (form.get("mime") as string) || file.type || "audio/wav";
  const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");

  const errors: string[] = [];
  for (const model of MODELS) {
    try {
      const text = await transcribeWithModel(model, mime, base64);
      return NextResponse.json({ text, model });
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }
  console.error("transcribe бүтэлгүйтэв:", errors);
  return NextResponse.json(
    { error: errors.join(" | ") || "Хөрвүүлж чадсангүй" },
    { status: 500 }
  );
}
