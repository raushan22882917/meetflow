export async function register() {
  // Node-only code lives in a separate module so the edge bundle never sees it.
  if (process.env.NEXT_RUNTIME === "nodejs") await (await import("./instrumentation-node")).startScheduler();
}
