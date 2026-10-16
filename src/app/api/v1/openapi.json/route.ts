export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { openApi } from "@/lib/api-docs";

export const GET = () => NextResponse.json(openApi(process.env.APP_URL ?? "http://localhost:3000"), { headers: { "access-control-allow-origin": "*" } });
