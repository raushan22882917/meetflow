export const dynamic = "force-dynamic";
import { v1, query } from "@/lib/v1";
import { createMeeting, listMeetings, listSchema, meetingCreateSchema } from "@/lib/service";

export const maxDuration = 60;
export const GET = v1("read", async (req, c) => listMeetings(c, listSchema.parse(query(req))));
export const POST = v1("write", async (req, c) => createMeeting(c, meetingCreateSchema.parse(await req.json())), 202);
