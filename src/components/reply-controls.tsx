"use client";
export type Reply = { mode: "default" | "off" | "files" | "any"; notes: string };

const HELP: Record<Reply["mode"], string> = {
  default: "Uses your workspace setting (Settings → Bot access).",
  off: "The bot stays silent in the chat.",
  files: "Answers questions only from your shared files. Quiet when they don't cover it.",
  any: "Shared files first, then a careful general answer. Never states prices, dates or policies it can't see in your files.",
};

/** How the bot replies to questions in this meeting's chat. Used when scheduling and on the meeting page. */
export function ReplyControls({ value, onChange, disabled }: { value: Reply; onChange: (v: Reply) => void; disabled?: boolean }) {
  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">Bot replies in chat</span>
        <select disabled={disabled} className="h-8 rounded-md border border-border bg-background px-2 text-sm" value={value.mode} onChange={(e) => onChange({ ...value, mode: e.target.value as Reply["mode"] })}>
          <option value="default">Workspace default</option>
          <option value="off">Don't reply</option>
          <option value="files">From my files only</option>
          <option value="any">Files, then general answers</option>
        </select>
      </div>
      <p className="text-xs text-muted-foreground">{HELP[value.mode]}</p>
      {value.mode !== "off" && (
        <textarea disabled={disabled} rows={2} maxLength={600} value={value.notes} onChange={(e) => onChange({ ...value, notes: e.target.value })}
          placeholder="Optional instructions, e.g. “Keep answers to one line. For pricing, say the sales team will follow up.”"
          className="w-full rounded-md border border-border bg-background p-2 text-xs" />
      )}
    </div>
  );
}

export const replyToApi = (r: Reply) => ({ botReply: r.mode === "default" ? null : r.mode, botReplyNotes: r.notes.trim() || null });
