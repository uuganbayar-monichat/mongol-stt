"use client";
import { useEffect, useRef, useState } from "react";

const WS_BASE =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";
const MODEL = "models/gemini-3.5-live-translate-preview";

const LANGS = [
  { code: "en", label: "🇬🇧 Англи" },
  { code: "ja", label: "🇯🇵 Япон" },
  { code: "zh", label: "🇨🇳 Хятад" },
  { code: "ko", label: "🇰🇷 Солонгос" },
  { code: "ru", label: "🇷🇺 Орос" },
];

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function LiveTranslate() {
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [target, setTarget] = useState("en");
  // Done — turn дууссан баталгаажсан бичвэр (тод), live — явагдаж буй turn-ийн бичвэр (бүдэг)
  const [txt, setTxt] = useState({ inDone: "", inLive: "", outDone: "", outLive: "" });
  const [muted, setMuted] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const playTimeRef = useRef(0);
  const mutedRef = useRef(false);

  function playChunk(b64: string) {
    if (mutedRef.current) return;
    if (!playCtxRef.current) {
      playCtxRef.current = new AudioContext({ sampleRate: 24000 });
      playTimeRef.current = 0;
    }
    const ctx = playCtxRef.current;
    const bytes = b64ToBytes(b64);
    const samples = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
    const buf = ctx.createBuffer(1, samples.length, 24000);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < samples.length; i++) ch[i] = samples[i] / 32768;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const startAt = Math.max(ctx.currentTime, playTimeRef.current);
    src.start(startAt);
    playTimeRef.current = startAt + buf.duration;
  }

  async function start() {
    setError("");
    setTxt({ inDone: "", inLive: "", outDone: "", outLive: "" });
    setStatus("Холбогдож байна...");

    let token = "";
    try {
      const res = await fetch("/api/live-token", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.token) {
        setError(data.error || "Token авч чадсангүй");
        setStatus("");
        return;
      }
      token = data.token;
    } catch {
      setError("Token авч чадсангүй");
      setStatus("");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("Микрофоны зөвшөөрөл олгоно уу");
      setStatus("");
      return;
    }
    streamRef.current = stream;

    const param = token.startsWith("auth_tokens/")
      ? `access_token=${encodeURIComponent(token)}`
      : `key=${encodeURIComponent(token)}`;
    const ws = new WebSocket(`${WS_BASE}?${param}`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          setup: {
            model: MODEL,
            generationConfig: {
              responseModalities: ["AUDIO"],
              translationConfig: {
                targetLanguageCode: target,
                echoTargetLanguage: true,
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
        })
      );
    };

    ws.onmessage = async (e) => {
      const raw = typeof e.data === "string" ? e.data : await (e.data as Blob).text();
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }

      if (msg.setupComplete !== undefined) {
        startMic(ws, stream);
        setActive(true);
        setStatus("🔴 Ярьж байна — орчуулга бодит цагт гарна");
        return;
      }

      const sc = msg.serverContent as
        | {
            inputTranscription?: { text?: string };
            outputTranscription?: { text?: string };
            modelTurn?: { parts?: { inlineData?: { data?: string } }[] };
            turnComplete?: boolean;
          }
        | undefined;
      if (!sc) return;

      if (sc.inputTranscription?.text) {
        setTxt((t) => ({ ...t, inLive: t.inLive + sc.inputTranscription!.text }));
      }
      if (sc.outputTranscription?.text) {
        setTxt((t) => ({ ...t, outLive: t.outLive + sc.outputTranscription!.text }));
      }
      if (sc.turnComplete) {
        // Turn дуусмагц явцын бичвэрийг баталгаажсан руу шилжүүлнэ
        setTxt((t) => ({
          inDone: t.inDone + t.inLive + (t.inLive ? "\n" : ""),
          inLive: "",
          outDone: t.outDone + t.outLive + (t.outLive ? "\n" : ""),
          outLive: "",
        }));
      }
      for (const part of sc.modelTurn?.parts ?? []) {
        if (part.inlineData?.data) playChunk(part.inlineData.data);
      }
    };

    ws.onerror = () => {
      setError("Gemini-тэй холбогдож чадсангүй");
      stopAll();
    };
    ws.onclose = (ev) => {
      if (ev.code !== 1000 && active) setError(`Холболт тасарлаа (${ev.code})`);
      stopAll();
    };
  }

  function startMic(ws: WebSocket, stream: MediaStream) {
    const ctx = new AudioContext({ sampleRate: 16000 });
    micCtxRef.current = ctx;
    const src = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(2048, 1, 1);
    src.connect(proc);
    proc.connect(ctx.destination);

    proc.onaudioprocess = (ev) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const f32 = ev.inputBuffer.getChannelData(0);
      const i16 = new Int16Array(f32.length);
      for (let i = 0; i < f32.length; i++) {
        const s = Math.max(-1, Math.min(1, f32[i]));
        i16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      let bin = "";
      const bytes = new Uint8Array(i16.buffer);
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      ws.send(
        JSON.stringify({
          realtimeInput: {
            audio: { data: btoa(bin), mimeType: "audio/pcm;rate=16000" },
          },
        })
      );
    };
  }

  function stopAll() {
    wsRef.current?.close();
    wsRef.current = null;
    micCtxRef.current?.close();
    micCtxRef.current = null;
    playCtxRef.current?.close();
    playCtxRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setActive(false);
    setStatus("");
    // Зогсоход явцын бичвэрийг баталгаажсанд нэгтгэнэ
    setTxt((t) => ({
      inDone: t.inDone + t.inLive,
      inLive: "",
      outDone: t.outDone + t.outLive,
      outLive: "",
    }));
  }

  // Бичвэр нэмэгдэхэд хоёр самбарыг автоматаар доош гүйлгэнэ
  const inPaneRef = useRef<HTMLDivElement>(null);
  const outPaneRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    for (const ref of [inPaneRef, outPaneRef]) {
      if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [txt]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-sm text-gray-400">Монгол →</span>
        <select
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          disabled={active}
          className="bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:opacity-50"
        >
          {LANGS.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
        <button
          onClick={active ? stopAll : start}
          className={`px-5 py-2 rounded-xl text-sm font-medium transition-colors ${
            active ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-500"
          }`}
        >
          {active ? "⏹ Зогсоох" : "🎙 Шууд орчуулга эхлэх"}
        </button>
        <button
          onClick={() => {
            mutedRef.current = !muted;
            setMuted(!muted);
          }}
          className="px-3 py-2 rounded-xl text-sm bg-gray-800 border border-gray-700 hover:bg-gray-700 transition-colors"
          title="Орчуулсан дууг асаах/унтраах"
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>

      {status && <p className="text-sm text-red-400 animate-pulse">{status}</p>}
      {error && (
        <div className="flex items-center gap-2 bg-red-950 border border-red-800 rounded-xl px-4 py-3 text-sm text-red-300">
          <span>⚠️</span> {error}
          <button onClick={() => setError("")} className="ml-auto text-red-500 hover:text-red-300">
            ✕
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
        <div className="flex flex-col gap-2">
          <span className="text-xs text-gray-500 uppercase tracking-wide">Таны яриа (Монгол)</span>
          <div
            ref={inPaneRef}
            className="flex-1 min-h-40 max-h-80 bg-gray-900 border border-gray-700 rounded-2xl p-4 text-base leading-relaxed overflow-y-auto whitespace-pre-wrap"
          >
            {!txt.inDone && !txt.inLive && (
              <span className="text-gray-600">Энд таны яриа гарна...</span>
            )}
            <span className="text-gray-100">{txt.inDone}</span>
            {txt.inLive && <span className="text-gray-500 italic">{txt.inLive}</span>}
            {active && (
              <span className="inline-block w-0.5 h-5 bg-blue-400 ml-0.5 align-text-bottom animate-pulse" />
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-xs text-gray-500 uppercase tracking-wide">
            Орчуулга ({LANGS.find((l) => l.code === target)?.label})
          </span>
          <div
            ref={outPaneRef}
            className="flex-1 min-h-40 max-h-80 bg-gray-900 border border-blue-900 rounded-2xl p-4 text-base leading-relaxed overflow-y-auto whitespace-pre-wrap"
          >
            {!txt.outDone && !txt.outLive && (
              <span className="text-gray-600">Орчуулга энд гарна...</span>
            )}
            <span className="text-blue-100">{txt.outDone}</span>
            {txt.outLive && <span className="text-blue-300/50 italic">{txt.outLive}</span>}
            {active && (
              <span className="inline-block w-0.5 h-5 bg-blue-400 ml-0.5 align-text-bottom animate-pulse" />
            )}
          </div>
        </div>
      </div>

      <p className="text-xs text-gray-600">
        💡 Gemini 3.5 Live Translate (preview) — таны яриаг бодит цагт орчуулж, дуу хоолойгоор
        давтан гаргана. <span className="text-gray-400">GEMINI_API_KEY</span> шаардлагатай.
      </p>
    </div>
  );
}
