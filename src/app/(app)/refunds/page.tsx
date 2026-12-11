import { NoAccountingMonth } from "@/components/NoAccountingMonth";
import { prisma } from "@/lib/prisma";
import { resolveActivePeriod } from "@/lib/period";
import { PeriodSelector } from "@/components/PeriodSelector";
import { RefundsPanel } from "./RefundsPanel";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const params = await searchParams;
  const { periods, current } = await resolveActivePeriod(params.period);
  if (!current) return <NoAccountingMonth />;

  const [rows, clients] = await Promise.all([
    prisma.refund.findMany({
      where: { periodId: current.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.client.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Refunds</h1>
          <p className="page-subtitle">
            Keep open until money actually paid to client
          </p>
        </div>
        <PeriodSelector periods={periods} currentId={current.id} />
      </div>

      <RefundsPanel
        periodId={current.id}
        clients={clients}
        rows={rows.map((r) => ({
          id: r.id,
          clientName: r.clientName,
          amount: r.amount,
          reason: r.reason,
          status: r.status,
          paidDate: r.paidDate ? r.paidDate.toISOString() : null,
          tripRef: r.tripRef,
          notes: r.notes,
        }))}
      />
    </div>
  );
}