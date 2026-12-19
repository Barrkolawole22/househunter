import { redirect } from "next/navigation";

// The old single-question poster confirmation was replaced by the full post-inspection
// checklist. Keep this URL alive (old emails/bookmarks) by forwarding to it.
export default async function OccupantConfirmRedirect({
  params,
}: {
  params: Promise<{ applicantId: string }>;
}) {
  const { applicantId } = await params;
  redirect(`/inspection/${applicantId}/feedback`);
}
