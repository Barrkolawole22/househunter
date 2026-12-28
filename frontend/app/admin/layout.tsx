import { AdminShell } from "@/components/admin/AdminShell";

// Keep staff pages out of search engines and give them a neutral tab title.
export const metadata = { title: "GoodNeighbour", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
