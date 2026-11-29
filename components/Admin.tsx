"use client";

import { useCallback, useEffect, useState } from "react";
import { Cube, Tilt, World } from "./Tilt";
import { fmtBytes } from "@/lib/client";
import { Library } from "./Library";

const PIN_LEN = 4;

interface Stats {
  startedAt: number;
  total: number;
  active: number;
  done: number;
  failed: number;
  bytes: number;
  jobs: {
    id: string;
    url: string;
    title: string;
    quality: string;
    status: string;
    percent: number;
    size?: number;
    error?: string;
    createdAt: number;
  }[];
  engine: { ytdlp: string; ffmpeg: boolean; cookies: boolean; db: string; platform: string; node: string; memoryMb: number };
}

export function Admin() {
  const [state, setState] = useState<"checking" | "locked" | "admin">("checking");
  const [configured, setConfigured] = useState(true);

  useEffect(() => {
    fetch("/api/admin/login")
      .then((r) => r.json())
      .then((d) => {
        setConfigured(d.configured);
        setState(d.admin ? "admin" : "locked");
      })
      .catch(() => setState("locked"));
  }, []);

  return (
    <>
      <World />
      <header className="border-b border-white/5 bg-black/20 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Cube />
          <div className="mr-auto text-lg font-black">
            Admin <span className="text-grad">Panel</span>
          </div>
          <a href="/" className="btn-ghost px-3 py-2 text-sm">
            ← App
          </a>
          {state === "admin" && (
            <button
              className="btn-ghost px-3 py-2 text-sm"
              onClick={async () => {
                await fetch("/api/admin/login", { method: "DELETE" });
                setState("locked");
              }}
            >
              Log out
            </button>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        {state === "checking" && <p className="text-center text-white/50">Checking session…</p>}
        {state === "locked" && <PinPad configured={configured} onSuccess={() => setState("admin")} />}
        {state === "admin" && <Dashboard onLogout={() => setState("locked")} />}
      </main>
    </>
  );
}

function PinPad({ configured, onSuccess }: { configured: boolean; onSuccess: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  const submit = useCallback(
    async (value: string) => {
      setBusy(true);
      setError("");
      try {
        const r = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: value }),
        });
        const d = await r.json();
        if (r.ok) onSuccess();
        else {
          setError(d.error ?? "Wrong PIN");
          setShake(true);
          setTimeout(() => setShake(false), 500);
          setPin("");
        }
      } catch {
        setError("Server unreachable");
        setPin("");
      } finally {
        setBusy(false);
      }
    },
    [onSuccess],
  );

  // Auto-connect as soon as the full PIN is entered.
  useEffect(() => {
    if (pin.length === PIN_LEN && !busy) void submit(pin);
  }, [pin, busy, submit]);

  const press = useCallback(
    (k: string) => {
      if (busy) return;
      if (k === "⌫") setPin((p) => p.slice(0, -1));
      else if (k === "C") setPin("");
      else setPin((p) => (p.length < PIN_LEN ? p + k : p));
    },
    [busy],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("⌫");
      else if (e.key === "Escape") press("C");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  return (
    <Tilt className="glass mx-auto max-w-sm rounded-[2rem] p-8 text-center" max={8}>
      <div className="pop">
        <div className="text-4xl">🔐</div>
        <h1 className="mt-2 text-2xl font-black">Admin login</h1>
        <p className="mt-1 text-sm text-white/50">Enter your {PIN_LEN}-digit PIN — connects automatically</p>
        {!configured && (
          <p className="mt-3 rounded-xl bg-amber-500/15 p-2 text-xs text-amber-200">
            Server has no ADMIN_PIN set. Add it to .env.local or Vercel → Settings → Environment Variables.
          </p>
        )}
        <div className="mt-6 flex justify-center gap-3" style={shake ? { animation: "shake .4s" } : undefined}>
          {Array.from({ length: PIN_LEN }).map((_, i) => (
            <span
              key={i}
              className={`h-4 w-4 rounded-full border-2 transition ${
                i < pin.length ? "scale-110 border-violet-300 bg-violet-400 shadow-[0_0_14px_#a78bfa]" : "border-white/30"
              }`}
            />
          ))}
        </div>
        <p className="mt-3 h-5 text-sm text-red-300">{busy ? <span className="text-white/60">Connecting…</span> : error}</p>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"].map((k) => (
            <button
              key={k}
              onClick={() => press(k)}
              disabled={busy}
              className={`h-16 text-xl ${k === "C" || k === "⌫" ? "btn-ghost" : "btn3d"}`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      <style>{`@keyframes shake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}`}</style>
    </Tilt>
  );
}

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/stats");
    if (r.status === 401) return onLogout();
    setStats(await r.json());
  }, [onLogout]);

  useEffect(() => {
    void load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  async function action(a: string, id?: string) {
    setMsg(a === "update" ? "Updating yt-dlp…" : "");
    const r = await fetch("/api/admin/stats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: a, id }),
    });
    const d = await r.json();
    if (d.output) setMsg(d.output);
    void load();
  }

  if (!stats) return <p className="text-center text-white/50">Loading dashboard…</p>;

  const cards = [
    ["Total downloads", stats.total, "📦"],
    ["Active now", stats.active, "⚡"],
    ["Completed", stats.done, "✅"],
    ["Failed", stats.failed, "⚠"],
    ["Data served", fmtBytes(stats.bytes) || "0 B", "💾"],
  ] as const;

  return (
    <div className="fade-in space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([label, value, icon]) => (
          <Tilt key={label} className="glass rounded-3xl p-5" max={12}>
            <div className="pop">
              <div className="text-2xl">{icon}</div>
              <div className="mt-2 text-3xl font-black">{value}</div>
              <div className="text-xs text-white/50">{label}</div>
            </div>
          </Tilt>
        ))}
      </div>

      <div className="glass rounded-3xl p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-lg font-bold">Engine</h2>
          <button className="btn3d cyan px-4 py-2 text-sm" onClick={() => action("update")}>
            ⟳ Update yt-dlp
          </button>
          <button className="btn-ghost px-4 py-2 text-sm" onClick={() => action("clear")}>
            Clear log
          </button>
        </div>
        <div className="mt-3 grid gap-2 text-sm text-white/70 sm:grid-cols-3">
          <div>yt-dlp: <b className="text-white">{stats.engine.ytdlp || "not ready"}</b></div>
          <div>ffmpeg (4K merge): <b className="text-white">{stats.engine.ffmpeg ? "✔ ready" : "✖ missing"}</b></div>
          <div>Browser login: <b className="text-white">{stats.engine.cookies ? "enabled" : "disabled"}</b></div>
          <div>Database: <b className="text-white">{stats.engine.db === "postgres" ? "PostgreSQL ✔" : "JSON file (set DATABASE_URL)"}</b></div>
          <div>Platform: <b className="text-white">{stats.engine.platform}</b></div>
          <div>Node: <b className="text-white">{stats.engine.node}</b></div>
          <div>Memory: <b className="text-white">{stats.engine.memoryMb} MB</b> · up since {new Date(stats.startedAt).toLocaleString()}</div>
        </div>
        {msg && <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-black/40 p-3 text-xs text-white/70">{msg}</pre>}
      </div>

      <div className="glass rounded-3xl p-5">
        <Library adminView />
      </div>

      <div className="glass overflow-hidden rounded-3xl">
        <h2 className="p-5 pb-3 text-lg font-bold">Download activity (live)</h2>
        <div className="scroll-thin overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-white/40">
              <tr>
                <th className="px-5 py-2">Time</th>
                <th className="px-2 py-2">Video</th>
                <th className="px-2 py-2">Quality</th>
                <th className="px-2 py-2">Status</th>
                <th className="px-2 py-2">Size</th>
                <th className="px-5 py-2" />
              </tr>
            </thead>
            <tbody>
              {stats.jobs.map((j) => (
                <tr key={j.id} className="border-t border-white/5">
                  <td className="whitespace-nowrap px-5 py-2 text-white/50">{new Date(j.createdAt).toLocaleTimeString()}</td>
                  <td className="max-w-xs px-2 py-2">
                    <a href={j.url} target="_blank" rel="noreferrer" className="line-clamp-1 hover:underline">
                      {j.title}
                    </a>
                    <div className="truncate text-xs text-white/40">{new URL(j.url).hostname}</div>
                  </td>
                  <td className="px-2 py-2">{j.quality}</td>
                  <td className="px-2 py-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs ${
                        j.status === "done"
                          ? "bg-emerald-500/20 text-emerald-200"
                          : j.status === "error"
                            ? "bg-red-500/20 text-red-200"
                            : "bg-violet-500/20 text-violet-200"
                      }`}
                      title={j.error}
                    >
                      {j.status === "downloading" ? `${j.percent.toFixed(0)}%` : j.status}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-white/60">{fmtBytes(j.size)}</td>
                  <td className="px-5 py-2 text-right">
                    {(j.status === "downloading" || j.status === "processing" || j.status === "queued") && (
                      <button className="text-xs text-red-300 hover:underline" onClick={() => action("cancel", j.id)}>
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!stats.jobs.length && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-white/40">
                    No downloads yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
