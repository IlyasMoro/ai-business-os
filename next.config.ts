import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge sits bottom left by default, right on top of the
  // "Show the full menu" button when the sidebar is shrunk.
  devIndicators: { position: "bottom-right" },
  experimental: {
    // Pages loaded ahead (pointing at a menu item) are used for at most 30
    // seconds, so figures are never older than that.
    staleTimes: { static: 30, dynamic: 0 },
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
