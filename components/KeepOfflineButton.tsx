"use client";

import { useState } from "react";
import { saveOffline, type SaveMeta } from "@/lib/offline";

export function KeepOfflineButton({ fileUrl, meta, className = "" }: { fileUrl: string; meta: SaveMeta; className?: string }) {
  const [state, setState] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState("");

  if (state === "done")
    return (
      <a href="/offline" className={`btn-ghost px-3 py-1.5 text-xs text-emerald-300 ${className}`}>
        ✔ Offline ready
      </a>
    );

  return (
    <button
      className={`btn3d cyan px-3 py-1.5 text-xs ${className}`}
      disabled={state === "saving"}
      title={err || "Store this video inside the app so it plays without internet"}
      onClick={async () => {
        setState("saving");
        setErr("");
        try {
          await saveOffline(fileUrl, meta, setPct);
          setState("done");
        } catch (e) {
          setErr((e as Error).message);
          setState("error");
          alert(`Couldn't keep offline: ${(e as Error).message}`);
        }
      }}
    >
      {state === "saving" ? `📥 ${pct.toFixed(0)}%` : state === "error" ? "⟳ Retry offline" : "📥 Keep offline"}
    </button>
  );
}
