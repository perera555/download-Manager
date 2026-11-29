"use client";

import { useEffect, useState } from "react";
import { apiUrl, type Settings } from "@/lib/client";

interface Health {
  ok: boolean;
  ytdlp?: string;
  ffmpeg?: boolean;
  cookies?: boolean;
  error?: string;
}

const BROWSERS = ["", "chrome", "edge", "firefox", "brave", "opera", "safari", "vivaldi", "chromium"];

export function SettingsModal({
  settings,
  onSave,
  onClose,
}: {
  settings: Settings;
  onSave: (s: Settings) => void;
  onClose: () => void;
}) {
  const [s, setS] = useState(settings);
  const [health, setHealth] = useState<Health | null>(null);
  const [checking, setChecking] = useState(false);

  async function check(engine = s.engine) {
    setChecking(true);
    setHealth(null);
    try {
      const r = await fetch(apiUrl({ ...s, engine }, "/api/health"));
      setHealth(await r.json());
    } catch (e) {
      setHealth({ ok: false, error: (e as Error).message });
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void check(settings.engine);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="glass fade-in w-full max-w-lg rounded-3xl p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold">⚙ Settings</h2>

        <label className="mt-5 block text-sm font-semibold">Download engine</label>
        <p className="text-xs text-white/50">
          Leave empty to use this server. To download 4K/8K from the installed app, run the engine on your PC (
          <code>npm run engine</code>) and enter <code>http://localhost:3000</code>.
        </p>
        <div className="mt-2 flex gap-2">
          <input
            value={s.engine}
            onChange={(e) => setS({ ...s, engine: e.target.value.trim() })}
            placeholder="(this server)"
            className="btn-ghost min-w-0 flex-1 px-3 py-2 text-sm outline-none"
          />
          <button className="btn-ghost px-3 text-sm" onClick={() => check()} disabled={checking}>
            {checking ? "…" : "Test"}
          </button>
        </div>
        {health && (
          <p className={`mt-2 text-xs ${health.ok ? "text-emerald-300" : "text-red-300"}`}>
            {health.ok
              ? `✔ Engine online · yt-dlp ${health.ytdlp} · ffmpeg ${health.ffmpeg ? "✔ (4K merge ready)" : "✖ missing"}`
              : `✖ Engine unreachable: ${health.error ?? "unknown error"}`}
          </p>
        )}

        <label className="mt-5 block text-sm font-semibold">Use my browser login</label>
        <p className="text-xs text-white/50">
          For age-restricted, members-only, Instagram or Facebook videos that <b>your own account</b> can already watch. Works
          only on a local engine started with <code>npm run engine</code>. DRM-protected streams can&apos;t be downloaded.
        </p>
        <select
          value={s.browser}
          onChange={(e) => setS({ ...s, browser: e.target.value })}
          className="btn-ghost mt-2 w-full px-3 py-2 text-sm"
        >
          {BROWSERS.map((b) => (
            <option key={b} value={b} className="bg-neutral-900">
              {b ? b[0].toUpperCase() + b.slice(1) : "Off"}
            </option>
          ))}
        </select>
        {s.browser && health?.ok && !health.cookies && (
          <p className="mt-2 text-xs text-amber-300">This engine has browser login disabled (ALLOW_BROWSER_COOKIES≠1).</p>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button className="btn-ghost px-4 py-2" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn3d px-5 py-2"
            onClick={() => {
              onSave(s);
              onClose();
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
