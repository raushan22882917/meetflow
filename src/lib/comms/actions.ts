import { decrypt, encrypt } from "../crypto";

export type ActionKind = "done" | "snooze" | "help";

/** Signed, expiring, single-purpose links (email / Teams buttons). Opening shows a confirm page; POST performs it. */
export function actionUrl(taskId: string, action: ActionKind) {
  const token = encrypt(JSON.stringify({ t: taskId, a: action, exp: Date.now() + 14 * 86400_000 }));
  return `${process.env.APP_URL}/api/t/${token}`;
}

export function readAction(token: string): { t: string; a: ActionKind } | null {
  try {
    const p = JSON.parse(decrypt(token));
    return p.exp > Date.now() ? p : null;
  } catch {
    return null;
  }
}
