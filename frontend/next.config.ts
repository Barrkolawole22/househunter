import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next 16 blocks dev-server requests (/_next/*, HMR) from any origin other than
  // localhost. Without this, opening the app via the LAN IP loops on refresh.
  allowedDevOrigins: ["192.168.1.124", "192.168.*.*"],
  // Turbopack walks up from this folder looking for a lockfile to infer the
  // workspace root, and warns if it finds more than one (e.g. another package-lock
  // further up the tree). Pinning the root here to this folder itself silences that
  // — it's cosmetic either way, this project only has one real install (this one).
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
