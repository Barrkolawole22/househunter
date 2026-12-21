"use client";

import { useRef, useState } from "react";
import { StepProgress } from "@/components/ui/StepProgress";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { uploadTenancyAgreement } from "@/lib/api/post";
import { UploadIcon, CheckIcon, RefreshIcon } from "@/components/icons/Icons";
import { RequireAuth } from "@/components/app/RequireAuth";

function TenancyAgreementPage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleContinue = async () => {
    if (!file) return;
    setUploading(true);
    await uploadTenancyAgreement(file);
    router.push("/post/listing-details");
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleContinue}
            disabled={!file || uploading}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {uploading ? "Uploading…" : file ? "Continue" : "Upload a document to continue"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-5">
        <StepProgress step={3} total={5} />
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Upload your tenancy agreement</div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          This confirms you&apos;re a real, current tenant of the property — not the landlord, and
          not someone subletting without permission.
        </div>
      </div>

      <div className="mx-5 mb-4">
        {file ? (
          <div className="flex items-center gap-2.5 rounded-2xl bg-primary p-3.5 text-on-primary">
            <div className="flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center rounded-lg bg-white/20">
              <CheckIcon size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-caption font-semibold">{file.name}</div>
              <div className="text-caption text-white/70">{(file.size / 1024).toFixed(0)} KB</div>
            </div>
            <button
              onClick={() => setFile(null)}
              className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-white/20"
            >
              <RefreshIcon size={13} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-2xl border-[1.5px] border-dashed border-ink/25 py-8 text-center"
          >
            <div className="mx-auto mb-2 flex h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-paper-2">
              <UploadIcon size={18} />
            </div>
            <div className="text-meta font-medium text-muted">
              Tap to upload a photo or PDF of your tenancy agreement
            </div>
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,image/*"
          className="hidden"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>

      <div className="mx-5 rounded-2xl bg-paper p-3.5 text-caption leading-relaxed text-ink/60">
        Only used to confirm your tenancy — never shown publicly on your listing.
      </div>
    </AppScreen>
  );
}

export default function TenancyAgreementPageWrapper() {
  return (
    <RequireAuth>
      <TenancyAgreementPage />
    </RequireAuth>
  );
}
