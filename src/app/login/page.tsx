"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

type Mode = "login" | "reset";

function LoginInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get("next") || "/dashboard";

  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [q1, setQ1] = useState("");
  const [q2, setQ2] = useState("");
  const [a1, setA1] = useState("");
  const [a2, setA2] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Login failed");
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function loadQuestions() {
    setError("");
    setMsg("");
    if (!username) {
      setError("Enter your username first");
      return;
    }
    const res = await fetch(
      `/api/auth/questions?username=${encodeURIComponent(username)}`
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "User not found");
      return;
    }
    setQ1(data.securityQ1);
    setQ2(data.securityQ2);
  }

  async function reset(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          answer1: a1,
          answer2: a2,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Reset failed");
      setMsg("Password updated. You can sign in now.");
      setMode("login");
      setPassword("");
      setNewPassword("");
      setA1("");
      setA2("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="finance-hero relative hidden flex-col justify-between overflow-hidden p-12 text-white lg:flex">
        <div className="finance-hero-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center overflow-hidden rounded-xl bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.jpg" alt="" className="h-full w-full object-contain p-1" />
          </span>
          <div>
            <p className="font-semibold tracking-tight">Pacific Trips</p>
            <p className="text-xs text-emerald-100/70">Accounting workspace · Lahore</p>
          </div>
        </div>
        <div className="relative max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-200">Finance, month by month</p>
          <h2 className="mt-3 text-4xl font-semibold leading-tight tracking-tight">Every rupee in, every rupee out — in one place.</h2>
          <ul className="mt-8 space-y-3 text-sm text-emerald-50/85">
            <li className="flex gap-3"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300" />Transactions update receivables, payables, bank and payroll automatically.</li>
            <li className="flex gap-3"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300" />Each accounting month stays isolated, with full history.</li>
            <li className="flex gap-3"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300" />Export any month to Excel in one click.</li>
          </ul>
        </div>
        <p className="relative text-xs text-emerald-100/60">All figures in PKR</p>
      </aside>
      <div className="flex items-center justify-center bg-[#f4f6f3] p-4 sm:p-8">
      <div className="w-full max-w-md space-y-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-emerald-950/5 sm:p-10">
        <div className="text-center">
          <div className="mb-3 inline-flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <img
              src="/logo.jpg"
              alt="Pacific Trips"
              className="w-full h-full object-contain p-2"
            />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{mode === "login" ? "Welcome back" : "Reset your password"}</h1>
          <p className="mt-1 text-sm text-slate-500">{mode === "login" ? "Sign in to the Pacific Trips accounting system" : "Answer your security questions to set a new password"}</p>
        </div>

        {error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </div>
        )}
        {msg && (
          <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            {msg}
          </div>
        )}

        {mode === "login" && (
          <form onSubmit={login} className="space-y-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Username</span>
              <input
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 transition focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Password</span>
              <input
                type="password"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 transition focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-emerald-600 py-2.5 font-semibold text-white shadow-sm shadow-emerald-900/20 transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
            <button
              type="button"
              className="w-full text-sm text-slate-600 hover:text-emerald-700"
              onClick={() => {
                setMode("reset");
                setError("");
              }}
            >
              Forgot password? Answer security questions
            </button>
          </form>
        )}

        {mode === "reset" && (
          <form onSubmit={reset} className="space-y-4">
            <label className="block text-sm">
              <span className="font-medium text-slate-700">Username</span>
              <div className="flex gap-2 mt-1">
                <input
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 transition focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={loadQuestions}
                  className="bg-slate-800 hover:bg-slate-700 text-white text-sm px-3 rounded-lg"
                >
                  Load Qs
                </button>
              </div>
            </label>
            {q1 && (
              <>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">{q1}</span>
                  <input
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 transition focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                    value={a1}
                    onChange={(e) => setA1(e.target.value)}
                    required
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">{q2}</span>
                  <input
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 transition focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                    value={a2}
                    onChange={(e) => setA2(e.target.value)}
                    required
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">
                    New password (min 10 chars)
                  </span>
                  <input
                    type="password"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 transition focus:border-emerald-500 focus:outline-none focus:ring-4 focus:ring-emerald-500/15"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={10}
                  />
                </label>
              </>
            )}
            <button
              type="submit"
              disabled={loading || !q1}
              className="w-full rounded-xl bg-emerald-600 py-2.5 font-semibold text-white shadow-sm shadow-emerald-900/20 transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? "Updating…" : "Reset password"}
            </button>
            <button
              type="button"
              className="w-full text-sm text-slate-600 hover:text-emerald-700"
              onClick={() => {
                setMode("login");
                setError("");
              }}
            >
              Back to login
            </button>
          </form>
        )}
      </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-900" />}>
      <LoginInner />
    </Suspense>
  );
}
