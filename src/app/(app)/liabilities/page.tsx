import { NoAccountingMonth } from "@/components/NoAccountingMonth";
import { prisma } from "@/lib/prisma";
import { resolveActivePeriod } from "@/lib/period";
import { PeriodSelector } from "@/components/PeriodSelector";
import { CrudPanel, type FieldDef } from "@/components/CrudPanel";

const fields: FieldDef[] = [
  { key: "liabilityType", label: "Liability Type", required: true },
  { key: "partyName", label: "Party Name" },
  { key: "description", label: "Description" },
  { key: "originalAmount", label: "Original Amount", type: "number" as const, required: true, money: true },
  { key: "amountPaid", label: "Amount Paid / Repaid", type: "number" as const, money: true },
  { key: "outstanding", label: "Outstanding Balance", type: "number" as const, money: true, readOnly: true },
  { key: "dueDate", label: "Due Date", type: "date" as const },
  { key: "interest", label: "Interest", type: "number" as const, money: true },
  { key: "relatedRef", label: "Related Ref" },
  { key: "startDate", label: "Start Date", type: "date" as const },
  { key: "status", label: "Status", type: "select" as const, options: ["Open", "Partial", "Paid"] },
  { key: "notes", label: "Notes", type: "textarea" as const, showInTable: false },
];

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const params = await searchParams;
  const { periods, current } = await resolveActivePeriod(params.period);
  if (!current) return <NoAccountingMonth />;

  const rows = await prisma.liability.findMany({
    where: { periodId: current.id },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Liabilities & Loans</h1>
          <p className="page-subtitle">Supplier payables, loans, credit purchases, outstanding taxes</p>
        </div>
        <PeriodSelector periods={periods} currentId={current.id} />
      </div>

      <CrudPanel
        title="Liabilities & Loans"
        apiPath="/api/liabilities"
        periodId={current.id}
        fields={fields}
        rows={rows as unknown as (Record<string, unknown> & { id: string })[]}
      />
    </div>
  );
}


