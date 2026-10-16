import { NextResponse } from "next/server";
import { handleInbound, verifyTwilio } from "@/lib/comms/whatsapp";

/** Twilio WhatsApp webhook ("When a message comes in"). Replies with TwiML. */
export async function POST(req: Request) {
  const params = Object.fromEntries(new URLSearchParams(await req.text()));
  if (!verifyTwilio(`${process.env.APP_URL}/api/whatsapp/inbound`, params, req.headers.get("x-twilio-signature"))) return new NextResponse("bad signature", { status: 401 });
  const msg = await handleInbound(params.From ?? "", params.Body ?? "", params.ButtonText);
  const esc = msg.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
  return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?><Response><Message>${esc}</Message></Response>`, { headers: { "content-type": "text/xml" } });
}
