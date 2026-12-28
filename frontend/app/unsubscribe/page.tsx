import type { Metadata } from "next";
import { SitePage } from "@/components/site/SiteChrome";
import { UnsubscribeView } from "./UnsubscribeView";

export const metadata: Metadata = {
  title: "Email preferences | GoodNeighbour",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <SitePage>
      <UnsubscribeView token={t ?? ""} />
    </SitePage>
  );
}
