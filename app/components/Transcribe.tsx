"use client";
import { useEffect, useRef, useState } from "react";

// Gemini-гийн дэмждэг өргөтгөлүүд (wma дэмжигдэхгүй)
const ACCEPT_EXT = ["wav", "mp3", "flac", "ogg", "m4a", "mp4", "webm", "aac", "aiff"];
const EXT_MIME: Record<string, string> = {
  wav: "audio/wav",
  mp3: "audio/mp3",
  flac: "audio/flac",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  webm: "audio/webm",
  aac: "audio/aac",
  aiff: "audio/aiff",
};

// Vercel serverless-ийн request body хязгаар — үүнээс том файл production дээр унана
const VERCEL_SOFT_LIMIT = 4.5 * 1024 * 1024;
const MAX_BYTES = 20 * 1024 * 1024;

type Source = "record" | "upload";

interface Pending {
  blob: Blob;
  name: string;
  mime: string;
}

interface TranscribeProps {
  onText: (text: string) => void;
}

export function Transcribe({ onText }: TranscribeProps) {
  const [source, setSource] = useState<Source>("record");
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [converting, setConverting] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [audioUrl, setAudioUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function setPendingBlob(blob: Blob, name: string, mime: string) {
    setPending({ blob, name, mime });
    setAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(blob);
    });
  }

  async function startRecording() {
    setError("");
    setPending(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) =>
        MediaRecorder.isTypeSupported(m)
      );
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const raw = new Blob(chunksRef.current, { type: rec.mimeType });
        setConverting(true);
        try {
          // Gemini webm-ийг найдвартай дэмждэггүй тул 16kHz mono WAV болгоно
          const wav = await toWav16kMono(raw);
          setPendingBlob(wav, "bichleg.wav", "audio/wav");
        } catch {
          // Хөрвүүлж чадахгүй бол түүхий бичлэгээ явуулна
          setPendingBlob(raw, "bichleg.webm", rec.mimeType || "audio/webm");
        } finally {
          setConverting(false);
        }
      };
      rec.start();
      recorderRef.current = rec;
      setIsRecording(true);
      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setError("Микрофонд хандаж чадсангүй. Зөвшөөрөл өгсөн эсэхээ шалгана уу.");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
    setIsRecording(false);
    if (timerRef.current) clearInterval(timerRef.current);
  }

  function handleFile(file: File) {
    setError("");
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!ACCEPT_EXT.includes(ext)) {
      setError(`Дэмжигдэхгүй формат: .${ext}. Боломжит: ${ACCEPT_EXT.join(", ")}`);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("Файл 20MB-аас том байна.");
      return;
    }
    setPendingBlob(file, file.name, file.type || EXT_MIME[ext]);
  }

  async function transcribe() {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", pending.blob, pending.name);
      form.append("mime", pending.mime);
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Алдаа ${res.status}`);
      if (!data.text) {
        setError("Бичлэгээс яриа олдсонгүй.");
      } else {
        onText(data.text);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Хөрвүүлэхэд алдаа гарлаа");
    } finally {
      setBusy(false);
    }
  }

  const sizeWarning =
    pending && pending.blob.size > VERCEL_SOFT_LIMIT
      ? "⚠️ 4.5MB-аас том файл production (Vercel) дээр ажиллахгүй магадлалтай."
      : "";

  return (
    <div className="flex flex-col items-center gap-4 py-6">
      {/* Эх сурвалж сонгох */}
      <div className="flex gap-1 bg-gray-900 border border-gray-800 rounded-xl p-1">
        <button
          onClick={() => setSource("record")}
          className={`px-4 py-1.5 text-xs rounded-lg transition-colors ${
            source === "record" ? "bg-gray-700 text-white" : "text-gray-400 hover:text-gray-200"
          }`}
        >
          🎤 Бичлэг хийх
        </button>
        <button
          onClick={() => setSource("upload")}
          className={`px-4 py-1.5 text-xs rounded-lg transition-colors ${
            source === "upload" ? "bg-gray-700 text-white" : "text-gray-400 hover:text-gray-200"
          }`}
        >
          📁 Файл оруулах
        </button>
      </div>

      {source === "record" ? (
        <div className="flex flex-col items-center gap-3">
          <div className="relative">
            {isRecording && (
              <div className="absolute inset-0 rounded-full bg-red-500 opacity-30 recording-ring"></div>
            )}
            <button
              onClick={isRecording ? stopRecording : startRecording}
              disabled={converting || busy}
              className={`relative w-20 h-20 rounded-full flex items-center justify-center text-3xl shadow-lg transition-all duration-200 disabled:opacity-50 ${
                isRecording ? "bg-red-600 hover:bg-red-700 scale-110" : "bg-blue-600 hover:bg-blue-500"
              }`}
              title={isRecording ? "Зогсоох" : "Бичлэг эхлүүлэх"}
            >
              {isRecording ? "⏹" : "🎤"}
            </button>
          </div>
          <p className="text-sm text-gray-400">
            {isRecording ? (
              <span className="text-red-400 animate-pulse">
                ● Бичиж байна... {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
              </span>
            ) : converting ? (
              "Аудио боловсруулж байна..."
            ) : (
              "Бичээд дуусмагц серверээр өндөр нарийвчлалтай хөрвүүлнэ"
            )}
          </p>
        </div>
      ) : (
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleFile(f);
          }}
          className={`w-full max-w-lg border-2 border-dashed rounded-2xl px-6 py-10 text-center cursor-pointer transition-colors ${
            dragOver ? "border-blue-500 bg-blue-950/30" : "border-gray-700 hover:border-gray-500"
          }`}
        >
          <p className="text-2xl mb-2">📤</p>
          <p className="text-sm text-gray-300">Аудио файл чирэх эсвэл дарж сонгох</p>
          <p className="text-xs text-gray-600 mt-1 uppercase">{ACCEPT_EXT.join(" · ")}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPT_EXT.map((e) => "." + e).join(",")}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = "";
            }}
          />
        </div>
      )}

      {/* Сонгосон аудио + Хөрвүүлэх */}
      {pending && (
        <div className="w-full max-w-lg flex flex-col gap-2 bg-gray-900 border border-gray-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-gray-400">
            <span className="truncate">{pending.name}</span>
            <span>{(pending.blob.size / 1024 / 1024).toFixed(2)} MB</span>
          </div>
          <audio controls src={audioUrl} className="w-full h-9" />
          {sizeWarning && <p className="text-xs text-yellow-500">{sizeWarning}</p>}
          <button
            onClick={transcribe}
            disabled={busy}
            className="mt-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 rounded-xl text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {busy ? "⏳ Хөрвүүлж байна..." : "✨ Хөрвүүлэх"}
          </button>
        </div>
      )}

      {error && (
        <div className="w-full max-w-lg flex items-center gap-2 bg-red-950 border border-red-800 rounded-xl px-4 py-3 text-sm text-red-300">
          <span>⚠️</span> {error}
          <button onClick={() => setError("")} className="ml-auto text-red-500 hover:text-red-300">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

// Бичлэгийг 16kHz mono 16-bit WAV болгоно — Gemini бүх хөтчийн webm/mp4-ийг
// дэмждэггүй тул хамгийн найдвартай формат руу клиент талд хөрвүүлнэ.
async function toWav16kMono(blob: Blob): Promise<Blob> {
  const TARGET_RATE = 16000;
  const arrayBuf = await blob.arrayBuffer();
  const ac = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ac.decodeAudioData(arrayBuf);
  } finally {
    ac.close();
  }
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * TARGET_RATE), TARGET_RATE);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const rendered = await offline.startRendering();
  const samples = rendered.getChannelData(0);

  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_RATE, true);
  view.setUint32(28, TARGET_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}
