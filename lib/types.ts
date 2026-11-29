export interface QualityOption {
  id: string;
  label: string;
  detail: string;
  kind: "video" | "audio";
  height?: number;
  sizeBytes?: number;
  badge?: string;
  /** video & audio come as two streams that get merged */
  separate?: boolean;
}

export interface CaptionTrack {
  lang: string;
  name: string;
  auto: boolean;
}

export interface VideoInfo {
  id: string;
  url: string;
  title: string;
  uploader?: string;
  platform: string;
  thumbnail?: string;
  duration?: number;
  viewCount?: number;
  description?: string;
  /** youtube-nocookie / platform embed, if known */
  embedUrl?: string;
  /** direct progressive stream for inline <video> preview */
  previewUrl?: string;
  qualities: QualityOption[];
  captions: CaptionTrack[];
}

export interface TranscriptLine {
  start: number;
  end: number;
  text: string;
}

export interface JobState {
  id: string;
  status: "queued" | "downloading" | "processing" | "done" | "error";
  percent: number;
  speed?: string;
  eta?: string;
  downloaded?: string;
  total?: string;
  /** 1 = video stream, 2 = audio stream (separate-stream downloads) */
  part?: number;
  startedAt?: number;
  filename?: string;
  size?: number;
  error?: string;
}
