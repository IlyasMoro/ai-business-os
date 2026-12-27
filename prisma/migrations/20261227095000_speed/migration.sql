-- Found with 50,000 invoices: the lookups lists, reports and cards do most.
CREATE INDEX "Invoice_companyId_status_dueDate_idx" ON "Invoice"("companyId", "status", "dueDate");
CREATE INDEX "Invoice_companyId_createdAt_idx" ON "Invoice"("companyId", "createdAt");
CREATE INDEX "Invoice_customerId_idx" ON "Invoice"("customerId");
CREATE INDEX "InvoiceLineItem_productId_idx" ON "InvoiceLineItem"("productId");
CREATE INDEX "Order_companyId_status_createdAt_idx" ON "Order"("companyId", "status", "createdAt");
CREATE INDEX "Order_companyId_createdAt_idx" ON "Order"("companyId", "createdAt");
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");
CREATE INDEX "Transaction_companyId_date_idx" ON "Transaction"("companyId", "date");
CREATE INDEX "Transaction_invoiceId_idx" ON "Transaction"("invoiceId");
CREATE INDEX "InvoicePayment_companyId_paidAt_idx" ON "InvoicePayment"("companyId", "paidAt");
CREATE INDEX "StockMovement_companyId_createdAt_idx" ON "StockMovement"("companyId", "createdAt");
-- Replaced by the ones above, which start with the same column.
DROP INDEX "Invoice_companyId_idx";
DROP INDEX "Order_companyId_idx";
DROP INDEX "Transaction_companyId_idx";
DROP INDEX "InvoicePayment_companyId_idx";
DROP INDEX "StockMovement_companyId_idx";
