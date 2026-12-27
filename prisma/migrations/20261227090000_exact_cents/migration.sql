-- Exact cents. Amounts were stored as binary fractions, in which 0.10 can't
-- be written exactly, so adding thousands of them drifts by a cent now and
-- then. From here on the database keeps them as exact decimals: amounts to
-- the cent, prices and costs per piece to a hundredth of a cent, quantities to
-- three decimals like the app already does (recipes to six). What is stored
-- today is rounded to that once. The app keeps reading and writing plain
-- numbers, so prisma/schema.prisma still says Float.

-- A column that a trigger watches can't change its type.
DROP TRIGGER "Product_revalue" ON "Product";

ALTER TABLE "BranchStock"
  ALTER COLUMN "quantity" TYPE numeric(16,3),
  ALTER COLUMN "reorderLevel" TYPE numeric(16,3);
ALTER TABLE "StockTransferItem"
  ALTER COLUMN "quantity" TYPE numeric(16,3);
ALTER TABLE "FraudSettings"
  ALTER COLUMN "twoPersonPurchases" TYPE numeric(16,2);
ALTER TABLE "FraudAlert"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "Customer"
  ALTER COLUMN "creditLimit" TYPE numeric(16,2);
ALTER TABLE "Deal"
  ALTER COLUMN "value" TYPE numeric(16,2);
ALTER TABLE "Product"
  ALTER COLUMN "cost" TYPE numeric(16,4),
  ALTER COLUMN "unitPrice" TYPE numeric(16,4),
  ALTER COLUMN "stockQty" TYPE numeric(16,3),
  ALTER COLUMN "reorderLevel" TYPE numeric(16,3),
  ALTER COLUMN "lotSize" TYPE numeric(16,3);
ALTER TABLE "PurchaseOrder"
  ALTER COLUMN "totalAmount" TYPE numeric(16,2);
ALTER TABLE "PurchaseOrderItem"
  ALTER COLUMN "quantity" TYPE numeric(16,3),
  ALTER COLUMN "unitCost" TYPE numeric(16,4);
ALTER TABLE "Order"
  ALTER COLUMN "totalAmount" TYPE numeric(16,2);
ALTER TABLE "OrderItem"
  ALTER COLUMN "quantity" TYPE numeric(16,3),
  ALTER COLUMN "unitPrice" TYPE numeric(16,4);
ALTER TABLE "Quote"
  ALTER COLUMN "totalAmount" TYPE numeric(16,2);
ALTER TABLE "DealItem"
  ALTER COLUMN "quantity" TYPE numeric(16,3),
  ALTER COLUMN "unitPrice" TYPE numeric(16,4);
ALTER TABLE "QuoteItem"
  ALTER COLUMN "quantity" TYPE numeric(16,3),
  ALTER COLUMN "unitPrice" TYPE numeric(16,4);
ALTER TABLE "ReturnAuthorization"
  ALTER COLUMN "refundAmount" TYPE numeric(16,2);
ALTER TABLE "ReturnItem"
  ALTER COLUMN "quantity" TYPE numeric(16,3),
  ALTER COLUMN "unitPrice" TYPE numeric(16,4);
ALTER TABLE "Invoice"
  ALTER COLUMN "totalAmount" TYPE numeric(16,2),
  ALTER COLUMN "amountPaid" TYPE numeric(16,2),
  ALTER COLUMN "amountCredited" TYPE numeric(16,2);
ALTER TABLE "InvoiceLineItem"
  ALTER COLUMN "quantity" TYPE numeric(16,3),
  ALTER COLUMN "unitPrice" TYPE numeric(16,4);
ALTER TABLE "Transaction"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "Employee"
  ALTER COLUMN "salary" TYPE numeric(16,2);
ALTER TABLE "PayrollRun"
  ALTER COLUMN "totalAmount" TYPE numeric(16,2);
ALTER TABLE "PayrollItem"
  ALTER COLUMN "grossPay" TYPE numeric(16,2),
  ALTER COLUMN "deductions" TYPE numeric(16,2),
  ALTER COLUMN "paye" TYPE numeric(16,2),
  ALTER COLUMN "uif" TYPE numeric(16,2),
  ALTER COLUMN "netPay" TYPE numeric(16,2);
ALTER TABLE "Campaign"
  ALTER COLUMN "budget" TYPE numeric(16,2),
  ALTER COLUMN "spent" TYPE numeric(16,2);
ALTER TABLE "BomLine"
  ALTER COLUMN "quantity" TYPE numeric(18,6);
ALTER TABLE "WorkOrder"
  ALTER COLUMN "quantity" TYPE numeric(16,3);
ALTER TABLE "CostBudget"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "InternalOrder"
  ALTER COLUMN "budget" TYPE numeric(16,2);
ALTER TABLE "CoAllocationRun"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "CoPosting"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "StockLot"
  ALTER COLUMN "quantity" TYPE numeric(16,3);
ALTER TABLE "LotMovement"
  ALTER COLUMN "quantity" TYPE numeric(16,3);
ALTER TABLE "StockMovement"
  ALTER COLUMN "delta" TYPE numeric(16,3),
  ALTER COLUMN "quantityAfter" TYPE numeric(16,3),
  ALTER COLUMN "unitCost" TYPE numeric(16,4);
ALTER TABLE "InvoicePayment"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "CreditNote"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "SupplierBill"
  ALTER COLUMN "taxAmount" TYPE numeric(16,2),
  ALTER COLUMN "totalAmount" TYPE numeric(16,2),
  ALTER COLUMN "amountPaid" TYPE numeric(16,2);
ALTER TABLE "BillPayment"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "BankAccount"
  ALTER COLUMN "openingBalance" TYPE numeric(16,2);
ALTER TABLE "BankLine"
  ALTER COLUMN "amount" TYPE numeric(16,2),
  ALTER COLUMN "balance" TYPE numeric(16,2);
ALTER TABLE "BankMatch"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "StockValueChange"
  ALTER COLUMN "amount" TYPE numeric(16,2);
ALTER TABLE "RepeatInvoiceLine"
  ALTER COLUMN "quantity" TYPE numeric(16,3),
  ALTER COLUMN "unitPrice" TYPE numeric(16,4);
ALTER TABLE "DeliveryNoteItem"
  ALTER COLUMN "quantity" TYPE numeric(16,3),
  ALTER COLUMN "delivered" TYPE numeric(16,3);
ALTER TABLE "SarsPayment"
  ALTER COLUMN "amount" TYPE numeric(16,2);

CREATE TRIGGER "Product_revalue" AFTER UPDATE OF "cost" ON "Product" FOR EACH ROW WHEN (OLD."cost" IS DISTINCT FROM NEW."cost" AND OLD."stockQty" <> 0) EXECUTE FUNCTION "aibos_stock_revalue"();
