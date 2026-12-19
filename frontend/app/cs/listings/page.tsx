"use client";

import Link from "next/link";
import { DataTable } from "@/components/admin/DataTable";
import { TableRowSkeleton } from "@/components/ui/Skeleton";
import { useCachedData, isList } from "@/lib/use-cached-data";
import { getAdminListings } from "@/lib/api/admin";
import type { Listing } from "@/lib/types";

export default function CsListingsPage() {
  const { data: listings, isLoading } = useCachedData<Listing[]>("cs-listings-pending", () =>
    getAdminListings("pending"),
    { validate: isList }
  );

  return (
    <div>
      <div className="mb-4.5">
        <div className="font-display text-title font-semibold">Poster verification calls</div>
        <div className="mt-0.5 text-caption text-grey">{listings?.length ?? "…"} pending review</div>
      </div>

      <DataTable columns={["Listing", "Occupant", "Move-out", "Submitted", "Action"]}>
        {isLoading || !listings ? (
          <>
            <TableRowSkeleton />
            <TableRowSkeleton />
            <TableRowSkeleton />
          </>
        ) : listings.length === 0 ? (
          <tr>
            <td colSpan={5} className="p-8 text-center text-meta text-grey">
              Nothing pending right now.
            </td>
          </tr>
        ) : (
          listings.map((listing) => (
            <tr key={listing.id}>
              <td className="border-b border-line-admin px-2.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <div className={`h-9 w-9 flex-shrink-0 rounded-lg ${listing.thumbnailGradient}`} />
                  <div>
                    <div className="font-semibold">{listing.title}</div>
                    <div className="text-caption text-grey">{listing.areaTag}</div>
                  </div>
                </div>
              </td>
              <td className="border-b border-line-admin px-2.5 py-2.5">{listing.poster.name}</td>
              <td className="border-b border-line-admin px-2.5 py-2.5">
                {listing.poster.movingOutLabel.replace("Moving out in ", "")}
              </td>
              <td className="border-b border-line-admin px-2.5 py-2.5">{listing.postedDaysAgo} days ago</td>
              <td className="border-b border-line-admin px-2.5 py-2.5">
                <Link
                  href={`/cs/listings/${listing.id}`}
                  className="rounded-[9px] bg-paper px-3.5 py-2 text-caption font-semibold text-ink"
                >
                  Verify →
                </Link>
              </td>
            </tr>
          ))
        )}
      </DataTable>
    </div>
  );
}
