import { Check, Loader2, X } from "lucide-react";

type Status = "SCHEDULED" | "RECORDING" | "PROCESSING" | "REVIEW" | "DONE" | "FAILED";
const STEPS = ["Scheduled", "Recording", "Meeting ended", "Transcribing & extracting", "Ready"] as const;

/** Where the meeting is in its life, derived from status + whether a transcript exists. */
export function stageIndex(status: Status, hasTranscript: boolean, fromBot: boolean) {
  if (status === "SCHEDULED") return 0;
  if (status === "RECORDING") return 1;
  if (status === "PROCESSING") return hasTranscript || !fromBot ? 3 : 2;
  if (status === "FAILED") return hasTranscript ? 3 : fromBot ? 1 : 3;
  return 4;
}

export function Lifecycle({ status, hasTranscript, fromBot }: { status: Status; hasTranscript: boolean; fromBot: boolean }) {
  const at = stageIndex(status, hasTranscript, fromBot);
  const failed = status === "FAILED";
  const steps = fromBot || status === "SCHEDULED" || status === "RECORDING" ? STEPS : STEPS.slice(3);
  const offset = STEPS.length - steps.length;
  return (
    <ol className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-2 rounded-xl border border-border bg-card/50 p-3 text-xs" aria-label="Meeting progress">
      {steps.map((label, k) => {
        const i = k + offset;
        const state = i < at || (i === at && status === "DONE") || (i === at && status === "REVIEW") ? "done" : i === at ? (failed ? "failed" : "active") : "todo";
        return (
          <li key={label} className="flex items-center gap-2">
            <span className={`grid h-5 w-5 place-items-center rounded-full border ${state === "done" ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-300" : state === "active" ? "border-sky-400/40 bg-sky-400/15 text-sky-300" : state === "failed" ? "border-red-400/40 bg-red-400/15 text-red-300" : "border-border text-muted-foreground"}`}>
              {state === "done" ? <Check className="h-3 w-3" /> : state === "active" ? <Loader2 className="h-3 w-3 animate-spin" /> : state === "failed" ? <X className="h-3 w-3" /> : <span className="text-[10px]">{i + 1}</span>}
            </span>
            <span className={state === "todo" ? "text-muted-foreground" : "font-medium"}>{label}</span>
            {k < steps.length - 1 && <span className="mx-1 hidden h-px w-6 bg-border sm:block" />}
          </li>
        );
      })}
    </ol>
  );
}
