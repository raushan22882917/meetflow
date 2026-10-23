import { PageHeader } from "@/components/page-header";
import { DigestView } from "./digest-view";

export default function DigestPage() {
  return (
    <>
      <PageHeader title="Digest" sub="One briefing across many meetings: decisions, open work and risks." />
      <DigestView />
    </>
  );
}
