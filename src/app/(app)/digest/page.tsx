import { PageHeader } from "@/components/page-header";
import { DigestView } from "./digest-view";
import { FileText as HeaderIcon } from "lucide-react";

export default function DigestPage() {
  return (
    <>
      <PageHeader icon={HeaderIcon} eyebrow="Knowledge" title="Digest" sub="One briefing across many meetings: decisions, open work and risks." />
      <DigestView />
    </>
  );
}
