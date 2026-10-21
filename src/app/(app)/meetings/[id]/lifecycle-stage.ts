export type Status = "SCHEDULED" | "RECORDING" | "PROCESSING" | "REVIEW" | "DONE" | "FAILED";

/** Where the meeting is in its life, derived from status + whether a transcript exists. */
export function stageIndex(status: Status, hasTranscript: boolean, fromBot: boolean) {
  if (status === "SCHEDULED") return 0;
  if (status === "RECORDING") return 1;
  if (status === "PROCESSING") return hasTranscript || !fromBot ? 3 : 2;
  if (status === "FAILED") return hasTranscript ? 3 : fromBot ? 1 : 3;
  return 4;
}
