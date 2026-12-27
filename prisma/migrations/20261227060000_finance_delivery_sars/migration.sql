-- Supplier bills, bank statements, repeat invoices, barcodes, delivery notes,
-- figures for SARS and what the accountant's reports need. Only adds tables
-- and columns; nothing existing is changed or removed.

ALTER TYPE "DocumentEntityType" ADD VALUE 'SUPPLIER_BILL';
CREATE TYPE "BankLineStatus" AS ENUM ('NEW', 'MATCHED', 'IGNORED');
CREATE TYPE "RepeatEvery" AS ENUM ('WEEK', 'MONTH', 'QUARTER', 'YEAR');
CREATE TYPE "DeliveryStatus" AS ENUM ('READY', 'ON_ROAD', 'DELIVERED', 'FAILED');

ALTER TABLE "Company" ADD COLUMN "supplierBillSeq" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "deliveryNoteSeq" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Customer" ADD COLUMN "address" TEXT;
ALTER TABLE "Product" ADD COLUMN "barcode" TEXT;
ALTER TABLE "Supplier" ADD COLUMN "paymentDays" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "Invoice" ADD COLUMN "repeatInvoiceId" TEXT;
ALTER TABLE "StockMovement" ADD COLUMN "unitCost" DOUBLE PRECISION;
ALTER TABLE "PayrollItem" ADD COLUMN "paye" DOUBLE PRECISION, ADD COLUMN "uif" DOUBLE PRECISION;

CREATE TABLE "SupplierBill" (
  "id" TEXT NOT NULL,
  "billNumber" TEXT NOT NULL,
  "reference" TEXT,
  "issueDate" TIMESTAMP(3) NOT NULL,
  "dueDate" TIMESTAMP(3) NOT NULL,
  "category" TEXT NOT NULL,
  "note" TEXT,
  "taxAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "totalAmount" DOUBLE PRECISION NOT NULL,
  "amountPaid" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "supplierId" TEXT NOT NULL,
  "purchaseOrderId" TEXT,
  "transactionId" TEXT,
  "branchId" TEXT,
  "companyId" TEXT NOT NULL,
  CONSTRAINT "SupplierBill_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BillPayment" (
  "id" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL,
  "method" "PaymentMethod" NOT NULL DEFAULT 'BANK_TRANSFER',
  "reference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "billId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "userId" TEXT,
  CONSTRAINT "BillPayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BankAccount" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "openingBalance" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "companyId" TEXT NOT NULL,
  CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BankImport" (
  "id" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT,
  "accountId" TEXT NOT NULL,
  CONSTRAINT "BankImport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BankLine" (
  "id" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "description" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "balance" DOUBLE PRECISION,
  "hash" TEXT NOT NULL,
  "status" "BankLineStatus" NOT NULL DEFAULT 'NEW',
  "note" TEXT,
  "matchedAt" TIMESTAMP(3),
  "matchedBy" TEXT,
  "accountId" TEXT NOT NULL,
  "importId" TEXT,
  "companyId" TEXT NOT NULL,
  CONSTRAINT "BankLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BankMatch" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "recordId" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "created" BOOLEAN NOT NULL DEFAULT false,
  "lineId" TEXT NOT NULL,
  CONSTRAINT "BankMatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CategoryAccount" (
  "id" TEXT NOT NULL,
  "type" "TransactionType" NOT NULL,
  "category" TEXT NOT NULL,
  "account" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  CONSTRAINT "CategoryAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OpeningBalances" (
  "id" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "amounts" JSONB NOT NULL DEFAULT '{}',
  "companyId" TEXT NOT NULL,
  CONSTRAINT "OpeningBalances_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StockValueChange" (
  "id" SERIAL NOT NULL,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "amount" DOUBLE PRECISION NOT NULL,
  "productId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  CONSTRAINT "StockValueChange_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RepeatInvoice" (
  "id" TEXT NOT NULL,
  "every" "RepeatEvery" NOT NULL DEFAULT 'MONTH',
  "anchorDay" INTEGER NOT NULL,
  "nextDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3),
  "dueDays" INTEGER NOT NULL DEFAULT 30,
  "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "autoSend" BOOLEAN NOT NULL DEFAULT false,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "note" TEXT,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "customerId" TEXT NOT NULL,
  "branchId" TEXT,
  "companyId" TEXT NOT NULL,
  CONSTRAINT "RepeatInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RepeatInvoiceLine" (
  "id" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "quantity" DOUBLE PRECISION NOT NULL,
  "unitPrice" DOUBLE PRECISION NOT NULL,
  "repeatInvoiceId" TEXT NOT NULL,
  "productId" TEXT,
  CONSTRAINT "RepeatInvoiceLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DeliveryNote" (
  "id" TEXT NOT NULL,
  "noteNumber" TEXT NOT NULL,
  "status" "DeliveryStatus" NOT NULL DEFAULT 'READY',
  "address" TEXT,
  "phone" TEXT,
  "driverName" TEXT,
  "note" TEXT,
  "publicToken" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "signedBy" TEXT,
  "signature" BYTEA,
  "signedAt" TIMESTAMP(3),
  "signedIp" TEXT,
  "signedDevice" TEXT,
  "remark" TEXT,
  "orderId" TEXT NOT NULL,
  "branchId" TEXT,
  "companyId" TEXT NOT NULL,
  CONSTRAINT "DeliveryNote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DeliveryNoteItem" (
  "id" TEXT NOT NULL,
  "quantity" DOUBLE PRECISION NOT NULL,
  "delivered" DOUBLE PRECISION,
  "noteId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  CONSTRAINT "DeliveryNoteItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmployerTaxInfo" (
  "id" TEXT NOT NULL,
  "payeNumber" TEXT,
  "sdlNumber" TEXT,
  "uifNumber" TEXT,
  "paysSdl" BOOLEAN NOT NULL DEFAULT false,
  "sicCode" TEXT,
  "contactFirst" TEXT,
  "contactLast" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "street" TEXT,
  "suburb" TEXT,
  "city" TEXT,
  "postalCode" TEXT,
  "companyId" TEXT NOT NULL,
  CONSTRAINT "EmployerTaxInfo_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmployeeTaxInfo" (
  "id" TEXT NOT NULL,
  "firstNames" TEXT,
  "surname" TEXT,
  "idNumber" TEXT,
  "passportNumber" TEXT,
  "passportCountry" TEXT,
  "birthDate" TIMESTAMP(3),
  "taxNumber" TEXT,
  "phone" TEXT,
  "street" TEXT,
  "suburb" TEXT,
  "city" TEXT,
  "postalCode" TEXT,
  "bankType" INTEGER NOT NULL DEFAULT 0,
  "bankAccount" TEXT,
  "bankBranch" TEXT,
  "employeeId" TEXT NOT NULL,
  CONSTRAINT "EmployeeTaxInfo_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SarsPayment" (
  "id" TEXT NOT NULL,
  "month" TEXT NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "paidAt" TIMESTAMP(3) NOT NULL,
  "reference" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "userId" TEXT,
  "companyId" TEXT NOT NULL,
  CONSTRAINT "SarsPayment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Product_companyId_barcode_key" ON "Product"("companyId", "barcode");
CREATE UNIQUE INDEX "SupplierBill_purchaseOrderId_key" ON "SupplierBill"("purchaseOrderId");
CREATE UNIQUE INDEX "SupplierBill_transactionId_key" ON "SupplierBill"("transactionId");
CREATE UNIQUE INDEX "SupplierBill_companyId_billNumber_key" ON "SupplierBill"("companyId", "billNumber");
CREATE INDEX "SupplierBill_companyId_dueDate_idx" ON "SupplierBill"("companyId", "dueDate");
CREATE INDEX "SupplierBill_supplierId_idx" ON "SupplierBill"("supplierId");
CREATE INDEX "BillPayment_billId_idx" ON "BillPayment"("billId");
CREATE INDEX "BillPayment_companyId_idx" ON "BillPayment"("companyId");
CREATE UNIQUE INDEX "BankAccount_companyId_name_key" ON "BankAccount"("companyId", "name");
CREATE INDEX "BankImport_accountId_idx" ON "BankImport"("accountId");
CREATE UNIQUE INDEX "BankLine_accountId_hash_key" ON "BankLine"("accountId", "hash");
CREATE INDEX "BankLine_companyId_status_idx" ON "BankLine"("companyId", "status");
CREATE INDEX "BankLine_accountId_date_idx" ON "BankLine"("accountId", "date");
CREATE UNIQUE INDEX "BankMatch_kind_recordId_key" ON "BankMatch"("kind", "recordId");
CREATE INDEX "BankMatch_lineId_idx" ON "BankMatch"("lineId");
CREATE UNIQUE INDEX "CategoryAccount_companyId_type_category_key" ON "CategoryAccount"("companyId", "type", "category");
CREATE UNIQUE INDEX "OpeningBalances_companyId_key" ON "OpeningBalances"("companyId");
CREATE INDEX "StockValueChange_companyId_at_idx" ON "StockValueChange"("companyId", "at");
CREATE INDEX "RepeatInvoice_companyId_idx" ON "RepeatInvoice"("companyId");
CREATE INDEX "RepeatInvoice_active_nextDate_idx" ON "RepeatInvoice"("active", "nextDate");
CREATE INDEX "RepeatInvoiceLine_repeatInvoiceId_idx" ON "RepeatInvoiceLine"("repeatInvoiceId");
CREATE UNIQUE INDEX "DeliveryNote_publicToken_key" ON "DeliveryNote"("publicToken");
CREATE UNIQUE INDEX "DeliveryNote_companyId_noteNumber_key" ON "DeliveryNote"("companyId", "noteNumber");
CREATE INDEX "DeliveryNote_orderId_idx" ON "DeliveryNote"("orderId");
CREATE INDEX "DeliveryNote_companyId_status_idx" ON "DeliveryNote"("companyId", "status");
CREATE INDEX "DeliveryNoteItem_noteId_idx" ON "DeliveryNoteItem"("noteId");
CREATE UNIQUE INDEX "EmployerTaxInfo_companyId_key" ON "EmployerTaxInfo"("companyId");
CREATE UNIQUE INDEX "EmployeeTaxInfo_employeeId_key" ON "EmployeeTaxInfo"("employeeId");
CREATE UNIQUE INDEX "SarsPayment_companyId_month_key" ON "SarsPayment"("companyId", "month");

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_repeatInvoiceId_fkey" FOREIGN KEY ("repeatInvoiceId") REFERENCES "RepeatInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupplierBill" ADD CONSTRAINT "SupplierBill_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierBill" ADD CONSTRAINT "SupplierBill_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupplierBill" ADD CONSTRAINT "SupplierBill_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupplierBill" ADD CONSTRAINT "SupplierBill_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BillPayment" ADD CONSTRAINT "BillPayment_billId_fkey" FOREIGN KEY ("billId") REFERENCES "SupplierBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BankAccount" ADD CONSTRAINT "BankAccount_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BankImport" ADD CONSTRAINT "BankImport_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "BankAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BankLine" ADD CONSTRAINT "BankLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "BankAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BankLine" ADD CONSTRAINT "BankLine_importId_fkey" FOREIGN KEY ("importId") REFERENCES "BankImport"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BankLine" ADD CONSTRAINT "BankLine_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BankMatch" ADD CONSTRAINT "BankMatch_lineId_fkey" FOREIGN KEY ("lineId") REFERENCES "BankLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CategoryAccount" ADD CONSTRAINT "CategoryAccount_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OpeningBalances" ADD CONSTRAINT "OpeningBalances_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RepeatInvoice" ADD CONSTRAINT "RepeatInvoice_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RepeatInvoice" ADD CONSTRAINT "RepeatInvoice_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "RepeatInvoice" ADD CONSTRAINT "RepeatInvoice_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RepeatInvoiceLine" ADD CONSTRAINT "RepeatInvoiceLine_repeatInvoiceId_fkey" FOREIGN KEY ("repeatInvoiceId") REFERENCES "RepeatInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RepeatInvoiceLine" ADD CONSTRAINT "RepeatInvoiceLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DeliveryNote" ADD CONSTRAINT "DeliveryNote_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeliveryNote" ADD CONSTRAINT "DeliveryNote_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DeliveryNote" ADD CONSTRAINT "DeliveryNote_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeliveryNoteItem" ADD CONSTRAINT "DeliveryNoteItem_noteId_fkey" FOREIGN KEY ("noteId") REFERENCES "DeliveryNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeliveryNoteItem" ADD CONSTRAINT "DeliveryNoteItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmployerTaxInfo" ADD CONSTRAINT "EmployerTaxInfo_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeTaxInfo" ADD CONSTRAINT "EmployeeTaxInfo_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SarsPayment" ADD CONSTRAINT "SarsPayment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- What one unit cost when stock moved, and what a new cost does to the value
-- of the stock on hand. The reports need both; doing it here covers every way
-- stock or a cost can change.
CREATE FUNCTION "aibos_movement_cost"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."unitCost" IS NULL THEN
    SELECT "cost" INTO NEW."unitCost" FROM "Product" WHERE "id" = NEW."productId";
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "StockMovement_cost" BEFORE INSERT ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION "aibos_movement_cost"();

CREATE FUNCTION "aibos_stock_revalue"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO "StockValueChange" ("amount", "productId", "companyId") VALUES (OLD."stockQty" * (NEW."cost" - OLD."cost"), NEW."id", NEW."companyId");
  RETURN NULL;
END $$;
CREATE TRIGGER "Product_revalue" AFTER UPDATE OF "cost" ON "Product" FOR EACH ROW WHEN (OLD."cost" IS DISTINCT FROM NEW."cost" AND OLD."stockQty" <> 0) EXECUTE FUNCTION "aibos_stock_revalue"();

-- Movements from before today count at the cost of today, the only one known.
-- Filling this in is not a change anyone made, so the log leaves it out.
SELECT set_config('aibos.purge', 'on', true);
UPDATE "StockMovement" m SET "unitCost" = p."cost" FROM "Product" p WHERE p."id" = m."productId";
SELECT set_config('aibos.purge', '', true);

-- The audit log also hides id, passport and bank account numbers.
CREATE OR REPLACE FUNCTION "aibos_log_change"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  old_row jsonb;
  new_row jsonb;
  row_now jsonb;
  ignored text[] := string_to_array(coalesce(TG_ARGV[0], ''), ',');
  was jsonb;
  becomes jsonb;
  company text;
  title text;
  secret constant text := '(password|secret|token|recoverycodes|apikey|publickey|credentialid|idnumber|passportnumber|bankaccount$)';
BEGIN
  IF current_setting('aibos.purge', true) = 'on' THEN
    RETURN NULL;
  END IF;

  IF TG_OP <> 'INSERT' THEN old_row := to_jsonb(OLD) - ignored; END IF;
  IF TG_OP <> 'DELETE' THEN new_row := to_jsonb(NEW) - ignored; END IF;
  row_now := coalesce(new_row, old_row);

  IF TG_OP = 'UPDATE' THEN
    SELECT jsonb_object_agg(o.key, o.value), jsonb_object_agg(o.key, new_row -> o.key)
      INTO was, becomes
      FROM jsonb_each(old_row) o
      WHERE o.value IS DISTINCT FROM new_row -> o.key;
    IF was IS NULL THEN RETURN NULL; END IF;
  ELSE
    -- Empty fields say nothing about a new or deleted record.
    was := jsonb_strip_nulls(old_row);
    becomes := jsonb_strip_nulls(new_row);
  END IF;

  -- Secrets and pictures: that they changed is kept, what they are is not.
  SELECT jsonb_object_agg(key, CASE WHEN key ~* secret OR key = 'logoData' THEN CASE WHEN value = 'null'::jsonb THEN value ELSE '"(hidden)"'::jsonb END ELSE value END) INTO was FROM jsonb_each(was);
  SELECT jsonb_object_agg(key, CASE WHEN key ~* secret OR key = 'logoData' THEN CASE WHEN value = 'null'::jsonb THEN value ELSE '"(hidden)"'::jsonb END ELSE value END) INTO becomes FROM jsonb_each(becomes);

  IF TG_TABLE_NAME = 'Company' THEN
    company := row_now ->> 'id';
  ELSE
    company := row_now ->> 'companyId';
    IF company IS NULL AND TG_NARGS = 3 THEN
      EXECUTE format('SELECT "companyId" FROM %I WHERE "id" = $1', TG_ARGV[1]) INTO company USING row_now ->> TG_ARGV[2];
    END IF;
    company := coalesce(company, nullif(current_setting('aibos.company', true), ''));
  END IF;

  title := left(coalesce(row_now ->> 'invoiceNumber', row_now ->> 'billNumber', row_now ->> 'noteNumber', row_now ->> 'orderNumber', row_now ->> 'poNumber', row_now ->> 'quoteNumber', row_now ->> 'transferNumber',
      row_now ->> 'rmaNumber', row_now ->> 'creditNumber', row_now ->> 'woNumber', row_now ->> 'name', row_now ->> 'title', row_now ->> 'subject',
      row_now ->> 'filename', row_now ->> 'description', row_now ->> 'category', row_now ->> 'email', row_now ->> 'lotNumber'), 200);
  -- A line of an order or pay run is known by its product or person.
  IF title IS NULL AND row_now ->> 'productId' IS NOT NULL THEN
    SELECT left("name", 200) INTO title FROM "Product" WHERE "id" = row_now ->> 'productId';
  ELSIF title IS NULL AND row_now ->> 'employeeId' IS NOT NULL THEN
    SELECT left("name", 200) INTO title FROM "Employee" WHERE "id" = row_now ->> 'employeeId';
  END IF;

  INSERT INTO "ChangeLog" ("companyId", "userId", "userName", "ip", "device", "action", "entity", "entityId", "label", "before", "after")
  VALUES (
    company,
    nullif(current_setting('aibos.user', true), ''),
    nullif(current_setting('aibos.name', true), ''),
    nullif(current_setting('aibos.ip', true), ''),
    nullif(current_setting('aibos.device', true), ''),
    CASE TG_OP WHEN 'INSERT' THEN 'CREATE' ELSE TG_OP END,
    TG_TABLE_NAME,
    row_now ->> 'id',
    title,
    was,
    becomes
  );
  RETURN NULL;
END
$$;
CREATE TRIGGER "SupplierBill_log" AFTER INSERT OR UPDATE OR DELETE ON "SupplierBill" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "BillPayment_log" AFTER INSERT OR UPDATE OR DELETE ON "BillPayment" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "BankAccount_log" AFTER INSERT OR UPDATE OR DELETE ON "BankAccount" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "BankMatch_log" AFTER INSERT OR UPDATE OR DELETE ON "BankMatch" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'BankLine', 'lineId');
CREATE TRIGGER "CategoryAccount_log" AFTER INSERT OR UPDATE OR DELETE ON "CategoryAccount" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "OpeningBalances_log" AFTER INSERT OR UPDATE OR DELETE ON "OpeningBalances" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "RepeatInvoice_log" AFTER INSERT OR UPDATE OR DELETE ON "RepeatInvoice" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('nextDate,lastError');
CREATE TRIGGER "RepeatInvoiceLine_log" AFTER INSERT OR UPDATE OR DELETE ON "RepeatInvoiceLine" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'RepeatInvoice', 'repeatInvoiceId');
CREATE TRIGGER "DeliveryNote_log" AFTER INSERT OR UPDATE OR DELETE ON "DeliveryNote" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('signature,publicToken');
CREATE TRIGGER "DeliveryNoteItem_log" AFTER INSERT OR UPDATE OR DELETE ON "DeliveryNoteItem" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'DeliveryNote', 'noteId');
CREATE TRIGGER "EmployerTaxInfo_log" AFTER INSERT OR UPDATE OR DELETE ON "EmployerTaxInfo" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "EmployeeTaxInfo_log" AFTER INSERT OR UPDATE OR DELETE ON "EmployeeTaxInfo" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'Employee', 'employeeId');
CREATE TRIGGER "SarsPayment_log" AFTER INSERT OR UPDATE OR DELETE ON "SarsPayment" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
-- The bank's own lines: arriving is an import, but changing or removing one is news.
CREATE TRIGGER "BankLine_log" AFTER UPDATE OR DELETE ON "BankLine" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
