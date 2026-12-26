-- The activity log keeps its lines when someone leaves the company.
ALTER TABLE "AuditLog" ADD COLUMN "userName" TEXT;
UPDATE "AuditLog" a SET "userName" = u."name" FROM "User" u WHERE u."id" = a."userId";
ALTER TABLE "AuditLog" DROP CONSTRAINT "AuditLog_userId_fkey";
ALTER TABLE "AuditLog" ALTER COLUMN "userId" DROP NOT NULL;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "ChangeLog" (
    "id" SERIAL NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "companyId" TEXT,
    "userId" TEXT,
    "userName" TEXT,
    "ip" TEXT,
    "device" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "label" TEXT,
    "before" JSONB,
    "after" JSONB,

    CONSTRAINT "ChangeLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditSeal" (
    "id" SERIAL NOT NULL,
    "companyId" TEXT NOT NULL,
    "fromId" INTEGER NOT NULL,
    "toId" INTEGER NOT NULL,
    "rows" INTEGER NOT NULL,
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditSeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FraudSettings" (
    "id" TEXT NOT NULL,
    "booksLockedUntil" TIMESTAMP(3),
    "twoPersonPayroll" BOOLEAN NOT NULL DEFAULT false,
    "twoPersonPurchases" DOUBLE PRECISION,
    "dayStart" INTEGER NOT NULL DEFAULT 5,
    "dayEnd" INTEGER NOT NULL DEFAULT 22,
    "companyId" TEXT NOT NULL,

    CONSTRAINT "FraudSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FraudAlert" (
    "id" TEXT NOT NULL,
    "rule" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "href" TEXT,
    "amount" DOUBLE PRECISION,
    "userId" TEXT,
    "userName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "companyId" TEXT NOT NULL,

    CONSTRAINT "FraudAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChangeLog_companyId_id_idx" ON "ChangeLog"("companyId", "id");
CREATE INDEX "ChangeLog_companyId_entity_entityId_idx" ON "ChangeLog"("companyId", "entity", "entityId");
CREATE INDEX "ChangeLog_companyId_action_at_idx" ON "ChangeLog"("companyId", "action", "at");
CREATE INDEX "AuditSeal_companyId_id_idx" ON "AuditSeal"("companyId", "id");
CREATE UNIQUE INDEX "FraudSettings_companyId_key" ON "FraudSettings"("companyId");
CREATE INDEX "FraudAlert_companyId_status_idx" ON "FraudAlert"("companyId", "status");
CREATE UNIQUE INDEX "FraudAlert_companyId_key_key" ON "FraudAlert"("companyId", "key");

-- AddForeignKey
ALTER TABLE "FraudSettings" ADD CONSTRAINT "FraudSettings_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FraudAlert" ADD CONSTRAINT "FraudAlert_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Writes one ChangeLog row for a change, in the same transaction, so a change
-- and its line are saved together or not at all. The app says who is acting
-- through the aibos.* settings (lib/db.ts); without them it was AIBOS itself.
-- Arguments: columns to ignore, then (for tables without a companyId) the
-- parent table and the column that points to it.
CREATE FUNCTION "aibos_log_change"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  old_row jsonb;
  new_row jsonb;
  row_now jsonb;
  ignored text[] := string_to_array(coalesce(TG_ARGV[0], ''), ',');
  was jsonb;
  becomes jsonb;
  company text;
  title text;
  secret constant text := '(password|secret|token|recoverycodes|apikey|publickey|credentialid)';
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

  title := left(coalesce(row_now ->> 'invoiceNumber', row_now ->> 'orderNumber', row_now ->> 'poNumber', row_now ->> 'quoteNumber', row_now ->> 'transferNumber',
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

-- Lines can be added, never changed or removed.
CREATE FUNCTION "aibos_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Removing a whole company (a customer's right) removes its history too.
  IF TG_OP = 'DELETE' AND current_setting('aibos.purge', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'The audit log can''t be changed';
END
$$;
CREATE TRIGGER "ChangeLog_append_only" BEFORE UPDATE OR DELETE ON "ChangeLog" FOR EACH ROW EXECUTE FUNCTION "aibos_append_only"();
CREATE TRIGGER "ChangeLog_no_truncate" BEFORE TRUNCATE ON "ChangeLog" FOR EACH STATEMENT EXECUTE FUNCTION "aibos_append_only"();
CREATE TRIGGER "AuditSeal_append_only" BEFORE UPDATE OR DELETE ON "AuditSeal" FOR EACH ROW EXECUTE FUNCTION "aibos_append_only"();

-- Closed books: the last line of defence behind the checks on screen.
CREATE FUNCTION "aibos_books_lock"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  locked timestamp;
BEGIN
  IF current_setting('aibos.purge', true) = 'on' THEN
    RETURN coalesce(NEW, OLD);
  END IF;
  SELECT "booksLockedUntil" INTO locked FROM "FraudSettings" WHERE "companyId" = coalesce(NEW."companyId", OLD."companyId");
  IF locked IS NOT NULL THEN
    IF TG_OP = 'UPDATE' THEN
      IF (OLD."date" < locked + interval '1 day' OR NEW."date" < locked + interval '1 day')
        AND (OLD."amount", OLD."type", OLD."date") IS DISTINCT FROM (NEW."amount", NEW."type", NEW."date") THEN
        RAISE EXCEPTION 'AIBOS_BOOKS_LOCKED';
      END IF;
    ELSIF coalesce(NEW."date", OLD."date") < locked + interval '1 day' THEN
      RAISE EXCEPTION 'AIBOS_BOOKS_LOCKED';
    END IF;
  END IF;
  RETURN coalesce(NEW, OLD);
END
$$;
CREATE TRIGGER "Transaction_books_lock" BEFORE INSERT OR UPDATE OR DELETE ON "Transaction" FOR EACH ROW EXECUTE FUNCTION "aibos_books_lock"();

-- Which tables are watched.
CREATE TRIGGER "Company_log" AFTER INSERT OR UPDATE OR DELETE ON "Company" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('orderSeq,invoiceSeq,purchaseOrderSeq,creditNoteSeq');
CREATE TRIGGER "User_log" AFTER INSERT OR UPDATE OR DELETE ON "User" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('failedLoginAttempts,lockedUntil,digestSentOn,twoFactorLastStep,twoFactorPendingSecret');
CREATE TRIGGER "TeamInvite_log" AFTER INSERT OR UPDATE OR DELETE ON "TeamInvite" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "CompanyRole_log" AFTER INSERT OR UPDATE OR DELETE ON "CompanyRole" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('updatedAt');
CREATE TRIGGER "Passkey_log" AFTER INSERT OR UPDATE OR DELETE ON "Passkey" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('counter,lastUsedAt,backedUp', 'User', 'userId');
CREATE TRIGGER "ExternalLogin_log" AFTER INSERT OR UPDATE OR DELETE ON "ExternalLogin" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'User', 'userId');
CREATE TRIGGER "Branch_log" AFTER INSERT OR UPDATE OR DELETE ON "Branch" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "BranchStock_log" AFTER INSERT OR UPDATE OR DELETE ON "BranchStock" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('quantity');
CREATE TRIGGER "StockTransfer_log" AFTER INSERT OR UPDATE OR DELETE ON "StockTransfer" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "StockTransferItem_log" AFTER INSERT OR UPDATE OR DELETE ON "StockTransferItem" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'StockTransfer', 'transferId');
CREATE TRIGGER "Customer_log" AFTER INSERT OR UPDATE OR DELETE ON "Customer" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('leadScore,creditWarningSentAt');
CREATE TRIGGER "Contact_log" AFTER INSERT OR UPDATE OR DELETE ON "Contact" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'Customer', 'customerId');
CREATE TRIGGER "Deal_log" AFTER INSERT OR UPDATE OR DELETE ON "Deal" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('updatedAt,position,closeNudgedFor');
CREATE TRIGGER "DealItem_log" AFTER INSERT OR UPDATE OR DELETE ON "DealItem" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'Deal', 'dealId');
CREATE TRIGGER "Product_log" AFTER INSERT OR UPDATE OR DELETE ON "Product" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('stockQty');
CREATE TRIGGER "BomLine_log" AFTER INSERT OR UPDATE OR DELETE ON "BomLine" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "WorkOrder_log" AFTER INSERT OR UPDATE OR DELETE ON "WorkOrder" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "StockLot_log" AFTER INSERT OR UPDATE OR DELETE ON "StockLot" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('quantity');
CREATE TRIGGER "Supplier_log" AFTER INSERT OR UPDATE OR DELETE ON "Supplier" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "PurchaseOrder_log" AFTER INSERT OR UPDATE OR DELETE ON "PurchaseOrder" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "PurchaseOrderItem_log" AFTER INSERT OR UPDATE OR DELETE ON "PurchaseOrderItem" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'PurchaseOrder', 'purchaseOrderId');
CREATE TRIGGER "Order_log" AFTER INSERT OR UPDATE OR DELETE ON "Order" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('confirmationSentAt');
CREATE TRIGGER "OrderItem_log" AFTER INSERT OR UPDATE OR DELETE ON "OrderItem" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'Order', 'orderId');
CREATE TRIGGER "Quote_log" AFTER INSERT OR UPDATE OR DELETE ON "Quote" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('updatedAt,expiryNudgedAt,viewedAt');
CREATE TRIGGER "QuoteItem_log" AFTER INSERT OR UPDATE OR DELETE ON "QuoteItem" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'Quote', 'quoteId');
CREATE TRIGGER "ReturnAuthorization_log" AFTER INSERT OR UPDATE OR DELETE ON "ReturnAuthorization" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "ReturnItem_log" AFTER INSERT OR UPDATE OR DELETE ON "ReturnItem" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'ReturnAuthorization', 'returnId');
CREATE TRIGGER "ReturnPolicy_log" AFTER INSERT OR UPDATE OR DELETE ON "ReturnPolicy" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "Invoice_log" AFTER INSERT OR UPDATE OR DELETE ON "Invoice" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('lastReminderSentAt');
CREATE TRIGGER "InvoiceLineItem_log" AFTER INSERT OR UPDATE OR DELETE ON "InvoiceLineItem" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'Invoice', 'invoiceId');
CREATE TRIGGER "InvoicePayment_log" AFTER INSERT OR UPDATE OR DELETE ON "InvoicePayment" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "CreditNote_log" AFTER INSERT OR UPDATE OR DELETE ON "CreditNote" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "Transaction_log" AFTER INSERT OR UPDATE OR DELETE ON "Transaction" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "Employee_log" AFTER INSERT OR UPDATE OR DELETE ON "Employee" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "LeaveRequest_log" AFTER INSERT OR UPDATE OR DELETE ON "LeaveRequest" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "LeaveSettings_log" AFTER INSERT OR UPDATE OR DELETE ON "LeaveSettings" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "PayrollRun_log" AFTER INSERT OR UPDATE OR DELETE ON "PayrollRun" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "PayrollItem_log" AFTER INSERT OR UPDATE OR DELETE ON "PayrollItem" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'PayrollRun', 'payrollRunId');
CREATE TRIGGER "Project_log" AFTER INSERT OR UPDATE OR DELETE ON "Project" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "Task_log" AFTER INSERT OR UPDATE OR DELETE ON "Task" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'Project', 'projectId');
CREATE TRIGGER "Ticket_log" AFTER INSERT OR UPDATE OR DELETE ON "Ticket" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "Campaign_log" AFTER INSERT OR UPDATE OR DELETE ON "Campaign" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "CalendarEvent_log" AFTER INSERT OR UPDATE OR DELETE ON "CalendarEvent" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "Document_log" AFTER INSERT OR UPDATE OR DELETE ON "Document" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('data');
CREATE TRIGGER "CostCenter_log" AFTER INSERT OR UPDATE OR DELETE ON "CostCenter" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "CostBudget_log" AFTER INSERT OR UPDATE OR DELETE ON "CostBudget" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'CostCenter', 'costCenterId');
CREATE TRIGGER "InternalOrder_log" AFTER INSERT OR UPDATE OR DELETE ON "InternalOrder" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "CoAllocation_log" AFTER INSERT OR UPDATE OR DELETE ON "CoAllocation" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "CoAllocationReceiver_log" AFTER INSERT OR UPDATE OR DELETE ON "CoAllocationReceiver" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('', 'CoAllocation', 'allocationId');
CREATE TRIGGER "CoPosting_log" AFTER INSERT OR UPDATE OR DELETE ON "CoPosting" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "ControllingSettings_log" AFTER INSERT OR UPDATE OR DELETE ON "ControllingSettings" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "AutomationSettings_log" AFTER INSERT OR UPDATE OR DELETE ON "AutomationSettings" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('updatedAt,lateOrderAlertSentAt,lotExpiryAlertSentAt,lastReportSentAt');
CREATE TRIGGER "GoogleIntegration_log" AFTER INSERT OR UPDATE OR DELETE ON "GoogleIntegration" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('expiresAt,updatedAt,mailSyncedAt,accessToken');
CREATE TRIGGER "CrmSettings_log" AFTER INSERT OR UPDATE OR DELETE ON "CrmSettings" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('updatedAt');
CREATE TRIGGER "CrmRule_log" AFTER INSERT OR UPDATE OR DELETE ON "CrmRule" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('updatedAt');
CREATE TRIGGER "CustomField_log" AFTER INSERT OR UPDATE OR DELETE ON "CustomField" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "EmailSequence_log" AFTER INSERT OR UPDATE OR DELETE ON "EmailSequence" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('updatedAt');
CREATE TRIGGER "InventorySettings_log" AFTER INSERT OR UPDATE OR DELETE ON "InventorySettings" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "MrpSettings_log" AFTER INSERT OR UPDATE OR DELETE ON "MrpSettings" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "EdiSettings_log" AFTER INSERT OR UPDATE OR DELETE ON "EdiSettings" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('nextControlNumber');
CREATE TRIGGER "EdiPartner_log" AFTER INSERT OR UPDATE OR DELETE ON "EdiPartner" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
CREATE TRIGGER "Subscription_log" AFTER INSERT OR UPDATE OR DELETE ON "Subscription" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('updatedAt');
CREATE TRIGGER "PlatformSettings_log" AFTER INSERT OR UPDATE OR DELETE ON "PlatformSettings" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('updatedAt');
CREATE TRIGGER "FraudSettings_log" AFTER INSERT OR UPDATE OR DELETE ON "FraudSettings" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
-- These two are ledgers themselves: only tampering with old lines is news.
CREATE TRIGGER "StockMovement_log" AFTER UPDATE OR DELETE ON "StockMovement" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('userId');
CREATE TRIGGER "LotMovement_log" AFTER UPDATE OR DELETE ON "LotMovement" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
-- Who cleared or confirmed a warning is part of the history too.
CREATE TRIGGER "FraudAlert_log" AFTER UPDATE OR DELETE ON "FraudAlert" FOR EACH ROW EXECUTE FUNCTION "aibos_log_change"('');
