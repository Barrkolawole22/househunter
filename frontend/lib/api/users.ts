import { apiFetch } from "@/lib/api-client";

export interface PublicProfile {
  userId: string;
  name: string;
  avatarUrl: string | null;
  verification: "nin" | "email" | "phone";
  memberSince: string;
  rating: number | null;
  ratingCount: number;
  listings: {
    id: string;
    title: string;
    price: number;
    bedrooms: string;
    areaTag: string;
    photoUrl: string | null;
  }[];
}

/** GET /api/users/:id/profile — a poster's public profile (registered users only). */
export function getPublicProfile(userId: string): Promise<PublicProfile> {
  return apiFetch(`/api/users/${userId}/profile`);
}
