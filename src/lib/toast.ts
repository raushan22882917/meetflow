export type ToastKind = "success" | "error" | "info";
/** Show a small message from any client code: toast("Saved") or toast("Could not save", "error"). */
export function toast(message: string, kind: ToastKind = "success") {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("app:toast", { detail: { message, kind } }));
}
