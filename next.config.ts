import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev badge sits bottom left by default, right on top of the
  // "Show the full menu" button when the sidebar is shrunk.
  devIndicators: { position: "bottom-right" },
  poweredByHeader: false,
  // The rules about scripts and frames come with each page (src/proxy.ts).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Secret links (quotes, deliveries, invites) never travel to another site.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        ],
      },
      // Older browsers. The lead form (/f/) is made to be shown on the company's website.
      { source: "/((?!f/).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
    ];
  },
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
