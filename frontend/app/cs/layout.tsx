import { CsShell } from "@/components/cs/CsShell";

// Keep staff pages out of search engines and give them a neutral tab title.
export const metadata = { title: "GoodNeighbour", robots: { index: false, follow: false } };

export default function CsLayout({ children }: { children: React.ReactNode }) {
  return <CsShell>{children}</CsShell>;
}
