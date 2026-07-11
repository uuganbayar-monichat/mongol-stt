"use client";
import { useState, useCallback, useEffect, useRef } from "react";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { Counter } from "./Counter";
import { AIPanel } from "./AIPanel";
import { HistoryPanel, HistoryItem } from "./HistoryPanel";
import { LiveTranslate } from "./LiveTranslate";
import { SpellCheck } from "./SpellCheck";
import { Transcribe } from "./Transcribe";

export function SpeechApp() {
  const [mode, setMode] = useState<"stt" | "transcribe" | "live">("stt");
  const [finalText, setFinalText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"history" | "instructions">("history");
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(localStorage.getItem("mongol-stt-history") || "[]");
    } catch {
      return [];
    }
  });

  const saveHistory = useCallback((items: HistoryItem[]) => {
    setHistory(items);
    localStorage.setItem("mongol-stt-history", JSON.stringify(items));
  }, []);

  const onResult = useCallback((text: string, isFinal: boolean) => {
    if (isFinal) {
      setFinalText((prev) => prev + (prev ? " " : "") + text);
      setInterimText("");
    } else {
      setInterimText(text);
    }
  }, []);

  const onError = useCallback((msg: string) => {
    setError(msg);
  }, []);

  const { isListening, start, stop } = useSpeechRecognition({ onResult, onError });

  const displayText = finalText + (interimText ? (finalText ? " " : "") + interimText : "");

  // Зогсоход үлдсэн түр таамаг бичвэрийг баталгаажсанд нэгтгэнэ — үг алдагдахгүй
  function handleStop() {
    stop();
    if (interimText) {
      setFinalText((prev) => prev + (prev ? " " : "") + interimText);
      setInterimText("");
    }
  }

  // Шууд харагдацыг автоматаар доош гүйлгэнэ
  const liveViewRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isListening && liveViewRef.current) {
      liveViewRef.current.scrollTop = liveViewRef.current.scrollHeight;
    }
  }, [isListening, displayText]);

  function handleCopy() {
    if (!displayText.trim()) return;
    navigator.clipboard.writeText(displayText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleSave() {
    if (!finalText.trim()) return;
    const item: HistoryItem = {
      id: Date.now().toString(),
      text: finalText.trim(),
      date: new Date().toLocaleString("mn-MN"),
    };
    saveHistory([item, ...history].slice(0, 50));
  }

  function handleDelete() {
    setFinalText("");
    setInterimText("");
    setError("");
  }

  function handleTextChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setFinalText(e.target.value);
    setInterimText("");
  }

  function handleLoadHistory(text: string) {
    setFinalText(text);
    setInterimText("");
  }

  function handleDeleteHistory(id: string) {
    saveHistory(history.filter((h) => h.id !== id));
  }

  function handleAIResult(result: string) {
    setFinalText(result);
    setInterimText("");
  }

  function handleTranscribed(text: string) {
    setFinalText((prev) => (prev ? prev + "\n\n" : "") + text);
    setInterimText("");
  }

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {/* Header */}
      <header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-sm font-bold">М</div>
          <div>
            <h1 className="text-lg font-semibold">Монгол Яриа → Текст</h1>
            <p className="text-xs text-gray-500">AI-д суурилсан яриа таних систем</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex gap-1 bg-gray-900 border border-gray-800 rounded-xl p-1">
            <button
              onClick={() => setMode("stt")}
              className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                mode === "stt" ? "bg-blue-600 text-white" : "text-gray-400 hover:text-gray-200"
              }`}
            >
              🎙 Яриа → Текст
            </button>
            <button
              onClick={() => setMode("transcribe")}
              className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                mode === "transcribe" ? "bg-blue-600 text-white" : "text-gray-400 hover:text-gray-200"
              }`}
            >
              🎧 Бичлэг / Файл
            </button>
            <button
              onClick={() => setMode("live")}
              className={`px-3 py-1.5 text-xs rounded-lg transition-colors ${
                mode === "live" ? "bg-blue-600 text-white" : "text-gray-400 hover:text-gray-200"
              }`}
            >
              🌐 Шууд орчуулга
            </button>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <span className="w-2 h-2 rounded-full bg-green-500 inline-block"></span>
            Нэвтрэлгүй ашиглах боломжтой
          </div>
        </div>
      </header>

      {/* Main */}
      {mode === "live" ? (
        <div className="flex-1 p-6 overflow-y-auto">
          <LiveTranslate />
        </div>
      ) : (
      <div className="flex flex-1 overflow-hidden">
        {/* Left panel */}
        <main className="flex-1 flex flex-col p-6 gap-4 min-w-0">
          {/* Оролтын хэсэг: шууд яриа эсвэл бичлэг/файл */}
          {mode === "transcribe" ? (
            <Transcribe onText={handleTranscribed} />
          ) : (
          <div className="flex flex-col items-center gap-4 py-6">
            <div className="relative">
              {isListening && (
                <div className="absolute inset-0 rounded-full bg-red-500 opacity-30 recording-ring"></div>
              )}
              <button
                onClick={isListening ? handleStop : start}
                className={`relative w-20 h-20 rounded-full flex items-center justify-center text-3xl shadow-lg transition-all duration-200 ${
                  isListening
                    ? "bg-red-600 hover:bg-red-700 scale-110"
                    : "bg-blue-600 hover:bg-blue-500"
                }`}
                title={isListening ? "Зогсоох" : "Бичлэг эхлүүлэх"}
              >
                {isListening ? "⏹" : "🎙"}
              </button>
            </div>
            <p className="text-sm text-gray-400">
              {isListening ? (
                <span className="text-red-400 animate-pulse">● Яриа таних явцтай...</span>
              ) : (
                "Товчийг дарж ярьж эхлэнэ үү"
              )}
            </p>
          </div>
          )}

          {/* Text area — бичих үед баталгаажсан нь тод, түр таамаг нь бүдэг харагдана */}
          <div className="flex-1 flex flex-col gap-2">
            {isListening ? (
              <div
                ref={liveViewRef}
                className="flex-1 min-h-48 bg-gray-900 border border-blue-800 rounded-2xl p-4 text-base leading-relaxed overflow-y-auto whitespace-pre-wrap"
              >
                {!finalText && !interimText && (
                  <span className="text-gray-600">Энд таны яриа текст болж гарна...</span>
                )}
                <span className="text-gray-100">{finalText}</span>
                {interimText && (
                  <span className="text-gray-500 italic">
                    {(finalText ? " " : "") + interimText}
                  </span>
                )}
                <span className="inline-block w-0.5 h-5 bg-blue-400 ml-0.5 align-text-bottom animate-pulse" />
              </div>
            ) : (
              <textarea
                value={displayText}
                onChange={handleTextChange}
                placeholder="Энд таны яриа текст болж гарна..."
                className="flex-1 min-h-48 bg-gray-900 border border-gray-700 rounded-2xl p-4 text-gray-100 placeholder-gray-600 resize-none outline-none focus:border-blue-500 transition-colors text-base leading-relaxed"
              />
            )}
            <Counter text={displayText} />
          </div>

          {/* Action buttons */}
          <div className="flex gap-3 flex-wrap">
            <button
              onClick={handleCopy}
              disabled={!displayText.trim()}
              className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-xl text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {copied ? "✅ Хуулагдлаа" : "📋 Хуулах"}
            </button>
            <button
              onClick={handleSave}
              disabled={!finalText.trim()}
              className="flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-600 rounded-xl text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              💾 Хадгалах
            </button>
            <button
              onClick={handleDelete}
              disabled={!displayText.trim()}
              className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-red-900 border border-gray-700 hover:border-red-700 rounded-xl text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              🗑 Устгах
            </button>
          </div>

          {/* Үгийн алдаа шалгагч */}
          <SpellCheck text={finalText} onApply={handleAIResult} />

          {error && (
            <div className="flex items-center gap-2 bg-red-950 border border-red-800 rounded-xl px-4 py-3 text-sm text-red-300">
              <span>⚠️</span> {error}
              <button onClick={() => setError("")} className="ml-auto text-red-500 hover:text-red-300">✕</button>
            </div>
          )}

          {/* Chrome notice — зөвхөн Web Speech горимд хамаатай */}
          {mode === "stt" && (
            <p className="text-xs text-gray-600 text-center">
              💡 Хамгийн сайн ажиллахын тулд <span className="text-gray-400">Google Chrome</span> хөтөч ашиглана уу
            </p>
          )}
        </main>

        {/* Right sidebar */}
        <aside className="w-80 border-l border-gray-800 flex flex-col p-5 gap-5 overflow-y-auto">
          {/* AI Panel */}
          <AIPanel text={finalText} onResult={handleAIResult} />

          <div className="border-t border-gray-800" />

          {/* Tabs */}
          <div>
            <div className="flex gap-1 mb-4">
              <button
                onClick={() => setActiveTab("history")}
                className={`flex-1 py-2 text-sm rounded-lg transition-colors ${
                  activeTab === "history"
                    ? "bg-gray-700 text-white"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                Түүх ({history.length})
              </button>
              <button
                onClick={() => setActiveTab("instructions")}
                className={`flex-1 py-2 text-sm rounded-lg transition-colors ${
                  activeTab === "instructions"
                    ? "bg-gray-700 text-white"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                Заавар
              </button>
            </div>

            {activeTab === "history" ? (
              <HistoryPanel
                items={history}
                onLoad={handleLoadHistory}
                onDelete={handleDeleteHistory}
              />
            ) : (
              <Instructions />
            )}
          </div>
        </aside>
      </div>
      )}
    </div>
  );
}

function Instructions() {
  return (
    <div className="flex flex-col gap-4 text-sm text-gray-400">
      <div className="flex gap-3">
        <span className="text-xl">🎙</span>
        <div>
          <p className="text-gray-200 font-medium mb-1">Яриа бичих</p>
          <p>Микрофоны товчийг дарж Монгол хэлээр ярьж эхлэнэ үү. Яриа автоматаар текст болно.</p>
        </div>
      </div>
      <div className="flex gap-3">
        <span className="text-xl">🎧</span>
        <div>
          <p className="text-gray-200 font-medium mb-1">Бичлэг / Файл</p>
          <p>Бичлэг хийж дуусмагц эсвэл аудио файл оруулж серверээр өндөр нарийвчлалтай хөрвүүлнэ. Бүх хөтөч дээр ажиллана.</p>
        </div>
      </div>
      <div className="flex gap-3">
        <span className="text-xl">✏️</span>
        <div>
          <p className="text-gray-200 font-medium mb-1">Засварлах</p>
          <p>Гарсан текстийг гараар засварлах боломжтой.</p>
        </div>
      </div>
      <div className="flex gap-3">
        <span className="text-xl">🤖</span>
        <div>
          <p className="text-gray-200 font-medium mb-1">AI тусламж</p>
          <p>Дүрмийн алдаа засах, хураангуйлах, орчуулах боломжтой.</p>
        </div>
      </div>
      <div className="flex gap-3">
        <span className="text-xl">💾</span>
        <div>
          <p className="text-gray-200 font-medium mb-1">Хадгалах</p>
          <p>Бичлэгийг хадгалж, Түүх хэсгээс дахин харах боломжтой.</p>
        </div>
      </div>
      <div className="bg-yellow-950 border border-yellow-800 rounded-xl p-3 text-yellow-300 text-xs">
        ⚠️ Яриа таних нь Chrome хөтөч дээр хамгийн сайн ажиллана.
      </div>
    </div>
  );
}
