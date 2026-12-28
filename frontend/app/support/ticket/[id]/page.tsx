import type { Metadata } from "next";
import { SitePage } from "@/components/site/SiteChrome";
import { GuestTicketView } from "./GuestTicketView";

export const metadata: Metadata = {
  title: "Your support ticket | GoodNeighbour",
  robots: { index: false, follow: false },
  referrer: "no-referrer", // the link carries a private token
};

export default async function GuestTicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { id } = await params;
  const { t } = await searchParams;
  return (
    <SitePage active="contact">
      <GuestTicketView id={id} token={t ?? ""} />
    </SitePage>
  );
}
