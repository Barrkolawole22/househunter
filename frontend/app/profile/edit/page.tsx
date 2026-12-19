// frontend/app/profile/edit/page.tsx
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppScreen } from "@/components/app/AppScreen";
import { RequireAuth } from "@/components/app/RequireAuth";
import { useAuth } from "@/lib/auth-context";
import { ApiError, resolveUploadUrl } from "@/lib/api-client";

function EditProfileContent() {
  const router = useRouter();
  const { user, updateProfile, uploadAvatar } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  // Once verified, email/phone are locked behind an explicit "Change" action rather
  // than freely editable — changing either un-verifies it (see routes/auth.ts PATCH
  // /api/auth/profile), so this prevents it happening by accident while editing other
  // fields. Unverified fields start unlocked since there's nothing to protect yet.
  const [editingEmail, setEditingEmail] = useState(!user?.emailVerified);
  const [editingPhone, setEditingPhone] = useState(!user?.phoneVerified);
  const [whatsapp, setWhatsapp] = useState(user?.socialLinks?.whatsapp ?? "");
  const [instagram, setInstagram] = useState(user?.socialLinks?.instagram ?? "");
  const [facebook, setFacebook] = useState(user?.socialLinks?.facebook ?? "");
  const [x, setX] = useState(user?.socialLinks?.x ?? "");

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingAvatar(true);
    try {
      await uploadAvatar(file);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't upload that image. Try another.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    setError(null);
    setSaved(false);
    setSubmitting(true);
    try {
      const { phoneOtpJustSent } = await updateProfile({
        name: name.trim() || undefined,
        email: editingEmail ? email.trim() || undefined : undefined,
        phone: editingPhone ? phone.trim() || undefined : undefined,
        socialLinks: {
          whatsapp: whatsapp.trim(),
          instagram: instagram.trim(),
          facebook: facebook.trim(),
          x: x.trim(),
        },
      });
      if (phoneOtpJustSent) {
        router.push(`/verify-phone?userId=${user?.id}&phone=${encodeURIComponent(phone.trim())}&redirect=%2Fprofile`);
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save your changes. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppScreen
      cta={
        <div className="pb-safe border-t border-line bg-card/95 px-5 pt-3.5 backdrop-blur-lg">
          <button
            onClick={handleSave}
            disabled={submitting || !name.trim() || !email.trim() || !phone.trim()}
            className="pressable w-full rounded-[var(--radius-control)] bg-primary py-3.5 text-center text-body font-semibold text-on-primary disabled:opacity-40 min-h-[52px] hover:bg-primary-hover"
          >
            {submitting ? "Saving…" : saved ? "Saved ✓" : "Save changes"}
          </button>
        </div>
      }
    >
      <div className="px-5 pt-9">
        <div className="mb-2 font-display text-heading font-semibold tracking-tight">Edit profile</div>
        <div className="mb-5 text-body leading-relaxed text-muted">
          Social links and photo are only ever shown to renters who&apos;ve already funded the
          viewing deposit on one of your listings.
        </div>
      </div>

      <div className="mx-5 mb-5 flex items-center gap-3.5">
        {user?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={resolveUploadUrl(user.avatarUrl)} alt="" className="h-16 w-16 rounded-full object-cover" />
        ) : (
          <div className="h-16 w-16 rounded-full bg-paper-2" />
        )}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadingAvatar}
          className="rounded-xl border border-line px-3.5 py-2 text-meta font-semibold text-ink/70 disabled:opacity-50"
        >
          {uploadingAvatar ? "Uploading…" : "Change photo"}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png"
          className="hidden"
          onChange={handleAvatarChange}
        />
      </div>

      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      <div className="mx-5 mb-3.5">
        <div className="mb-1.5 flex items-center justify-between">
          <label className="block text-caption font-medium text-ink/60">Email</label>
          {user?.emailVerified && !editingEmail && (
            <button
              type="button"
              onClick={() => setEditingEmail(true)}
              className="text-caption font-semibold text-primary"
            >
              Change
            </button>
          )}
        </div>
        {user?.emailVerified && !editingEmail ? (
          <div className="flex items-center justify-between rounded-2xl border border-line bg-paper-2 px-3.5 py-3 text-meta text-ink/70">
            {user.email}
            <span className="text-caption font-semibold text-green-accent">Verified</span>
          </div>
        ) : (
          <>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
            />
            {email.trim() !== user?.email && (
              <div className="mt-1 text-caption text-accent-ink">
                Changing this will require re-verifying your new email.
              </div>
            )}
          </>
        )}
      </div>

      <div className="mx-5 mb-5">
        <div className="mb-1.5 flex items-center justify-between">
          <label className="block text-caption font-medium text-ink/60">Phone</label>
          {user?.phoneVerified && !editingPhone && (
            <button
              type="button"
              onClick={() => setEditingPhone(true)}
              className="text-caption font-semibold text-primary"
            >
              Change
            </button>
          )}
        </div>
        {user?.phoneVerified && !editingPhone ? (
          <div className="flex items-center justify-between rounded-2xl border border-line bg-paper-2 px-3.5 py-3 text-meta text-ink/70">
            {user.phone}
            <span className="text-caption font-semibold text-green-accent">Verified</span>
          </div>
        ) : (
          <>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
            />
            {phone.trim() !== user?.phone && (
              <div className="mt-1 text-caption text-accent-ink">
                Changing this sends a new code to verify your new number.
              </div>
            )}
          </>
        )}
      </div>

      <div className="mx-5 mb-2 text-meta font-semibold">Social links</div>
      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">WhatsApp number</label>
        <input
          value={whatsapp}
          onChange={(e) => setWhatsapp(e.target.value)}
          placeholder="Defaults to your phone number if left blank"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>
      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Instagram</label>
        <input
          value={instagram}
          onChange={(e) => setInstagram(e.target.value)}
          placeholder="@yourhandle"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>
      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">Facebook</label>
        <input
          value={facebook}
          onChange={(e) => setFacebook(e.target.value)}
          placeholder="Profile link or name"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>
      <div className="mx-5 mb-3.5">
        <label className="mb-1.5 block text-meta font-medium text-ink">X (Twitter)</label>
        <input
          value={x}
          onChange={(e) => setX(e.target.value)}
          placeholder="@yourhandle"
          className="w-full rounded-[var(--radius-control)] border border-line bg-field px-3.5 py-3 text-body outline-none placeholder:text-muted focus:border-primary"
        />
      </div>

      {error && (
        <div className="mx-5 mb-4 rounded-[var(--radius-control)] bg-red-soft px-4 py-3 text-meta text-red">{error}</div>
      )}
    </AppScreen>
  );
}

export default function EditProfilePage() {
  return (
    <RequireAuth>
      <EditProfileContent />
    </RequireAuth>
  );
}
