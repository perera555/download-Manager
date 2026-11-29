"use client";

import { useEffect, useState } from "react";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

export function InstallButton() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    if (standalone) setInstalled(true);
    const onBip = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    const onInstalled = () => setInstalled(true);
    window.addEventListener("beforeinstallprompt", onBip);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  return (
    <>
      <button
        className="btn3d pink px-3 py-2 text-sm sm:px-4"
        onClick={async () => {
          if (evt) {
            await evt.prompt();
            await evt.userChoice;
            setEvt(null);
          } else setHelp(true);
        }}
      >
        📲 <span className="hidden sm:inline">Install app</span>
      </button>
      {help && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={() => setHelp(false)}>
          <div className="glass fade-in w-full max-w-md rounded-3xl p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold">Install on any device — free</h2>
            <ul className="mt-4 space-y-3 text-sm text-white/80">
              <li>
                <b>🪟 Windows / 🐧 Linux / Chromebook</b> — Chrome or Edge: click the install icon ⊕ in the address bar, or menu ⋮ →
                &quot;Install Download Manager 3D&quot;.
              </li>
              <li>
                <b>🍎 Mac</b> — Safari: File → <i>Add to Dock</i>. Chrome: menu ⋮ → Cast, save &amp; share → Install.
              </li>
              <li>
                <b>📱 iPhone / iPad</b> — Safari: tap Share <span className="font-mono">⬆</span> → <i>Add to Home Screen</i>.
              </li>
              <li>
                <b>🤖 Android</b> — Chrome: menu ⋮ → <i>Install app</i>. Then share any video link straight to the app!
              </li>
            </ul>
            <button className="btn3d mt-6 w-full py-3" onClick={() => setHelp(false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
