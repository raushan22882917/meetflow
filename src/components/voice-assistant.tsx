"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GoogleGenAI } from "@google/genai";
import { Mic, MicOff, PhoneOff, Sparkles, Volume2, Loader2 } from "lucide-react";

type Status = "idle" | "connecting" | "listening" | "speaking" | "tool" | "error";

type Outcome = "awaiting" | "approval" | "exception" | "done" | "blocked" | "error";
type LogEntry = { id: number; at: number; tool: string; detail: string; outcome: Outcome; ms: number };

const OUTCOME_LABEL: Record<Outcome, string> = {
  awaiting: "Waiting for your OK",
  approval: "Waiting for an approver",
  exception: "Needs a change",
  done: "Done",
  blocked: "Stopped by safety check",
  error: "Failed",
};
const OUTCOME_CLASS: Record<Outcome, string> = {
  awaiting: "bg-amber-500/15 text-amber-500",
  approval: "bg-sky-500/15 text-sky-500",
  exception: "bg-orange-500/15 text-orange-500",
  done: "bg-emerald-500/15 text-emerald-500",
  blocked: "bg-orange-500/15 text-orange-500",
  error: "bg-red-500/15 text-red-400",
};

/** Turn a tool result into one log line: what the agent did and whether a person had to step in. */
function summarize(tool: string, args: Record<string, any>, result: any, ok: boolean): { detail: string; outcome: Outcome } {
  if (result?.needsApproval) return { detail: (result.reasons ?? []).join(" ") || "A second person must approve", outcome: "approval" };
  if (result?.exception) return { detail: String(result.detail ?? result.exception), outcome: "exception" };
  if (!ok || result?.error) return { detail: String(result?.error ?? "Tool failed"), outcome: "error" };
  if (result?.needsConfirmation) {
    return { detail: String(result.summary ?? tool), outcome: result.blocked ? "blocked" : "awaiting" };
  }
  if (result?.status && result?.approvalId) return { detail: `Approval is ${result.status}`, outcome: result.status === "approved" ? "done" : result.status === "rejected" ? "error" : "approval" };
  if (result?.ok === false) return { detail: String(result.error ?? "Not done"), outcome: "error" };
  if (result?.undone) return { detail: String(result.undone), outcome: "done" };
  if (result?.title) return { detail: String(result.title), outcome: "done" };
  if (Array.isArray(result?.slots)) return { detail: `${result.slots.length} free slot(s) found`, outcome: "done" };
  if (result?.createdCount != null) return { detail: `${result.createdCount} task(s) created`, outcome: "done" };
  return { detail: Object.keys(args).length ? "Looked up the details" : "Completed", outcome: "done" };
}

function floatTo16BitPCM(input: Float32Array): Uint8Array {
  const buf = new ArrayBuffer(input.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(buf);
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function VoiceAssistant() {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [muted, setMuted] = useState(false);
  const [caption, setCaption] = useState<string>("Tap Start to talk with MeetMind via Gemini Live.");
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [heard, setHeard] = useState<{ you: string; agent: string }>({ you: "", agent: "" });
  const [log, setLog] = useState<LogEntry[]>([]);
  const [latency, setLatency] = useState<{ last: number; avg: number; n: number } | null>(null);

  const sessionRef = useRef<any>(null);
  const sessionIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(0);
  const audioInSecRef = useRef<number>(0);
  const audioOutSecRef = useRef<number>(0);
  const toolCountRef = useRef<number>(0);
  const mutedRef = useRef<boolean>(false);
  const logIdRef = useRef<number>(0);
  const turnDoneRef = useRef<boolean>(true); // next transcript text starts a new turn
  const lastVoiceAtRef = useRef<number>(0); // last moment the mic picked up speech
  const awaitingReplyRef = useRef<boolean>(false); // user spoke, no answer audio yet
  const latencyRef = useRef<{ sum: number; n: number }>({ sum: 0, n: 0 });

  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  mutedRef.current = muted;

  const stopPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try { src.stop(); } catch {}
    }
    activeSourcesRef.current.clear();
    if (playCtxRef.current) {
      nextPlayTimeRef.current = playCtxRef.current.currentTime;
    }
  }, []);

  const playPcm24k = useCallback((pcmBytes: Uint8Array) => {
    const ctx = (playCtxRef.current ??= new AudioContext({ sampleRate: 24000 }));
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const samples = pcmBytes.byteLength / 2;
    if (!samples) return;
    const audioBuf = ctx.createBuffer(1, samples, 24000);
    const ch = audioBuf.getChannelData(0);
    const view = new DataView(pcmBytes.buffer, pcmBytes.byteOffset, pcmBytes.byteLength);
    for (let i = 0; i < samples; i++) ch[i] = view.getInt16(i * 2, true) / 32768;

    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    src.connect(ctx.destination);
    if (awaitingReplyRef.current && lastVoiceAtRef.current) {
      const ms = Math.round(performance.now() - lastVoiceAtRef.current);
      awaitingReplyRef.current = false;
      latencyRef.current.sum += ms;
      latencyRef.current.n += 1;
      setLatency({ last: ms, avg: Math.round(latencyRef.current.sum / latencyRef.current.n), n: latencyRef.current.n });
    }
    const startAt = Math.max(ctx.currentTime, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + audioBuf.duration;
    audioOutSecRef.current += audioBuf.duration;

    activeSourcesRef.current.add(src);
    setStatus("speaking");
    src.onended = () => {
      activeSourcesRef.current.delete(src);
      if (activeSourcesRef.current.size === 0) setStatus("listening");
    };
  }, []);

  const reportUsage = useCallback(async (finalStatus: "ended" | "error") => {
    if (!sessionIdRef.current) return;
    const durationSec = startedAtRef.current ? (Date.now() - startedAtRef.current) / 1000 : 0;
    const sid = sessionIdRef.current;
    sessionIdRef.current = null;
    await fetch("/api/gemini/usage", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: sid,
        durationSec,
        audioInputSec: Number(audioInSecRef.current.toFixed(2)),
        audioOutputSec: Number(audioOutSecRef.current.toFixed(2)),
        toolCalls: toolCountRef.current,
        status: finalStatus,
      }),
    }).catch(() => {});
  }, []);

  const stopSession = useCallback(async (finalStatus: "ended" | "error" = "ended") => {
    stopPlayback();
    try { sessionRef.current?.close?.(); } catch {}
    sessionRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    try { await micCtxRef.current?.close(); } catch {}
    micCtxRef.current = null;
    await reportUsage(finalStatus);
    setActiveTool(null);
    setStatus("idle");
  }, [reportUsage, stopPlayback]);

  useEffect(() => () => { void stopSession("ended"); }, [stopSession]);

  const startSession = async () => {
    setErrorMsg(null);
    setStatus("connecting");
    setCaption("Connecting to Gemini Live...");
    audioInSecRef.current = 0;
    audioOutSecRef.current = 0;
    toolCountRef.current = 0;
    latencyRef.current = { sum: 0, n: 0 };
    awaitingReplyRef.current = false;
    lastVoiceAtRef.current = 0;
    setLog([]);
    setLatency(null);
    setHeard({ you: "", agent: "" });
    turnDoneRef.current = true;

    try {
      const tokRes = await fetch("/api/gemini/token", { method: "POST" });
      const tokData = await tokRes.json();
      if (!tokRes.ok) throw new Error(tokData.error || "Could not start Gemini Live session");

      sessionIdRef.current = tokData.sessionId;
      startedAtRef.current = Date.now();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      micStreamRef.current = stream;

      // Vertex AI: browsers cannot do project auth, so the SDK talks to our relay (the ticket is in the URL) and the relay holds the Google Cloud credentials.
      const ai =
        tokData.backend === "vertex"
          ? new GoogleGenAI({ vertexai: true, apiKey: "relay", httpOptions: { baseUrl: tokData.baseUrl, apiVersion: "v1" } })
          : new GoogleGenAI({ apiKey: tokData.token, httpOptions: { apiVersion: "v1alpha" } });
      const liveSession = await ai.live.connect({
        model: tokData.model,
        config: tokData.config,
        callbacks: {
          onopen: () => {
            setStatus("listening");
            setCaption("Listening — ask about meetings, availability, or tasks.");
          },
          onmessage: async (msg: any) => {
            if (msg?.serverContent?.interrupted) {
              stopPlayback();
              setStatus("listening");
              setCaption("Interrupted — listening...");
            }
            const sc = msg?.serverContent;
            const said = sc?.inputTranscription?.text as string | undefined;
            const replied = sc?.outputTranscription?.text as string | undefined;
            if (said || replied) {
              const fresh = turnDoneRef.current;
              turnDoneRef.current = false;
              setHeard((h) => ({
                you: said ? (fresh ? said : h.you + said).trimStart() : fresh ? "" : h.you,
                agent: replied ? (fresh ? replied : h.agent + replied).trimStart() : fresh ? "" : h.agent,
              }));
            }
            if (sc?.turnComplete) turnDoneRef.current = true;
            const parts = msg?.serverContent?.modelTurn?.parts ?? [];
            for (const p of parts) {
              if (p?.inlineData?.data && String(p.inlineData.mimeType || "").startsWith("audio/")) {
                playPcm24k(fromBase64(p.inlineData.data));
              }
              if (p?.text) setCaption(p.text);
            }
            const calls = msg?.toolCall?.functionCalls ?? [];
            if (calls.length) {
              setStatus("tool");
              const responses = [];
              for (const fc of calls) {
                toolCountRef.current += 1;
                setActiveTool(fc.name);
                setCaption(`Running ${fc.name}...`);
                const t0 = performance.now();
                const fcArgs = (fc.args ?? {}) as Record<string, any>;
                const addLog = (result: any, ok: boolean) => {
                  const { detail, outcome } = summarize(fc.name, fcArgs, result, ok);
                  setLog((l) => [{ id: ++logIdRef.current, at: Date.now(), tool: fc.name, detail, outcome, ms: Math.round(performance.now() - t0) }, ...l].slice(0, 30));
                };
                try {
                  const r = await fetch("/api/gemini/tool", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ sessionId: sessionIdRef.current, name: fc.name, args: fc.args ?? {} }),
                  });
                  const data = await r.json();
                  const response = r.ok ? data.result : { error: data.error || "Tool failed" };
                  addLog(response, r.ok);
                  responses.push({ id: fc.id, name: fc.name, response });
                } catch (err) {
                  const response = { error: (err as Error).message };
                  addLog(response, false);
                  responses.push({ id: fc.id, name: fc.name, response });
                }
              }
              setActiveTool(null);
              liveSession.sendToolResponse({ functionResponses: responses });
            }
          },
          onerror: (err: any) => {
            setErrorMsg(err?.message || "Gemini Live connection error");
            void stopSession("error");
          },
          onclose: () => {
            void stopSession("ended");
          },
        },
      });
      sessionRef.current = liveSession;

      const micCtx = new AudioContext({ sampleRate: 16000 });
      micCtxRef.current = micCtx;
      const source = micCtx.createMediaStreamSource(stream);
      const processor = micCtx.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (ev) => {
        if (mutedRef.current || !sessionRef.current) return;
        const input = ev.inputBuffer.getChannelData(0);
        audioInSecRef.current += input.length / 16000;
        let sum = 0;
        for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
        if (Math.sqrt(sum / input.length) > 0.02) {
          lastVoiceAtRef.current = performance.now();
          awaitingReplyRef.current = true;
        }
        const pcm = floatTo16BitPCM(input);
        try {
          sessionRef.current.sendRealtimeInput({
            audio: { data: toBase64(pcm), mimeType: "audio/pcm;rate=16000" },
          });
        } catch {}
      };
      source.connect(processor);
      processor.connect(micCtx.destination);
    } catch (e) {
      setErrorMsg((e as Error).message);
      setStatus("error");
      await stopSession("error");
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-lg transition hover:opacity-90"
      >
        <Sparkles className="h-4 w-4" />
        Gemini Live
      </button>
    );
  }

  return (
    <div className="fixed bottom-5 right-5 z-30 w-96 rounded-2xl border border-border bg-card p-4 shadow-2xl">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold">MeetMind Gemini Live</span>
        </div>
        <button type="button" onClick={() => { void stopSession("ended"); setOpen(false); }} className="text-xs text-muted-foreground hover:text-foreground">
          Close
        </button>
      </div>

      <div className="mb-3 overflow-hidden rounded-xl border border-border/60">
        <img src="/images/meetmind-gemini-live.svg" alt="Gemini Live Voice" className="h-20 w-full object-cover" />
      </div>

      <div className="mb-3 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
        <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
          {status === "connecting" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {status === "speaking" && <Volume2 className="h-3.5 w-3.5 text-primary" />}
          {status === "listening" && <Mic className="h-3.5 w-3.5 text-emerald-500" />}
          <span className="capitalize">{activeTool ? `Tool: ${activeTool}` : status}</span>
        </div>
        <p className="line-clamp-3">{errorMsg ?? caption}</p>
      </div>

      {(heard.you || heard.agent) && (
        <div className="mb-3 space-y-1 rounded-xl border border-border/60 p-2.5 text-[11px]">
          {heard.you && <p><span className="font-medium text-foreground">You: </span><span className="text-muted-foreground">{heard.you}</span></p>}
          {heard.agent && <p className="line-clamp-3"><span className="font-medium text-foreground">Agent: </span><span className="text-muted-foreground">{heard.agent}</span></p>}
        </div>
      )}

      <div className="mb-3 grid grid-cols-3 gap-2 text-center">
        {[
          { label: "Last reply", value: latency ? `${(latency.last / 1000).toFixed(2)}s` : "–" },
          { label: "Average", value: latency ? `${(latency.avg / 1000).toFixed(2)}s` : "–" },
          { label: "Actions", value: String(log.filter((e) => e.outcome === "done").length) },
        ].map((m) => (
          <div key={m.label} className="rounded-lg border border-border/60 px-2 py-1.5">
            <div className="text-sm font-semibold tabular-nums">{m.value}</div>
            <div className="text-[10px] text-muted-foreground">{m.label}</div>
          </div>
        ))}
      </div>

      <div className="mb-3">
        <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-muted-foreground">
          <span>What the agent did</span>
          <span>{log.filter((e) => e.outcome === "awaiting").length ? "needs your OK" : log.filter((e) => e.outcome === "approval").length ? "waiting for approver" : ""}</span>
        </div>
        <ul className="max-h-40 space-y-1 overflow-y-auto" aria-live="polite">
          {log.length === 0 && <li className="rounded-lg bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">Nothing yet. Actions appear here as the agent works.</li>}
          {log.map((e) => (
            <li key={e.id} className="rounded-lg border border-border/60 px-2.5 py-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{e.tool.replace(/_/g, " ")}</span>
                <span className={`rounded px-1.5 py-0.5 text-[10px] ${OUTCOME_CLASS[e.outcome]}`}>{OUTCOME_LABEL[e.outcome]}</span>
              </div>
              <p className="line-clamp-2 text-muted-foreground">{e.detail}</p>
              <div className="text-[10px] text-muted-foreground/70">
                {new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · {e.ms} ms
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex items-center justify-between gap-2">
        {status === "idle" || status === "error" ? (
          <button
            type="button"
            onClick={() => void startSession()}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:opacity-90"
          >
            <Mic className="h-3.5 w-3.5" /> Start Voice Session
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              {muted ? <MicOff className="h-3.5 w-3.5 text-red-500" /> : <Mic className="h-3.5 w-3.5" />}
              {muted ? "Unmute" : "Mute"}
            </button>
            <button
              type="button"
              onClick={() => void stopSession("ended")}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/15 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/25"
            >
              <PhoneOff className="h-3.5 w-3.5" /> End
            </button>
          </>
        )}
      </div>
    </div>
  );
}
