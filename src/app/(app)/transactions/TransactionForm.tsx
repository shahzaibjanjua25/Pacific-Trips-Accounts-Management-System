"use client";

import { TRANSACTION_CATEGORIES, isStandalonePaymentCategory } from "@/lib/transaction-categories";
import { WorkspaceTable } from "@/components/WorkspaceTable";

import { useState, useEffect, useRef } from "react";
import { Pencil, Trash2, Plus, X, Loader2, ArrowDownLeft, ArrowUpRight, Scale } from "lucide-react";
import { StatCard } from "@/components/ui/StatCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatPKR, todayISO } from "@/lib/utils";
import { LookupSelect } from "@/components/LookupSelect";
import { useMutate } from "@/components/useMutate";

type Txn = {
  id: string;
  updatedAt: Date | string;
  date: string;
  description: string;
  category: string;
  subCategory?: string | null;
  party?: string | null;
  tripRef?: string | null;
  debit: number;
  credit: number;
  paymentMethod?: string | null;
  bankAccount?: string | null;
  status: string;
  receiptPaymentStatus?: string;
  enteredBy?: string | null;
  notes?: string | null;
  salesperson?: string | null;
};

type Option = { label: string; value: string; remaining: number; id?: string };
type Account = { id: string; name: string; balance: number };
type Outstanding = {
  value: number | null;
  exists: boolean;
  reason?: string;
  totalPackage?: number;
  amountReceived?: number;
  totalAmount?: number;
  amountPaid?: number;
} | null;

type ClientPaidMap = Record<
  string,
  { paid: number; refunded: number; refundable: number }
>;

const CATEGORIES = TRANSACTION_CATEGORIES;

const OUTBOUND_CHECK_CATEGORIES = [
  "Salary Payment",
  "Hotel Payment",
  "Supplier Payment",
  "Transport Payment",
  "Ticketing Payment",
  "Commission Payment",
  "Refund to Client",
  "Supplier Advance",
  "Employee Loan",
  "Asset Purchase",
  "Owner Drawing",
  "Personal Expense",
];

const INBOUND_CATEGORIES = ["Client Receipt", "Revenue"];

const FALLBACK_ACCOUNTS: Account[] = [
  { id: "fallback-ubl", name: "UBL", balance: 0 },
  { id: "fallback-faysal", name: "Faysal Bank", balance: 0 },
  { id: "fallback-meezan", name: "Meezan Bank", balance: 0 },
  { id: "fallback-easypaisa", name: "Easypaisa", balance: 0 },
  { id: "fallback-jazzcash", name: "Jazzcash", balance: 0 },
];

const ASSET_CATEGORY_OPTIONS = [
  "Camera",
  "Laptop",
  "Phone",
  "Furniture",
  "Vehicle",
  "Other",
];

const empty = {
  date: todayISO(),
  description: "",
  category: "Client Receipt",
  subCategory: "",
  party: "",
  tripRef: "",
  debit: "",
  credit: "",
  paymentMethod: "Faysal Bank",
  bankAccount: "Faysal Bank",
  accountMode: "Faysal Bank",
  otherAccount: "",
  status: "Completed",
  enteredBy: "",
  notes: "",
  otherName: "",
  clientTotalPackage: "",
  clientAmountPaid: "",
  hotelAgreedCost: "",
  transportAgreedCost: "",
  clientPhone: "",
  clientContact: "",
  clientEmail: "",
  clientNotes: "",
  salesperson: "",
  assetCategory: "Other",
};

export function TransactionManager({
  periodId,
  txns,
  initialCategory = "Client Receipt",
}: {
  periodId: string;
  txns: Txn[];
  initialCategory?: string;
}) {
  const mutate = useMutate();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Txn | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const submitting = useRef(false);
  const [form, setForm] = useState(empty);
  const [categories, setCategories] = useState(CATEGORIES);
  const [categoryName, setCategoryName] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const [showOther, setShowOther] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [outstanding, setOutstanding] = useState<Outstanding>(null);
  const [clientPaid, setClientPaid] = useState<ClientPaidMap>({});

  const isClientCategory = INBOUND_CATEGORIES.includes(form.category);
  const isHotelCategory = form.category === "Hotel Payment";
  const isTransportCategory = form.category === "Transport Payment";
  const isRefundCategory = form.category === "Refund to Client";
  const isAssetCategory = form.category === "Asset Purchase";
  const isDrawingCategory =
    form.category === "Owner Drawing" || form.category === "Personal Expense" ||
    isStandalonePaymentCategory(form.category);
  const isEmployeeLoan =
    ["Employee Loan", "Staff Advance"].includes(form.category);
  const isOutboundCategory = OUTBOUND_CHECK_CATEGORIES.includes(form.category);
  const isBankTransfer = form.category === "Bank Transfer";
  const shouldCheckOutstanding =
    !isBankTransfer &&
    !isAssetCategory &&
    !isDrawingCategory &&
    (isClientCategory ||
      (isOutboundCategory && !isEmployeeLoan) ||
      (isEmployeeLoan && (parseFloat(form.debit) || 0) > 0));

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/transaction-categories", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load saved categories. Reload to retry.");
        setCategories(await response.json());
      })
      .catch((error) => { if (!controller.signal.aborted) setCategoryError(error.message); });
    return () => controller.abort();
  }, []);

  async function addCategory() {
    if (savingCategory) return;
    setSavingCategory(true);
    setCategoryError("");
    try {
      const response = await fetch("/api/transaction-categories", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: categoryName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not create category.");
      setCategories((current) => [...new Set([...current, result.name])]);
      setForm((current) => ({ ...current, category: result.name, party: "", subCategory: "", otherName: "" }));
      setShowOther(false);
      setAddingCategory(false);
      setCategoryName("");
    } catch (error) {
      setCategoryError(error instanceof Error ? error.message : "Could not create category.");
    } finally { setSavingCategory(false); }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/accounts");
        if (!res.ok) throw new Error("failed");
        const data = await res.json();
        if (cancelled) return;
        const list: Account[] =
          Array.isArray(data) && data.length > 0 ? data : FALLBACK_ACCOUNTS;
        setAccounts(list);
      } catch {
        if (!cancelled) setAccounts(FALLBACK_ACCOUNTS);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/client-paid?periodId=${periodId}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data && typeof data === "object") {
          setClientPaid(data as ClientPaidMap);
        }
      } catch {
        /* ignore */
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [periodId]);

  useEffect(() => {
    if (!open) return;
    // Asset Purchase, Owner Drawing, Personal Expense, Bank Transfer: no party lookup
    if (isAssetCategory || isDrawingCategory || isBankTransfer) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Clear the previous lookup when this category has no party.
      setOptions([]);
      return;
    }
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(
          `/api/txn-options?category=${encodeURIComponent(form.category)}&periodId=${periodId}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setOptions(Array.isArray(data) ? data : []);
      } catch {
        /* ignore */
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [form.category, periodId, open, isAssetCategory, isDrawingCategory, isBankTransfer]);

  useEffect(() => {
    if (!open || !shouldCheckOutstanding) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Discard the previous lookup when the current selection is ineligible.
      setOutstanding(null);
      return;
    }
    const partyName = showOther
      ? form.otherName
      : form.party || form.subCategory;
    if (!partyName) {
      setOutstanding(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/outstanding?periodId=${periodId}&category=${encodeURIComponent(
            form.category
          )}&party=${encodeURIComponent(partyName)}`
        );
        if (!res.ok) {
          if (!cancelled) setOutstanding(null);
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          setOutstanding({
            value:
              typeof data.outstanding === "number" ? data.outstanding : null,
            exists: data.exists !== false,
            reason: typeof data.reason === "string" ? data.reason : undefined,
            totalPackage:
              typeof data.totalPackage === "number" ? data.totalPackage : undefined,
            amountReceived:
              typeof data.amountReceived === "number"
                ? data.amountReceived
                : undefined,
            totalAmount:
              typeof data.totalAmount === "number" ? data.totalAmount : undefined,
            amountPaid:
              typeof data.amountPaid === "number" ? data.amountPaid : undefined,
          });
        }
      } catch {
        if (!cancelled) setOutstanding(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    open,
    shouldCheckOutstanding,
    form.category,
    form.party,
    form.subCategory,
    form.otherName,
    showOther,
    periodId,
  ]);

  function openAdd() {
    setError("");
    setNotice("");
    setEditing(null);
    setForm({ ...empty, category: initialCategory, date: todayISO() });
    setShowOther(false);
    setOpen(true);
  }

  function openEdit(t: Txn) {
    setError("");
    setNotice("");
    setEditing(t);
    const acc = t.bankAccount || t.paymentMethod || "";
    setForm({
      ...empty,
      date: new Date(t.date).toISOString().slice(0, 10),
      description: t.description || "",
      category: t.category || "Other",
      subCategory: t.subCategory || "",
      party: t.party || t.subCategory || "",
      tripRef: t.tripRef || "",
      debit: String(t.debit || 0),
      credit: String(t.credit || 0),
      paymentMethod: t.paymentMethod || "Faysal Bank",
      bankAccount: t.bankAccount || "Faysal Bank",
      accountMode: acc,
      otherAccount: "",
      status: t.status || "Completed",
      enteredBy: t.enteredBy || "",
      notes: t.notes || "",
      salesperson: t.salesperson || "",
      assetCategory: t.subCategory || empty.assetCategory,
    });
    setShowOther(false);
    setOpen(true);
  }

  function onPartySelect(value: string) {
    if (value === "__other__") {
      setShowOther(true);
      setForm((f) => ({ ...f, party: "", subCategory: "" }));
    } else {
      setShowOther(false);
      setForm((f) => ({
        ...f,
        party: value,
        subCategory: value,
        otherName: "",
      }));
    }
  }

  const clientRefundable = (() => {
    if (!isRefundCategory) return null;
    const name = showOther ? form.otherName.trim() : form.party || form.subCategory;
    if (!name) return null;
    if (clientPaid[name]) return clientPaid[name].refundable;
    const key = Object.keys(clientPaid).find((k) => {
      const a = k.toLowerCase().trim();
      const b = name.toLowerCase().trim();
      return a === b || a.includes(b) || b.includes(a);
    });
    if (key) return clientPaid[key].refundable;
    return 0;
  })();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setError("");

    try {
      let debitAmount = Number(form.debit);
      let creditAmount = Number(form.credit);
      if (!Number.isFinite(debitAmount) || !Number.isFinite(creditAmount) ||
          debitAmount < 0 || creditAmount < 0 || (debitAmount > 0) === (creditAmount > 0)) {
        setError("Enter a positive amount in either Debit or Credit.");
        return;
      }

      // For Owner Drawing / Personal Expense / Asset Purchase, there is no
      // party concept — the description itself is the "party" for display.
      const party = isDrawingCategory || isAssetCategory
        ? (form.description || form.category)
        : showOther && form.otherName
          ? form.otherName
          : form.party;
      const subCategory = isDrawingCategory || isAssetCategory
        ? (isAssetCategory ? form.assetCategory : form.category)
        : showOther && form.otherName
          ? form.otherName
          : form.subCategory || party;

      const resolvedAccount =
        form.accountMode === "__other__"
          ? form.otherAccount.trim()
          : form.accountMode;

      if (isBankTransfer) {
        if (!resolvedAccount) {
          setError("Bank Transfer: choose the From account (Account field).");
          return;
        }
        if (!party) {
          setError("Bank Transfer: choose or type the To account in the Party field.");
          return;
        }
        if (debitAmount === 0 && creditAmount === 0) {
          setError("Bank Transfer: enter the amount in Credit (or Debit).");
          return;
        }
      } else {
        if (!isDrawingCategory && !isAssetCategory && !party) {
          setError("Please choose or type a party.");
          return;
        }
        if (!resolvedAccount) {
          setError("Please choose or type an account.");
          return;
        }
        if (isDrawingCategory || isAssetCategory) {
          if (creditAmount === 0 && debitAmount === 0) {
            setError(`${form.category}: enter the amount in Credit.`);
            return;
          }
          if (debitAmount > 0 && creditAmount === 0) {
            const ok = confirm(
              `Wrong direction\n\n` +
                `"${form.category}" is money OUT, so the amount belongs in Credit, not Debit.\n\n` +
                `Move ${formatPKR(debitAmount)} to Credit automatically?`
            );
            if (!ok) return;
            setForm((f) => ({ ...f, credit: String(debitAmount), debit: "" }));
            creditAmount = debitAmount;
            debitAmount = 0;
          }
        }
      }

      if (!isBankTransfer && !isDrawingCategory && !isAssetCategory && isOutboundCategory && debitAmount > 0 && creditAmount === 0) {
        const ok = confirm(
          `Wrong direction\n\n` +
            `"${form.category}" is a payment OUT of the company, so the amount ` +
            `belongs in the Credit column, not Debit.\n\n` +
            `You entered ${formatPKR(debitAmount)} in Debit.\n\n` +
            `Click OK to move it to Credit automatically, or Cancel to fix it yourself.`
        );
        if (!ok) return;
        setForm((f) => ({ ...f, credit: String(debitAmount), debit: "" }));
        creditAmount = debitAmount;
        debitAmount = 0;
      }

      if (isClientCategory && creditAmount > 0 && debitAmount === 0) {
        const ok = confirm(
          `Wrong direction\n\n` +
            `"${form.category}" is money IN from a client, so the amount ` +
            `belongs in the Debit column, not Credit.\n\n` +
            `You entered ${formatPKR(creditAmount)} in Credit.\n\n` +
            `Click OK to move it to Debit automatically, or Cancel to fix it yourself.`
        );
        if (!ok) return;
        setForm((f) => ({ ...f, debit: String(creditAmount), credit: "" }));
        debitAmount = creditAmount;
        creditAmount = 0;
      }

      const isClientReceipt = isClientCategory;
      const paidOut = creditAmount;
      const receivedIn = debitAmount;
      const isEmployeeLoanTxn =
        form.category === "Employee Loan" ||
        form.category.toLowerCase().includes("employee loan") ||
        form.category.toLowerCase().includes("staff advance");
      const movingAmount = isClientReceipt
        ? receivedIn
        : isEmployeeLoanTxn
          ? receivedIn
          : paidOut;

      const isTypedNew = showOther && form.otherName.trim().length > 0;

      if (!editing && movingAmount > 0 && shouldCheckOutstanding) {
        let liveOutstanding: number | null = null;
        let liveExists = true;
        let liveReason: string | undefined;

        try {
          const res = await fetch(
            `/api/outstanding?periodId=${periodId}&category=${encodeURIComponent(
              form.category
            )}&party=${encodeURIComponent(party)}`
          );
          if (res.ok) {
            const data = await res.json();
            liveOutstanding =
              typeof data.outstanding === "number" ? data.outstanding : null;
            liveExists = data.exists !== false;
            liveReason = typeof data.reason === "string" ? data.reason : undefined;

            if (isClientReceipt) {
              const formPkg = parseFloat(form.clientTotalPackage) || 0;
              const paid =
                typeof data.amountReceived === "number" ? data.amountReceived : 0;
              const serverTotal =
                typeof data.totalPackage === "number" ? data.totalPackage : 0;
              const total = formPkg > 0 ? formPkg : serverTotal;
              if (total > 0) {
                liveOutstanding = Math.max(0, total - paid);
              }
            } else if (isHotelCategory) {
              const formCost = parseFloat(form.hotelAgreedCost) || 0;
              const paid =
                typeof data.amountPaid === "number" ? data.amountPaid : 0;
              const serverTotal =
                typeof data.totalAmount === "number" ? data.totalAmount : 0;
              const serverRemaining = Math.max(0, serverTotal - paid);
              liveOutstanding = serverRemaining + (formCost > 0 ? formCost : 0);
            } else if (isTransportCategory) {
              const formCost = parseFloat(form.transportAgreedCost) || 0;
              const paid =
                typeof data.amountPaid === "number" ? data.amountPaid : 0;
              const serverTotal =
                typeof data.totalAmount === "number" ? data.totalAmount : 0;
              const serverRemaining = Math.max(0, serverTotal - paid);
              liveOutstanding = serverRemaining + (formCost > 0 ? formCost : 0);
            }
          }
        } catch {
          liveOutstanding = outstanding?.value ?? null;
          liveExists = outstanding?.exists ?? true;
          liveReason = outstanding?.reason;
        }

        if (isRefundCategory && clientRefundable != null) {
          if (movingAmount > clientRefundable) {
            setError(
              `Cannot refund more than the client paid us\n\n` +
                `Client: ${party}\n` +
                `Refundable: ${formatPKR(clientRefundable)}\n` +
                `You entered: ${formatPKR(movingAmount)}\n` +
                `Excess: ${formatPKR(movingAmount - clientRefundable)}`
            );
            return;
          }
        }

        const treatAsNew = isTypedNew && !liveExists;

        if (!treatAsNew && liveOutstanding != null && movingAmount > liveOutstanding) {
          const over = movingAmount - liveOutstanding;
          if (isClientReceipt) {
            setError(
              `Cannot add transaction - amount exceeds what the client owes\n\n` +
                `Client: ${party}\n` +
                `Client owes (remaining): ${formatPKR(liveOutstanding)}\n` +
                `You entered: ${formatPKR(movingAmount)}\n` +
                `Excess: ${formatPKR(over)}\n\n` +
                `Reduce the amount to ${formatPKR(liveOutstanding)} or less, ` +
                `or increase the client's Total Package on the Receivables page first.`
            );
          } else if (isRefundCategory) {
            setError(
              `Cannot refund more than the client paid us\n\n` +
                `Client: ${party}\n` +
                `Refundable: ${formatPKR(liveOutstanding)}\n` +
                `You entered: ${formatPKR(movingAmount)}\n` +
                `Excess: ${formatPKR(over)}`
            );
          } else {
            setError(
              `Cannot add transaction - amount exceeds what we owe\n\n` +
                `Party: ${party} (${form.category})\n` +
                `Net payable (remaining): ${formatPKR(liveOutstanding)}\n` +
                `You entered: ${formatPKR(movingAmount)}\n` +
                `Excess: ${formatPKR(over)}\n\n` +
                `Reduce the amount to ${formatPKR(liveOutstanding)} or less.`
            );
          }
          return;
        }

        if (!treatAsNew && liveExists && liveReason === "no-name-match") {
          const ok = confirm(
            `Warning\n\n` +
              `No exact match found for "${party}" in ${form.category} for this month, ` +
              `but similar records exist.\n\n` +
              `You are about to save ${formatPKR(movingAmount)}.\n\n` +
              `Click OK to proceed anyway, or Cancel to go back and pick the ` +
              `party from the dropdown.`
          );
          if (!ok) return;
        }
      }

      if (isClientReceipt) {
        const pkg = parseFloat(form.clientTotalPackage) || 0;
        if (pkg > 0 && receivedIn > pkg) {
          setError(
            `Client package is ${formatPKR(pkg)}, but receipt is ${formatPKR(
              receivedIn
            )}.\n\nEither lower the receipt or raise the Total Package.`
          );
          return;
        }
      }

      const payload = {
        ...form,
        status: isClientCategory ? "Completed" : form.status,
        periodId,
        party,
        subCategory,
        paymentMethod: resolvedAccount,
        bankAccount: resolvedAccount,
        debit: debitAmount,
        credit: creditAmount,
        clientTotalPackage: parseFloat(form.clientTotalPackage) || 0,
        clientAmountPaid: parseFloat(form.clientAmountPaid) || 0,
        hotelAgreedCost: parseFloat(form.hotelAgreedCost) || 0,
        transportAgreedCost: parseFloat(form.transportAgreedCost) || 0,
        clientPhone: form.clientPhone || null,
        clientContact: form.clientContact || null,
        clientEmail: form.clientEmail || null,
        clientNotes: form.clientNotes || null,
        salesperson: form.salesperson || null,
        isNewClient: isTypedNew,
        assetCategory: form.assetCategory,
      };

      await mutate(
        editing ? "Updating transaction…" : "Saving transaction…",
        async () => {
          const res = await fetch("/api/transactions", {
            method: editing ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(editing ? {
              ...payload, id: editing.id,
              expectedUpdatedAt: new Date(editing.updatedAt).toISOString(),
            } : payload),
          });
          if (!res.ok) {
            const text = await res.text();
            let msg = text;
            try {
              const parsed = JSON.parse(text);
              if (parsed?.error) msg = parsed.error;
            } catch {
              /* keep raw text */
            }
            throw new Error(msg);
          }
        }
      );
      setOpen(false);
      setNotice(editing ? "Transaction updated." : "Transaction saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save transaction.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  async function remove(id: string) {
    if (submitting.current || !confirm("Delete this transaction and reverse its linked balances?")) return;
    submitting.current = true;
    setError("");
    setNotice("");
    setLoading(true);
    try {
      await mutate("Deleting transaction…", async () => {
        const res = await fetch(`/api/transactions?id=${id}`, { method: "DELETE" });
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || "Could not delete transaction.");
      });
      setNotice("Transaction deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete transaction.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  }

  const totalDebit = txns.reduce((s, t) => s + t.debit, 0);
  const totalCredit = txns.reduce((s, t) => s + t.credit, 0);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Money in (Debits)" value={formatPKR(totalDebit)} accent="emerald"
          icon={<ArrowDownLeft size={18} aria-hidden />} hint={`${txns.filter((t) => t.debit > 0).length} entries`} />
        <StatCard label="Money out (Credits)" value={formatPKR(totalCredit)} accent="red"
          icon={<ArrowUpRight size={18} aria-hidden />} hint={`${txns.filter((t) => t.credit > 0).length} entries`} />
        <StatCard label="Net movement (D − C)" value={formatPKR(totalDebit - totalCredit)}
          accent={totalDebit - totalCredit >= 0 ? "sky" : "amber"} icon={<Scale size={18} aria-hidden />}
          hint={txns.length === 0 ? "No movement yet" : totalDebit - totalCredit >= 0 ? "More came in than went out" : "More went out than came in"} />
        <div className="finance-surface flex flex-col justify-center gap-2 px-4 py-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{txns.length} transactions this month</p>
          <button
            onClick={openAdd}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-900/10 transition hover:bg-emerald-700 disabled:opacity-50"
          >
            <Plus size={16} /> Add Transaction
          </button>
        </div>
      </div>

      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="whitespace-pre-line rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {open && (
        <form
          aria-busy={loading}
          onSubmit={save}
          className="finance-surface space-y-4 p-4 sm:p-6"
        >
          <div className="flex justify-between items-center">
            <h3 className="font-semibold text-slate-800">
              {editing ? "Edit Transaction" : "New Transaction"}
            </h3>
            <button type="button" aria-label="Close transaction form" disabled={loading} onClick={() => setOpen(false)}>
              <X size={18} />
            </button>
          </div>
          <p className="text-xs text-slate-600">
            Choose <strong>Category</strong> first — Sub-Category / Party lists hotels, suppliers,
            clients or staff you owe / who owe you. Pick <strong>Other...</strong> to type a new name.
            {" "}<strong>Debit = money IN  ·  Credit = money OUT.</strong>
            {" "}<strong>Asset Purchase</strong> adds to Company Assets;{" "}
            <strong>Owner Drawing</strong> and <strong>Personal Expense</strong> only move cash —
            they do not appear in any other ledger.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <Field
              label="Date"
              type="date"
              value={form.date}
              onChange={(v) => setForm({ ...form, date: v })}
              required
            />
            <Field
              label={isDrawingCategory ? "Description (what was it for)" : "Description"}
              value={form.description}
              onChange={(v) => setForm({ ...form, description: v })}
              required
            />
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Category</span>
              <select
                value={form.category}
                onChange={(e) => {
                  setForm({
                    ...form,
                    category: e.target.value,
                    party: "",
                    subCategory: "",
                  });
                  setShowOther(false);
                }}
                className="mt-1 w-full border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {!categories.some((category) => category === form.category) && (
                  <option value={form.category}>{form.category}</option>
                )}
                {categories.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-end pb-1">
              <button type="button" onClick={() => setAddingCategory((value) => !value)}
                className="rounded-lg border border-emerald-200 px-3 py-2 text-sm font-medium text-emerald-800">
                {addingCategory ? "Cancel category" : "+ Create category"}
              </button>
            </div>
            {addingCategory && <div className="col-span-full rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <label className="block text-sm font-medium">New category name
                <input value={categoryName} maxLength={80} onChange={(event) => setCategoryName(event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" />
              </label>
              <p className="my-2 text-xs text-slate-600">Custom categories record account movements. Use the existing payment categories to settle clients, suppliers or staff.</p>
              <button type="button" disabled={savingCategory || !categoryName.trim()} onClick={addCategory}
                className="rounded-lg bg-emerald-700 px-3 py-2 text-sm text-white disabled:opacity-50">
                {savingCategory ? "Saving category…" : "Save category"}
              </button>
            </div>}
            {categoryError && <p role="alert" className="col-span-full text-sm text-red-700">{categoryError}</p>}
            {form.category === "Loan" && (
              <p className="col-span-full rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-900">
                <strong>Loan:</strong> put the lender (bank or person) in Party. Enter money you <strong>borrow</strong> in
                Debit (money IN), and <strong>repayments</strong> in Credit (money OUT). The balance is tracked on the
                Liabilities &amp; Loans page.
              </p>
            )}

            {isBankTransfer ? (
              <label className="block text-xs">
                <span className="font-medium text-slate-700">
                  To Account (transfer into)
                </span>
                <select
                  value={showOther ? "__other__" : form.party || ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "__other__") {
                      setShowOther(true);
                      setForm((f) => ({ ...f, party: "", subCategory: "" }));
                    } else {
                      setShowOther(false);
                      setForm((f) => ({
                        ...f,
                        party: v,
                        subCategory: v,
                        otherName: "",
                      }));
                    }
                  }}
                  className="mt-1 w-full border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                >
                  <option value="">Select destination account…</option>
                  {form.party && !["Cash", "Petty Cash"].includes(form.party) &&
                    !accounts.some((account) => account.name === form.party) && (
                    <option value={form.party}>{form.party}</option>
                  )}
                  {accounts.map((a) => (
                    <option key={a.id} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                  <option value="Cash">Cash</option>
                  <option value="Petty Cash">Petty Cash</option>
                  <option value="__other__">Other…</option>
                </select>
              </label>
            ) : isAssetCategory ? (
              <label className="block text-xs">
                <span className="font-medium text-slate-700">Asset Category</span>
                <select
                  value={form.assetCategory}
                  onChange={(e) =>
                    setForm({ ...form, assetCategory: e.target.value })
                  }
                  className="mt-1 w-full border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {ASSET_CATEGORY_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </label>
            ) : isDrawingCategory ? (
              <div className="text-xs text-slate-500 flex items-end pb-2">
                No party needed — this only moves cash out of the business.
              </div>
            ) : (
              <label className="block text-xs">
                <span className="font-medium text-slate-700">
                  Party / Sub-Category (from {form.category})
                </span>
                <select
                  value={showOther ? "__other__" : form.party || form.subCategory || ""}
                  onChange={(e) => onPartySelect(e.target.value)}
                  className="mt-1 w-full border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">- Select -</option>
                  {(form.party || form.subCategory) &&
                    !options.some((option) => option.value === (form.party || form.subCategory)) && (
                    <option value={form.party || form.subCategory}>{form.party || form.subCategory}</option>
                  )}
                  {options.map((o) => (
                    <option key={o.value + o.label} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {showOther && !isDrawingCategory && !isAssetCategory && (
              <Field
                label="Name of Other (will be saved)"
                value={form.otherName}
                onChange={(v) =>
                  setForm({ ...form, otherName: v, party: v, subCategory: v })
                }
                required
              />
            )}

            {!isDrawingCategory && !isAssetCategory && (
              <Field
                label="Trip / Booking Ref"
                value={form.tripRef}
                onChange={(v) => setForm({ ...form, tripRef: v })}
              />
            )}
            <Field
              label="Debit - money IN (PKR)"
              type="number"
              value={form.debit}
              onChange={(v) => setForm({ ...form, debit: v })}
            />
            <Field
              label="Credit - money OUT (PKR)"
              type="number"
              value={form.credit}
              onChange={(v) => setForm({ ...form, credit: v })}
            />

            {isClientCategory && (
              <>
                <Field
                  label="Client Total Package (PKR) - full trip value"
                  type="number"
                  value={form.clientTotalPackage}
                  onChange={(v) => setForm((f) => ({ ...f, clientTotalPackage: v }))}
                  required={showOther && !editing}
                />
                <label className="block text-xs sm:col-span-2 md:col-span-1">
                  <span className="font-medium text-slate-700">
                    Salesperson (who brought this client)
                  </span>
                  <div className="mt-1">
                    <LookupSelect
                      lookupKey="salesEmployees"
                      periodId={periodId}
                      value={form.salesperson}
                      onChange={(v) => setForm({ ...form, salesperson: v })}
                    />
                  </div>
                </label>
                <p className="text-xs text-amber-800 col-span-full -mt-1">
                  Total Package = full sale (updates Clients tab). Debit = amount paid now.
                  Selecting a salesperson adds the package amount to their sales
                  and recalculates commission (2.5%, or Team Lead tiered rate).
                </p>
              </>
            )}

            {isClientCategory && showOther && (
              <>
                <Field
                  label="New Client Phone"
                  value={form.clientPhone}
                  onChange={(v) => setForm({ ...form, clientPhone: v })}
                />
                <Field
                  label="New Client Contact / Ref"
                  value={form.clientContact}
                  onChange={(v) => setForm({ ...form, clientContact: v })}
                />
                <Field
                  label="New Client Email"
                  value={form.clientEmail}
                  onChange={(v) => setForm({ ...form, clientEmail: v })}
                />
                <Field
                  label="New Client Notes"
                  value={form.clientNotes}
                  onChange={(v) => setForm({ ...form, clientNotes: v })}
                />
                <p className="text-xs text-emerald-800 col-span-full -mt-1">
                  A new Client will be created in the Clients master with these details.
                </p>
              </>
            )}

            {isHotelCategory && (
              <>
                <Field
                  label="Hotel Agreed / Booking Cost (PKR)"
                  type="number"
                  value={form.hotelAgreedCost}
                  onChange={(v) => setForm((f) => ({ ...f, hotelAgreedCost: v }))}
                />
                <p className="text-xs text-amber-800 col-span-full -mt-1">
                  Total agreed amount with the hotel for THIS booking. Credit = amount paid now.
                  Enter the full booking cost here so the hotel&apos;s running payable
                  is raised by the new booking before your payment is applied.
                  Leave blank to just pay down the existing balance.
                </p>
              </>
            )}

            {isTransportCategory && (
              <>
                <Field
                  label="Transport Agreed / Job Cost (PKR)"
                  type="number"
                  value={form.transportAgreedCost}
                  onChange={(v) =>
                    setForm((f) => ({ ...f, transportAgreedCost: v }))
                  }
                />
                <p className="text-xs text-amber-800 col-span-full -mt-1">
                  Total agreed amount with the driver/transporter for THIS job. Credit = amount paid now.
                  Enter the full job cost here so the driver&apos;s running payable
                  is raised by the new job before your payment is applied.
                  Leave blank to just pay down the existing balance.
                </p>
              </>
            )}

            {isAssetCategory && (
              <p className="text-xs text-emerald-800 col-span-full -mt-1">
                This will create a new Asset row (Company Assets page) with cost
                equal to the Credit amount, on the transaction date. The chosen
                bank account will decrease by the same amount.
              </p>
            )}

            {isDrawingCategory && (
              <p className="text-xs text-emerald-800 col-span-full -mt-1">
                Enter the payment in Credit to deduct it from the selected account.
                Personal spending also appears in Personal/Family Payments.
              </p>
            )}

            <label className="block text-xs sm:col-span-2">
              <span className="font-medium text-slate-700">
                {isBankTransfer
                  ? "From Account (transfer out of)"
                  : "Account (Payment Method)"}
              </span>
              <select
                value={form.accountMode}
                onChange={(e) =>
                  setForm({ ...form, accountMode: e.target.value })
                }
                className="mt-1 w-full border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Select account…</option>
                {form.accountMode && !["Cash", "Petty Cash", "Cheque", "__other__"].includes(form.accountMode) &&
                  !accounts.some((account) => account.name === form.accountMode) && (
                  <option value={form.accountMode}>{form.accountMode}</option>
                )}
                {accounts.length > 0 && (
                  <optgroup label="Bank / Cash Accounts (from Bank page)">
                    {accounts.map((a) => (
                      <option key={a.id} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </optgroup>
                )}

                <optgroup label="Cash">
                  <option value="Cash">Cash</option>
                  <option value="Petty Cash">Petty Cash</option>
                </optgroup>

                <optgroup label="Other">
                  <option value="Cheque">Cheque</option>
                  <option value="__other__">Other...</option>
                </optgroup>
              </select>
            </label>

            {form.accountMode === "__other__" && (
              <Field
                label="Enter account name (will be saved)"
                value={form.otherAccount}
                onChange={(v) => setForm({ ...form, otherAccount: v })}
                required
              />
            )}

            {!isClientCategory && <Select
              label="Status"
              value={form.status}
              onChange={(v) => setForm({ ...form, status: v })}
              options={["Pending", "Completed", "Cancelled"]}
            />}
            {isClientCategory && (
              <p className="col-span-full text-xs text-slate-600">
                Payment status is automatic. The client stays Pending until the agreed package is fully received, then moves to Completed.
              </p>
            )}
            <Field
              label="Entered By"
              value={form.enteredBy}
              onChange={(v) => setForm({ ...form, enteredBy: v })}
            />
          </div>
          <Field
            label="Notes"
            value={form.notes}
            onChange={(v) => setForm({ ...form, notes: v })}
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2 rounded-lg text-sm font-medium"
          >
            {loading && <Loader2 size={16} className="animate-spin" />}
            {loading ? "Saving..." : editing ? "Update" : "Save Transaction"}
          </button>
        </form>
      )}

      {txns.length === 0 ? (
        <div className="finance-surface p-10 text-center text-sm text-slate-500">
          No transactions yet. Click <strong>Add Transaction</strong> to record the first one.
        </div>
      ) : (
        <div className="finance-surface overflow-hidden">
          <div className="overflow-x-auto">
            <WorkspaceTable className="w-full text-sm">
              <thead>
                <tr>
                  {[
                    "Date",
                    "Description",
                    "Category",
                    "Party",
                    "Debit",
                    "Credit",
                    "Account",
                    "Status",
                    "Actions",
                  ].map((h) => (
                    <th
                      key={h}
                      className="px-3 py-2.5 text-left text-xs font-semibold text-slate-600 uppercase whitespace-nowrap"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {txns.map((t) => (
                  <tr
                    key={t.id}
                    className="border-b border-slate-100 hover:bg-slate-50/80"
                  >
                    <td className="px-3 py-2 whitespace-nowrap">
                      {new Date(t.date).toLocaleDateString("en-GB")}
                    </td>
                    <td className="px-3 py-2 max-w-[200px] truncate">
                      {t.description}
                    </td>
                    <td className="px-3 py-2">
                      <span className="inline-flex whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{t.category}</span>
                    </td>
                    <td className="px-3 py-2">
                      {t.party || t.subCategory || "-"}
                    </td>
                    <td className={`px-3 py-2 text-right tabular-nums ${t.debit ? "font-medium text-emerald-700" : "text-slate-400"}`}>
                      {t.debit ? formatPKR(t.debit) : "-"}
                    </td>
                    <td className={`px-3 py-2 text-right tabular-nums ${t.credit ? "font-medium text-rose-700" : "text-slate-400"}`}>
                      {t.credit ? formatPKR(t.credit) : "-"}
                    </td>
                    <td className="px-3 py-2">{t.bankAccount || "-"}</td>
                    <td className="px-3 py-2"><StatusBadge status={t.receiptPaymentStatus ?? t.status} /></td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        aria-label="Edit transaction"
                        onClick={() => openEdit(t)}
                        disabled={loading}
                        className="p-1.5 text-sky-600 hover:bg-sky-50 rounded disabled:opacity-40"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        aria-label="Delete transaction"
                        onClick={() => remove(t.id)}
                        disabled={loading}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded ml-1 disabled:opacity-40"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </WorkspaceTable>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block text-xs">
      <span className="font-medium text-slate-700">{label}</span>
      <input
        type={type}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? "any" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="mt-1 w-full border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
      />
    </label>
  );
}

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <label className="block text-xs">
      <span className="font-medium text-slate-700">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full border border-slate-300 bg-white rounded-md px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
