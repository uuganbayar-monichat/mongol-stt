"use client";
import { useState } from "react";

export interface SpellError {
  wrong: string;
  suggestions: string[];
  reason?: string;
}

interface SpellCheckProps {
  text: string;
  onApply: (newText: string) => void;
}

export function SpellCheck({ text, onApply }: SpellCheckProps) {
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<SpellError[]>([]);
  const [error, setError] = useState("");
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  async function runCheck() {
    if (!text.trim()) {
      setError("Эхлээд текст оруулна уу.");
      return;
    }
    setError("");
    setLoading(true);
    setChecked(false);
    setOpenIdx(null);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, action: "spellcheck" }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        // Текстэд үнэхээр байгаа үгсийг л үлдээнэ
        const found = (data.errors as SpellError[]).filter(
          (e) => e.wrong && text.includes(e.wrong) && e.suggestions?.length
        );
        setErrors(found);
        setChecked(true);
      }
    } catch {
      setError("Сервертэй холбогдоход алдаа гарлаа.");
    } finally {
      setLoading(false);
    }
  }

  function applyOne(idx: number, suggestion: string) {
    const err = errors[idx];
    onApply(text.replace(err.wrong, suggestion));
    setErrors(errors.filter((_, i) => i !== idx));
    setOpenIdx(null);
  }

  function applyAll() {
    let t = text;
    for (const err of errors) {
      if (err.suggestions[0]) t = t.replace(err.wrong, err.suggestions[0]);
    }
    onApply(t);
    setErrors([]);
    setOpenIdx(null);
  }

  function dismiss(idx: number) {
    setErrors(errors.filter((_, i) => i !== idx));
    setOpenIdx(null);
  }

  // Алдаатай үгсийг текст дотор улаанаар тэмдэглэсэн урьдчилан харах
  function renderHighlighted() {
    if (!errors.length) return null;
    const parts: React.ReactNode[] = [];
    let key = 0;
    // Алдаа бүрийн эхний тохиолдлыг дарааллаар нь тэмдэглэнэ
    const positions = errors
      .map((e, i) => ({ idx: i, pos: text.indexOf(e.wrong), err: e }))
      .filter((p) => p.pos !== -1)
      .sort((a, b) => a.pos - b.pos);
    let cursor = 0;
    for (const p of positions) {
      if (p.pos < cursor) continue;
      parts.push(<span key={key++}>{text.slice(cursor, p.pos)}</span>);
      parts.push(
        <span
          key={key++}
          onClick={() => setOpenIdx(openIdx === p.idx ? null : p.idx)}
          className="relative cursor-pointer text-red-400 underline decoration-red-500 decoration-wavy underline-offset-4 hover:bg-red-950 rounded px-0.5"
          title={p.err.reason || "Алдаатай үг — дарж засна уу"}
        >
          {p.err.wrong}
        </span>
      );
      cursor = p.pos + p.err.wrong.length;
    }
    parts.push(<span key={key++}>{text.slice(cursor)}</span>);
    return parts;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={runCheck}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-amber-700 hover:bg-amber-600 rounded-xl text-sm transition-colors disabled:opacity-50"
        >
          {loading ? (
            <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
          ) : (
            <span>🔍</span>
          )}
          Үгийн алдаа шалгах
        </button>
        {errors.length > 0 && (
          <button
            onClick={applyAll}
            className="flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-600 rounded-xl text-sm transition-colors"
          >
            ✅ Бүгдийг засах ({errors.length})
          </button>
        )}
        {checked && errors.length === 0 && (
          <span className="text-sm text-green-400">✅ Алдаа олдсонгүй</span>
        )}
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      {errors.length > 0 && (
        <>
          {/* Тэмдэглэсэн текст */}
          <div className="bg-gray-900 border border-amber-900/60 rounded-2xl p-4 text-base leading-relaxed whitespace-pre-wrap">
            {renderHighlighted()}
          </div>

          {/* Алдааны жагсаалт */}
          <div className="flex flex-col gap-2">
            {errors.map((err, i) => (
              <div
                key={`${err.wrong}-${i}`}
                className={`bg-gray-900 border rounded-xl p-3 transition-colors ${
                  openIdx === i ? "border-amber-600" : "border-gray-800"
                }`}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-red-400 line-through text-sm">{err.wrong}</span>
                  <span className="text-gray-600">→</span>
                  {err.suggestions.map((s) => (
                    <button
                      key={s}
                      onClick={() => applyOne(i, s)}
                      className="px-3 py-1 bg-green-900/40 hover:bg-green-800 border border-green-800 rounded-lg text-sm text-green-300 transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                  <button
                    onClick={() => dismiss(i)}
                    className="ml-auto text-gray-600 hover:text-gray-300 text-sm px-2"
                    title="Алгасах"
                  >
                    ✕
                  </button>
                </div>
                {err.reason && <p className="text-xs text-gray-500 mt-1.5">{err.reason}</p>}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
