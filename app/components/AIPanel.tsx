"use client";
import { useState } from "react";

interface AIPanelProps {
  text: string;
  onResult: (result: string) => void;
}

const LANGS = [
  { code: "en", label: "Англи" },
  { code: "ja", label: "Япон" },
  { code: "zh", label: "Хятад" },
];

export function AIPanel({ text, onResult }: AIPanelProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [translateOpen, setTranslateOpen] = useState(false);

  async function runAction(action: string, targetLang?: string) {
    if (!text.trim()) {
      setError("Эхлээд ярьж текст үүсгэнэ үү.");
      return;
    }
    setError("");
    const key = targetLang ? `translate_${targetLang}` : action;
    setLoading(key);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, action, targetLang }),
      });
      const data = await res.json();
      if (data.error) setError(data.error);
      else onResult(data.result);
    } catch {
      setError("Сервертэй холбогдоход алдаа гарлаа.");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">AI Тусламж</h3>

      <button
        onClick={() => runAction("grammar")}
        disabled={!!loading}
        className="w-full py-2.5 px-4 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-xl text-sm text-left transition-colors disabled:opacity-50 flex items-center gap-2"
      >
        {loading === "grammar" ? <Spinner /> : <span>✏️</span>}
        Дүрмийн алдаа засах
      </button>

      <button
        onClick={() => runAction("summarize")}
        disabled={!!loading}
        className="w-full py-2.5 px-4 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-xl text-sm text-left transition-colors disabled:opacity-50 flex items-center gap-2"
      >
        {loading === "summarize" ? <Spinner /> : <span>📋</span>}
        Хураангуйлах
      </button>

      <div>
        <button
          onClick={() => setTranslateOpen((o) => !o)}
          disabled={!!loading}
          className="w-full py-2.5 px-4 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-xl text-sm text-left transition-colors disabled:opacity-50 flex items-center justify-between"
        >
          <span className="flex items-center gap-2"><span>🌐</span> Орчуулах</span>
          <span className="text-gray-500">{translateOpen ? "▲" : "▼"}</span>
        </button>
        {translateOpen && (
          <div className="mt-2 flex flex-col gap-2 pl-2">
            {LANGS.map((l) => (
              <button
                key={l.code}
                onClick={() => runAction("translate", l.code)}
                disabled={!!loading}
                className="py-2 px-4 bg-gray-900 hover:bg-gray-700 border border-gray-700 rounded-lg text-sm text-left transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                {loading === `translate_${l.code}` ? <Spinner /> : null}
                {l.label} хэл рүү орчуулах
              </button>
            ))}
          </div>
        )}
      </div>

      {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
    </div>
  );
}

function Spinner() {
  return (
    <svg className="w-4 h-4 animate-spin text-blue-400" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
    </svg>
  );
}
