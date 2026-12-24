import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui-dark/card";
import { Badge, StatusBadge } from "@/components/ui-dark/badge";
import { LinkButton } from "@/components/ui-dark/button";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { deleteTransaction } from "@/lib/actions/accounting";
import { ErrorBanner } from "@/components/ui/error-banner";
import { transactionSource } from "@/lib/transaction-source";
import { Lock, Pencil } from "@/components/ui/icons";
import { BackButton } from "@/components/ui-dark/back-button";

export const metadata = { title: "Transaction" };

const typeTone = {
  INCOME: "green",
  EXPENSE: "red",
} as const;

export default async function TransactionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ warning?: string; over?: string; error?: string }>;
}) {
  const { id } = await params;
  const { warning, over, error } = await searchParams;
  const session = await requireRole(["OWNER", "ADMIN"]);

  const transaction = await db.transaction.findUnique({
    where: { id, companyId: session.companyId },
    include: {
      invoice: { select: { id: true, invoiceNumber: true } },
      costCenter: { select: { id: true, code: true, name: true } },
      internalOrder: { select: { id: true, orderNumber: true, name: true } },
      branch: { select: { name: true } },
    },
  });
  const multiBranch = (await db.branch.count({ where: { companyId: session.companyId, active: true } })) > 1;

  if (!transaction) notFound();
  const source = await transactionSource(session.companyId, transaction.id);

  const sameCategory = await db.transaction.findMany({
    where: {
      companyId: session.companyId,
      category: transaction.category,
      type: transaction.type,
      id: { not: transaction.id },
    },
    select: { amount: true },
    take: 50,
  });
  const avgAmount =
    sameCategory.length > 0 ? sameCategory.reduce((s, t) => s + t.amount, 0) / sameCategory.length : null;
  const isAnomalous = avgAmount !== null && avgAmount > 0 && transaction.amount > avgAmount * 2.5;

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <BackButton href="/dashboard/accounting" label="Back to accounting" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">{transaction.category}</h1>
              <StatusBadge status={transaction.type} tone={typeTone[transaction.type]} />
              {isAnomalous && (
                <span
                  title={`More than 2.5x the average ${transaction.category} ${transaction.type.toLowerCase()} of ${formatCurrency(avgAmount!)}`}
                >
                  <Badge tone="yellow">Unusual amount</Badge>
                </span>
              )}
            </div>
            <p className="mt-1 text-slate-400 light:text-slate-500">
              {formatDate(transaction.date)}
              {transaction.invoice && (
                <>
                  {" · "}
                  <Link
                    href={`/dashboard/invoicing/${transaction.invoice.id}`}
                    className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800 light:hover:text-cyan-900"
                  >
                    Invoice {transaction.invoice.invoiceNumber}
                  </Link>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {source?.kind !== "payroll run" && (
              <LinkButton
                href={`/dashboard/accounting/${transaction.id}/edit`}
                variant="secondary"
                size="sm"
              >
                <Pencil className="h-4 w-4" />
                Edit
              </LinkButton>
            )}
            {!source && <DeleteButton action={deleteTransaction.bind(null, transaction.id)} />}
          </div>
        </div>
        <div className="mt-4">
          <ErrorBanner code={error} />
        </div>
        {source && (
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.09] bg-white/[0.03] p-4 text-sm text-slate-300 light:border-slate-200 light:bg-slate-50 light:text-slate-600">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Booked by{" "}
              <Link href={source.href} className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
                {source.label}
              </Link>
              , so it can&apos;t be deleted here. {source.undo}
            </span>
          </p>
        )}

        {warning === "budget" && (
          <p className="mt-4 rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300 light:text-amber-800">
            Saved, but this expense puts {transaction.internalOrder ? `internal order ${transaction.internalOrder.orderNumber}` : `cost center ${transaction.costCenter?.code ?? ""}`}{" "}
            {formatCurrency(Number(over ?? 0))} over its budget.
          </p>
        )}

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-slate-500">Amount</p>
              <p
                className={`tabular-nums ${
                  transaction.type === "EXPENSE" ? "text-red-400" : "text-emerald-400"
                }`}
              >
                {transaction.type === "EXPENSE" ? "-" : ""}{formatCurrency(transaction.amount)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Category</p>
              <p className="text-slate-50 light:text-slate-900">{transaction.category}</p>
            </div>
            {(multiBranch || transaction.branch) && (
              <div>
                <p className="text-slate-500">Branch</p>
                <p className="text-slate-50 light:text-slate-900">{transaction.branch?.name ?? "Company wide"}</p>
              </div>
            )}
            {(transaction.costCenter || transaction.internalOrder) && (
              <div>
                <p className="text-slate-500">Cost object</p>
                {transaction.internalOrder ? (
                  <Link href={`/dashboard/controlling/orders/${transaction.internalOrder.id}`} className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800 light:hover:text-cyan-900">
                    {transaction.internalOrder.orderNumber} {transaction.internalOrder.name}
                  </Link>
                ) : (
                  <Link href={`/dashboard/controlling/cost-centers/${transaction.costCenter!.id}`} className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800 light:hover:text-cyan-900">
                    {transaction.costCenter!.code} {transaction.costCenter!.name}
                  </Link>
                )}
              </div>
            )}
            {transaction.description && (
              <div className="col-span-2">
                <p className="text-slate-500">Description</p>
                <p className="whitespace-pre-wrap text-slate-50 light:text-slate-900">{transaction.description}</p>
              </div>
            )}
          </CardContent>
        </Card>

      </div>
    </div>
  );
}
