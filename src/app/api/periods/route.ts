import { NextRequest, NextResponse } from "next/server";
import { canCloseMonth, createPeriod, listPeriods } from "@/lib/period";
import { getSessionUserId } from "@/lib/auth";
import { CarryForwardError } from "@/lib/carry-forward";
import { deleteBackedUpMonth, readMonthBackup } from "@/lib/month-backup";
import { prisma } from "@/lib/prisma";
import { ensureClientReceiptStorage } from "@/lib/client-receipt-storage";

export async function GET() {
  const uid = await getSessionUserId();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const periods = await listPeriods();
  return NextResponse.json(periods);
}

export async function POST(req: NextRequest) {
  const uid = await getSessionUserId();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { year, month, carryForward } = await req.json();
    if (!Number.isInteger(year) || year < 1900 || year > 9999 ||
        !Number.isInteger(month) || month < 1 || month > 12) {
      return NextResponse.json({ error: "Choose a valid month and year." }, { status: 400 });
    }
    const { period, carried } = await createPeriod(year, month, carryForward === true);
    return NextResponse.json({ ...period, carried });
  } catch (e) {
    if (e instanceof CarryForwardError) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    if (isConcurrentChange(e)) {
      return NextResponse.json({ error: "A month changed while you were creating this one. Please retry." }, { status: 409 });
    }
    console.error(e);
    return NextResponse.json({ error: "Could not create the month." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const uid = await getSessionUserId();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await req.json();
  if (typeof id !== "string" || !id) {
    return NextResponse.json({ error: "Choose a month to close." }, { status: 400 });
  }
  const period = await prisma.period.findUnique({ where: { id } });
  if (!period) return NextResponse.json({ error: "Month not found." }, { status: 404 });
  if (!canCloseMonth(period.year, period.month)) {
    return NextResponse.json({ error: "Close this month after it ends in Pakistan time." }, { status: 409 });
  }
  const result = await prisma.period.updateMany({ where: { id, isClosed: false }, data: { isClosed: true } });
  return NextResponse.json({ ok: true, closed: result.count > 0 || period.isClosed });
}

export async function DELETE(req: NextRequest) {
  const uid = await getSessionUserId();
  if (!uid) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { id, confirm } = await req.json();
    if (typeof id !== "string" || !id) {
      return NextResponse.json({ error: "Choose a month to remove." }, { status: 400 });
    }
    await ensureClientReceiptStorage();
    const result = await prisma.$transaction(async (db) => {
      const snapshot = await readMonthBackup(db, id);
      if (!snapshot) return "missing";
      const typed = typeof confirm === "string" ? confirm.trim().toLowerCase() : "";
      if (typed !== snapshot.period.label.trim().toLowerCase()) return "unconfirmed";
      // Hotel bookings / transport jobs in other months that point at this month's payables
      // are unlinked by the database (onDelete: SetNull), so they no longer block removal.
      await deleteBackedUpMonth(db, snapshot);
      return "deleted";
    }, { isolationLevel: "Serializable", timeout: 60_000 });
    if (result === "missing") return NextResponse.json({ error: "Month not found. It may already be removed." }, { status: 404 });
    if (result === "unconfirmed") {
      return NextResponse.json({ error: "Type the month name exactly as shown to confirm removal." }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isConcurrentChange(error)) {
      return NextResponse.json({ error: "Data changed while removing the month. Please try again." }, { status: 409 });
    }
    console.error(error);
    return NextResponse.json({ error: "Could not remove the month. Its data was kept." }, { status: 500 });
  }
}

function isConcurrentChange(error: unknown) {
  return !!error && typeof error === "object" && "code" in error &&
    (error.code === "P2034" || error.code === "P2002");
}
