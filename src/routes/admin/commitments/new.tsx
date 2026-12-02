import { createFileRoute } from "@tanstack/react-router";
import { PageHead } from "@/components/ui-bits";
import { CommitmentForm } from "@/components/commitment-forms";

export const Route = createFileRoute("/admin/commitments/new")({ component: NewCommitment });

function NewCommitment() {
  return (<>
    <PageHead kicker="New commitment" title="Add a commitment" sub="Use the exact wording and targets from NDP6 or the ministry's strategic plan. Quarterly reports open once it's saved." />
    <div className="max-w-3xl"><CommitmentForm /></div>
  </>);
}
