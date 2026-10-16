import { llmsTxt } from "@/lib/llms";

export const dynamic = "force-dynamic";
export const GET = () => new Response(llmsTxt(), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
