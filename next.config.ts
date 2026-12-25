import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every signed-in page is per-user, so nothing here benefits from prerendered shells.
  serverExternalPackages: ["mariadb"],
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

export default nextConfig;
