# ⬇ Download Manager 3D

A free, installable (PWA) video downloader with a 3D glass UI, built with Next.js 16.

- **1000+ sites:** YouTube, Facebook, Instagram Reels, TikTok, X/Twitter, Vimeo, Reddit, Dailymotion, Twitch, SoundCloud and more (powered by [yt-dlp](https://github.com/yt-dlp/yt-dlp))
- **Choose the quality before every download:** Original (untouched source), 8K, 4K, 2K, 1080p, 720p, and so on, or MP3 / original audio
- **YouTube-style player:** paste a link (📋 Paste button) and watch it before downloading
- **Live progress:** percentage ring, elapsed time, ETA, speed, and downloaded/total size
- **Transcripts:** timestamped, searchable, and you can tap a line to jump to that point in the video. Export as TXT, SRT or PDF, with a built-in PDF viewer (Sinhala and Tamil are supported)
- **📚 Saved videos:** every download is saved to the library (PostgreSQL), with search, play, save-to-device and re-download
- **🔐 Admin panel:** at `/admin`, with a PIN pad that connects automatically. Shows live stats, the activity log, all saved videos, a yt-dlp updater and cancel controls
- **Install anywhere:** Windows, macOS, Linux, Android and iPhone. On Android you can share a link from any app into Download Manager 3D

## Quick start (your PC: full 4K/8K engine)

```bash
npm install          # also downloads the yt-dlp binary into ./bin
cp .env.example .env.local   # then set ADMIN_PIN (and DATABASE_URL if you have Postgres)
npm run engine       # builds and starts on http://localhost:3000
```

`npm run engine` turns on "Use my browser login" and keeps a copy of every download in
`~/Downloads/Download Manager 3D`. For development, use `npm run dev`.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `ADMIN_PIN` | 4–8 digit PIN for `/admin`. The admin panel is disabled when this is not set |
| `ADMIN_SECRET` | Random string used to sign admin sessions |
| `DATABASE_URL` | PostgreSQL connection string (Neon, Supabase, Vercel Postgres, local). The table is created automatically. When unset, a JSON file is used instead |
| `ALLOW_BROWSER_COOKIES` | `1` lets the engine use your browser's login for videos your account can view (local only) |
| `SAVE_DIR` | Folder where finished downloads are also kept |

## Deploying to Vercel

1. Import this GitHub repo in Vercel.
2. Add `ADMIN_PIN`, `ADMIN_SECRET` and `DATABASE_URL` under Settings → Environment Variables.

On Vercel the UI, video info, transcripts and short downloads work. Serverless functions have time limits, and YouTube often blocks datacenter IPs, so for large 4K/8K files run `npm run engine` on your PC. Then, in the installed app, open ⚙ Settings → Download engine and enter `http://localhost:3000`.

## Responsible use

Download only content you own or have permission to save, and respect each platform's terms. DRM-protected streams are not supported.
