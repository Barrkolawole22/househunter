"use client";

import { use } from "react";
import Link from "next/link";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { RatingDisplay } from "@/components/ui/StarRating";
import { useCachedData, isObjectWith } from "@/lib/use-cached-data";
import { resolveUploadUrl, ApiError } from "@/lib/api-client";
import { formatNaira } from "@/lib/format";
import { BEDROOM_TYPE_LABELS } from "@/lib/listing-taxonomy";
import { getPublicProfile } from "@/lib/api/users";

const VERIFICATION_LABEL = {
  nin: "NIN verified",
  email: "Email verified",
  phone: "Phone verified",
} as const;

function ProfileContent({ id }: { id: string }) {
  const { data, isLoading, error } = useCachedData(`public-profile-${id}`, () => getPublicProfile(id), {
    validate: isObjectWith("name"),
    onError: "return",
  });

  if (error) {
    return (
      <AppScreen>
        <div className="px-5 pt-16 text-center text-meta text-ink/60">
          {error instanceof ApiError && error.status === 404
            ? "This profile isn't available."
            : "Couldn't load this profile."}
          <div className="mt-4">
            <Link href="/" className="font-semibold text-primary">
              Back to listings
            </Link>
          </div>
        </div>
      </AppScreen>
    );
  }
  if (isLoading || !data) return <AppScreen>{null}</AppScreen>;

  const joined = new Date(data.memberSince).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

  return (
    <AppScreen>
      <div className="px-5 pb-4 pt-6">
        <Link href="/" className="mb-3 inline-block text-caption font-semibold text-primary">
          ← Listings
        </Link>
        <div className="flex items-center gap-3.5">
          {data.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolveUploadUrl(data.avatarUrl)} alt="" className="h-16 w-16 rounded-full object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-paper-2 font-display text-heading font-semibold text-muted">
              {data.name[0]?.toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate font-display text-title font-semibold">{data.name}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-muted">
              <span className="font-semibold text-primary">{VERIFICATION_LABEL[data.verification]}</span>
              <RatingDisplay average={data.rating} count={data.ratingCount} />
              <span>Member since {joined}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="px-5 pb-2 font-data text-caption tracking-wide text-muted">
        LISTINGS ({data.listings.length})
      </div>
      {data.listings.length === 0 ? (
        <div className="px-5 pb-8 text-meta text-muted">No live listings right now.</div>
      ) : (
        data.listings.map((l) => (
          <Link
            key={l.id}
            href={`/listings/${l.id}`}
            className="mx-5 mb-3 flex gap-3 rounded-2xl border border-line p-3"
          >
            {l.photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={resolveUploadUrl(l.photoUrl)} alt="" className="h-16 w-16 flex-shrink-0 rounded-xl object-cover" />
            ) : (
              <div className="h-16 w-16 flex-shrink-0 rounded-xl bg-primary/10" />
            )}
            <div className="min-w-0">
              <div className="truncate text-meta font-semibold">{l.title}</div>
              <div className="truncate text-caption text-muted">
                {BEDROOM_TYPE_LABELS[l.bedrooms as keyof typeof BEDROOM_TYPE_LABELS] ?? l.bedrooms} · {l.areaTag}
              </div>
              <div className="mt-1 font-data text-meta font-medium text-accent-ink">
                {formatNaira(l.price, true)}
                <span className="text-caption text-muted"> /yr</span>
              </div>
            </div>
          </Link>
        ))
      )}
    </AppScreen>
  );
}

export default function PublicProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RequireAuth>
      <ProfileContent id={id} />
    </RequireAuth>
  );
}
