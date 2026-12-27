import type { MetadataRoute } from "next";

/** Lets a phone or computer install AIBOS as an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "AIBOS",
    short_name: "AIBOS",
    description: "Sales, stock, finance and payroll in one place.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#03050b",
    theme_color: "#03050b",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Scan a product", url: "/dashboard/inventory/scan" },
      { name: "Scan an order", url: "/dashboard/sales/scan" },
      { name: "New invoice", url: "/dashboard/invoicing/new" },
    ],
  };
}
