import { requireCtx } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { NewMeetingForm } from "./form";

export default async function NewMeeting() {
  await requireCtx("MEMBER");
  return (
    <>
      <PageHeader title="Add a meeting" sub="Paste a transcript or upload a transcript/recording. English, Hindi and Hinglish are supported." />
      <NewMeetingForm />
    </>
  );
}
