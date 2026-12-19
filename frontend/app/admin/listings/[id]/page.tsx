"use client";

import { use } from "react";
import { ListingReviewPanel } from "@/components/admin/ListingReviewPanel";

export default function AdminListingReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <ListingReviewPanel id={id} />;
}
