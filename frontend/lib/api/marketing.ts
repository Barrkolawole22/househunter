import { apiFetch } from "@/lib/api-client";

/** Batch 17: admin marketing emails. */

export const AUDIENCES = ["everyone", "posters", "applicants", "no_activity", "has_credit", "new_30d", "state"] as const;
export type Audience = (typeof AUDIENCES)[number];

export const AUDIENCE_LABELS: Record<Audience, { label: string; hint: string }> = {
  everyone: { label: "Everyone", hint: "All renters and posters who haven't unsubscribed" },
  posters: { label: "Posters", hint: "People who have submitted at least one listing" },
  applicants: { label: "Renters who have applied", hint: "Anyone who has applied to a home" },
  no_activity: { label: "Signed up, never used it", hint: "No listing and no application yet" },
  has_credit: { label: "Has reusable credit", hint: "A reminder that their credit is waiting" },
  new_30d: { label: "Joined in the last 30 days", hint: "New accounts" },
  state: { label: "Posters in a state", hint: "People with a listing in the state you choose" },
};

export type CampaignStatus = "draft" | "sending" | "paused" | "sent" | "cancelled";

export interface CampaignInput {
  name: string;
  subject: string;
  preheader: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  audience: Audience;
  state: string;
}

export interface Campaign extends CampaignInput {
  id: string;
  status: CampaignStatus;
  total: number;
  sent: number;
  failed: number;
  createdByName: string;
  startedAt?: string;
  finishedAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketingSettings {
  perMinute: number;
  dailyLimit: number;
  smtpConfigured: boolean;
}

export const getCampaigns = (): Promise<{ campaigns: Campaign[]; settings: MarketingSettings }> =>
  apiFetch("/api/admin/marketing/campaigns");

export const getAudienceCount = (audience: Audience, state?: string): Promise<{ count: number }> => {
  const p = new URLSearchParams({ audience });
  if (state) p.set("state", state);
  return apiFetch(`/api/admin/marketing/audience-count?${p.toString()}`);
};

export const createCampaign = (b: CampaignInput): Promise<Campaign> =>
  apiFetch("/api/admin/marketing/campaigns", { method: "POST", body: b });

export const updateCampaign = (id: string, b: CampaignInput): Promise<Campaign> =>
  apiFetch(`/api/admin/marketing/campaigns/${id}`, { method: "PATCH", body: b });

export const deleteCampaign = (id: string): Promise<{ success: boolean }> =>
  apiFetch(`/api/admin/marketing/campaigns/${id}`, { method: "DELETE" });

export const previewCampaign = (b: Partial<CampaignInput>): Promise<{ html: string }> =>
  apiFetch("/api/admin/marketing/preview", { method: "POST", body: b });

export const sendTestCampaign = (id: string): Promise<{ success: boolean; to: string; smtpConfigured: boolean }> =>
  apiFetch(`/api/admin/marketing/campaigns/${id}/test`, { method: "POST", body: {} });

export const startCampaign = (id: string, confirmCount: number): Promise<{ success: boolean; total: number; runsHere: boolean }> =>
  apiFetch(`/api/admin/marketing/campaigns/${id}/send`, { method: "POST", body: { confirmCount } });

export const pauseCampaign = (id: string) => apiFetch<{ success: boolean }>(`/api/admin/marketing/campaigns/${id}/pause`, { method: "POST", body: {} });
export const resumeCampaign = (id: string) => apiFetch<{ success: boolean }>(`/api/admin/marketing/campaigns/${id}/resume`, { method: "POST", body: {} });
export const cancelCampaign = (id: string) => apiFetch<{ success: boolean }>(`/api/admin/marketing/campaigns/${id}/cancel`, { method: "POST", body: {} });
