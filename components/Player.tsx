"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import type { VideoInfo } from "@/lib/types";

export interface PlayerHandle {
  seek: (sec: number) => void;
}

/** YouTube-style player: official embed when available, otherwise a native <video> preview. */
export const Player = forwardRef<PlayerHandle, { info: VideoInfo }>(function Player({ info }, ref) {
  const iframe = useRef<HTMLIFrameElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  useImperativeHandle(ref, () => ({
    seek(sec) {
      if (video.current) {
        video.current.currentTime = sec;
        void video.current.play();
      } else if (iframe.current?.contentWindow) {
        const send = (func: string, args: unknown[] = []) =>
          iframe.current!.contentWindow!.postMessage(JSON.stringify({ event: "command", func, args }), "*");
        send("seekTo", [sec, true]);
        send("playVideo");
      }
    },
  }));

  const sep = info.embedUrl?.includes("?") ? "&" : "?";

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-[0_30px_80px_-20px_rgba(139,92,246,0.6)] ring-1 ring-white/10">
      {info.embedUrl ? (
        <iframe
          ref={iframe}
          src={`${info.embedUrl}${sep}enablejsapi=1&playsinline=1`}
          title={info.title}
          className="absolute inset-0 h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : info.previewUrl && !failed ? (
        <video
          ref={video}
          src={info.previewUrl}
          poster={info.thumbnail}
          controls
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full bg-black object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="absolute inset-0">
          {info.thumbnail && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={info.thumbnail} alt="" className="h-full w-full object-cover opacity-70" referrerPolicy="no-referrer" />
          )}
          <div className="absolute inset-0 grid place-items-center bg-black/40 p-6 text-center text-sm text-white/80">
            <div>
              <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-white/15 text-2xl backdrop-blur">▶</div>
              Preview isn&apos;t available for this platform. You can still download it in any quality.
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
