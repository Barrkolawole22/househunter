"use client";

import { useState } from "react";
import { StepProgress } from "@/components/ui/StepProgress";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { submitListingDetails, setInspectionSlots } from "@/lib/api/post";
import { BEDROOM_TYPES, BEDROOM_TYPE_LABELS, type BedroomType } from "@/lib/listing-taxonomy";
import { CheckIcon } from "@/components/icons/Icons";
import { formatNaira } from "@/lib/format";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useNow } from "@/lib/hooks/useNow";
import { usePublicConfig, estimateServiceFee } from "@/lib/api/config";

const TAG_OPTIONS = [
  "Self-contained",
  "Prepaid meter",
  "Gated compound",
  "Water heater",
  "BQ included",
  "Borehole",
];

function ListingDetailsPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [areaTag, setAreaTag] = useState("");
  const [bedrooms, setBedrooms] = useState<BedroomType | null>(null);
  const [price, setPrice] = useState("");
  const [agencyFee, setAgencyFee] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  // Each entry is a <input type="datetime-local"> value, e.g. "2026-08-15T10:00" —
  // interpreted in the occupant's own local time, which for real users is Nigeria time.
  const [slots, setSlots] = useState<string[]>([""]);
  const [submitting, setSubmitting] = useState(false);
  const [slotError, setSlotError] = useState<string | null>(null);

  const priceNum = Number(price.replace(/[^\d]/g, ""));
  const agencyFeeNum = Number(agencyFee.replace(/[^\d]/g, ""));
  // Estimate only — the authoritative % and figure are computed server-side from
  // `price` (see env.serviceFeePercentOfRent), never from agencyFee.
  const feeConfig = usePublicConfig();
  const estimatedServiceFee = estimateServiceFee(priceNum, feeConfig);

  // Minimum selectable value for the picker — an hour from now, formatted for
  // datetime-local's required "YYYY-MM-DDTHH:mm" shape in the browser's local time.
  const now = useNow();
  const minDateTime = (() => {
    const d = new Date(now + 60 * 60 * 1000);
    d.setSeconds(0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  })();

  const toggleTag = (tag: string) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const updateSlot = (i: number, value: string) => {
    setSlots((prev) => prev.map((s, idx) => (idx === i ? value : s)));
  };

  const addSlot = () => setSlots((prev) => [...prev, ""]);
  const removeSlot = (i: number) => setSlots((prev) => prev.filter((_, idx) => idx !== i));

  const filledSlots = slots.filter(Boolean);
  const valid =
    title.trim().length > 3 &&
    areaTag.trim().length > 1 &&
    Boolean(bedrooms) &&
    priceNum > 0 &&
    filledSlots.length > 0 &&
    filledSlots.every((s) => new Date(s).getTime() > now);

  const handleContinue = async () => {
    if (!valid || !bedrooms) return;
    setSlotError(null);
    setSubmitting(true);
    try {
      const res = await submitListingDetails({
        title: title.trim(),
        price: priceNum,
        agencyFee: agencyFeeNum > 0 ? agencyFeeNum : undefined,
        areaTag: areaTag.trim(),
        bedrooms,
        description: description.trim(),
        tags,
      });
      await setInspectionSlots(
        res.listingId,
        filledSlots.map((s) => new Date(s).toISOString())
      );
      router.push(`/post/review?listingId=${encodeURIComponent(res.listingId)}`);
    } catch {
      setSlotError("Couldn't save inspection slots — make sure each one is in the future.");
      setSubmitting(false);
    }
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleContinue}
            disabled={!valid || submitting}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Saving…" : "Continue"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-5">
        <StepProgress step={4} total={5} />
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Describe the listing</div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          These details are what renters see when deciding whether to apply.
        </div>
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Listing title</label>
        <input
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. 2 Bed Flat · Off Freedom Way"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Area / neighbourhood</label>
        <input
          name="areaTag"
          value={areaTag}
          onChange={(e) => setAreaTag(e.target.value)}
          placeholder="e.g. Lekki, Lagos"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Bedrooms</label>
        <div className="flex flex-wrap gap-1.5">
          {BEDROOM_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setBedrooms(type)}
              className={`rounded-full border px-3 py-1.5 text-caption font-medium ${
                bedrooms === type ? "border-blue bg-blue text-white" : "border-line text-ink/70"
              }`}
            >
              {BEDROOM_TYPE_LABELS[type]}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-5 mb-3.5 flex gap-2.5">
        <div className="flex-1">
          <label className="mb-1.5 block text-meta font-medium text-ink">Annual rent (₦)</label>
          <input
          name="price"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))}
            inputMode="numeric"
            placeholder="1500000"
            className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
          />
        </div>
        <div className="flex-1">
          <label className="mb-1.5 block text-meta font-medium text-ink">
            Typical agency fee (₦) <span className="text-ink/35">(optional, for comparison)</span>
          </label>
          <input
          name="agencyFee"
            value={agencyFee}
            onChange={(e) => setAgencyFee(e.target.value.replace(/[^\d]/g, ""))}
            inputMode="numeric"
            placeholder="525000"
            className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
          />
        </div>
      </div>

      {priceNum > 0 && (
        <div className="mx-5 mb-3.5 rounded-2xl bg-blue/5 px-3.5 py-3 text-meta text-ink/65">
          Estimated HouseHunter service fee
          {priceNum < feeConfig.lowRentThreshold
            ? " (flat, for rent under " + formatNaira(feeConfig.lowRentThreshold) + ")"
            : ` (${feeConfig.serviceFeePercent}% of annual rent)`}
          :{" "}
          <span className="font-data font-semibold text-accent-ink">{formatNaira(estimatedServiceFee)}</span>{" "}
          — final figure and Viewing Deposit / Balance Payment split are confirmed server-side.
        </div>
      )}

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">
          Description <span className="text-ink/35">(optional)</span>
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="Anything renters should know before applying…"
          className="w-full resize-none rounded-2xl border border-line bg-card px-3.5 py-3 text-meta outline-none placeholder:text-ink/35"
        />
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Features</label>
        <div className="flex flex-wrap gap-1.5">
          {TAG_OPTIONS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-caption font-medium ${
                tags.includes(tag) ? "border-blue bg-blue text-white" : "border-line text-ink/70"
              }`}
            >
              {tags.includes(tag) && <CheckIcon size={11} />}
              {tag}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-5 mb-4">
        <label className="mb-1.5 block text-meta font-medium text-ink">
          Inspection slots — pick a date and time
        </label>
        {slots.map((slot, i) => (
          <div key={i} className="mb-2 flex gap-2">
            <input
              name="slot"
              type="datetime-local"
              value={slot}
              min={minDateTime}
              onChange={(e) => updateSlot(i, e.target.value)}
              className="flex-1 rounded-2xl border border-line bg-card px-3.5 py-2.5 text-meta outline-none placeholder:text-ink/35"
            />
            {slots.length > 1 && (
              <button
                type="button"
                onClick={() => removeSlot(i)}
                className="rounded-2xl border border-line px-3 text-meta text-muted"
              >
                Remove
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={addSlot}
          className="mt-1 text-meta font-semibold text-blue"
        >
          + Add another slot
        </button>
        {slotError && <div className="mt-2 text-caption text-red">{slotError}</div>}
      </div>
    </AppScreen>
  );
}

export default function ListingDetailsPageWrapper() {
  return (
    <RequireAuth>
      <ListingDetailsPage />
    </RequireAuth>
  );
}
