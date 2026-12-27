import * as z from "zod";
import { lineQuantity } from "@/lib/validation/quantity";

export const PurchaseOrderStatusValues = ["DRAFT", "ORDERED", "RECEIVED", "CANCELLED"] as const;

export const SupplierSchema = z.object({
  name: z.string().min(1, { error: "Name is required." }).trim(),
  email: z.union([z.email({ error: "Enter a valid email." }), z.literal("")]).optional(),
  phone: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  paymentDays: z.coerce.number().int().min(0).max(365).optional(),
});

export const PurchaseOrderSchema = z.object({
  supplierId: z.string().min(1, { error: "Select a supplier." }),
  expectedDate: z.union([z.iso.date(), z.literal("")]).optional(),
});

export const PurchaseOrderItemSchema = z.object({
  productId: z.string().min(1, { error: "Select a product." }),
  quantity: lineQuantity(),
  unitCost: z.coerce
    .number({ error: "Enter a valid unit cost." })
    .min(0, { error: "Unit cost can't be negative." }),
});
