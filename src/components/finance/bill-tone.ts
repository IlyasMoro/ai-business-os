import type { Tone } from "@/components/ui-dark/badge";
import type { BillStatus } from "@/lib/bill-rules";

export const BILL_TONE: Record<BillStatus, Tone> = { OPEN: "blue", PART: "yellow", OVERDUE: "red", PAID: "green" };
