import { inngest } from "@/inngest/client";

/** Event name → typed payload. */
export type Events = {
  "meeting/process": { meetingId: string };
  "task/approved": { taskId: string };
  "task/updated": { taskId: string; fields: string[] };
  "meeting/summary": { meetingId: string };
  "bot/transcript": { botId: string };
  "webhook/emit": { workspaceId: string; event: "meeting.processed" | "task.created" | "task.updated" | "task.completed"; taskId?: string; meetingId?: string };
};

type Handlers = { [K in keyof Events]: (d: Events[K]) => Promise<unknown> };
let registry: Handlers | null = null;

export function registerHandlers(h: Handlers) {
  registry = h;
}

const inngestConfigured = () => !!(process.env.INNGEST_EVENT_KEY || process.env.INNGEST_DEV);

/**
 * Enqueue a background event. With Inngest configured it goes through the queue (durable, retried).
 * Without (local dev) it runs in-process so the app works with zero infrastructure.
 */
export async function dispatch<K extends keyof Events>(name: K, data: Events[K]) {
  if (inngestConfigured()) return inngest.send({ name, data });
  const { handlers } = await import("./handlers");
  registry ??= handlers;
  setImmediate(() => {
    Promise.resolve(registry![name](data as never)).catch((e) => console.error(`[job:${name}]`, e));
  });
}
