"use client";

import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { SoundContext } from "@/dock/useSound";
import { useInView, usePrefersReducedMotion } from "./motion";

const BAR_COUNT = 28;
const DEFAULT_ENVELOPE_BARS: readonly number[] = [
  0.28, 0.42, 0.62, 0.48, 0.78, 0.92, 0.68, 0.46, 0.84, 0.96, 0.72, 0.54, 0.38,
  0.64, 0.88, 0.76, 0.52, 0.34, 0.62, 0.94, 0.82, 0.58, 0.44, 0.74, 0.66, 0.46,
  0.32, 0.24,
];

function computeEnvelopeBars(buffer: AudioBuffer, barCount = BAR_COUNT): number[] {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / barCount));
  const raw: number[] = [];
  for (let i = 0; i < barCount; i += 1) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let peak = 0;
    const stride = Math.max(1, Math.floor((end - start) / 400));
    for (let j = start; j < end; j += stride) {
      const mag = Math.abs(channel[j] ?? 0);
      if (mag > peak) peak = mag;
    }
    raw.push(peak);
  }
  const maxPeak = Math.max(0.01, ...raw);
  return raw.map((val) => Math.max(0.18, Math.min(1, val / maxPeak)));
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function NenEnvelopeMeter() {
  const reduced = usePrefersReducedMotion();
  const sound = useContext(SoundContext);
  const containerRef = useRef<HTMLDivElement>(null);
  const waveformRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const inView = useInView(containerRef);

  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [bars, setBars] = useState<readonly number[]>(DEFAULT_ENVELOPE_BARS);
  const [trackName, setTrackName] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [progress, setProgress] = useState(0);
  const [zoom, setZoom] = useState<1 | 2>(1);
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  // Synthetic preview playhead (when no real audio file is loaded). Never autoplays audio.
  useEffect(() => {
    if (!playing || trackName || reduced || !inView) return;
    let rafId = 0;
    let last = performance.now();
    const cycleMs = 8000;

    const tick = (now: number) => {
      const dt = Math.min(80, now - last);
      last = now;
      setProgress((prev) => {
        let next = prev + dt / cycleMs;
        if (loopA !== null && loopB !== null && loopB > loopA && next >= loopB) {
          next = loopA;
        } else if (next >= 1) {
          next = loopA ?? 0;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [inView, loopA, loopB, playing, reduced, trackName]);

  // Enforce A/B loop for real local audio files.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !trackName || loopA === null || loopB === null || loopB <= loopA) {
      return;
    }
    if (progress >= loopB && audio.duration > 0) {
      audio.currentTime = loopA * audio.duration;
      setProgress(loopA);
    }
  }, [loopA, loopB, progress, trackName]);

  const loadLocalAudioFile = async (file: File) => {
    if (
      !file.type.startsWith("audio/") &&
      !/\.(mp3|flac|wav|ogg|m4a|aac)$/i.test(file.name)
    ) {
      return;
    }
    sound?.playDockTick();
    audioRef.current?.pause();
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);

    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    const cleanName = file.name.replace(/\.[^.]+$/, "");
    setTrackName(cleanName);
    setProgress(0);
    setLoopA(null);
    setLoopB(null);
    setPlaying(false); // Never autoplay audio — user explicitly presses Play.

    try {
      const arrayBuf = await file.arrayBuffer();
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        setBars(computeEnvelopeBars(decoded, BAR_COUNT));
        setDuration(decoded.duration);
        void ctx.close().catch(() => {});
      }
    } catch {
      setBars(DEFAULT_ENVELOPE_BARS);
      setDuration(0);
    }

    const audio = new Audio(url);
    audioRef.current = audio;
    audio.addEventListener("loadedmetadata", () => {
      if (audio.duration > 0) setDuration(audio.duration);
    });
    audio.addEventListener("timeupdate", () => {
      if (audio.duration > 0) {
        setProgress(audio.currentTime / audio.duration);
      }
    });
    audio.addEventListener("ended", () => {
      setPlaying(false);
      setProgress(0);
    });
  };

  const handleTogglePlay = () => {
    sound?.playDockTick();
    const audio = audioRef.current;
    if (audio && trackName) {
      if (playing) {
        audio.pause();
        setPlaying(false);
      } else {
        if (loopA !== null && loopB !== null && progress >= loopB && audio.duration > 0) {
          audio.currentTime = loopA * audio.duration;
        }
        void audio.play().then(() => setPlaying(true)).catch(() => {});
      }
      return;
    }
    setPlaying((prev) => !prev);
  };

  // Compute zoom window centered on playhead.
  const windowSpan = zoom === 1 ? 1 : 0.5;
  const windowStart = Math.max(
    0,
    Math.min(1 - windowSpan, progress - windowSpan / 2),
  );
  const windowEnd = windowStart + windowSpan;

  const seekToRatio = useCallback(
    (localRatio: number) => {
      const clamped = Math.max(0, Math.min(1, localRatio));
      const next = windowStart + clamped * windowSpan;
      setProgress(next);
      const audio = audioRef.current;
      if (audio && trackName && audio.duration > 0) {
        audio.currentTime = next * audio.duration;
      }
    },
    [trackName, windowSpan, windowStart],
  );

  const handleWaveformPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    seekToRatio((event.clientX - rect.left) / rect.width);
  };

  const handleWaveformKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = 0.05;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const next = Math.min(1, progress + step);
      setProgress(next);
      if (audioRef.current && trackName && audioRef.current.duration > 0) {
        audioRef.current.currentTime = next * audioRef.current.duration;
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const next = Math.max(0, progress - step);
      setProgress(next);
      if (audioRef.current && trackName && audioRef.current.duration > 0) {
        audioRef.current.currentTime = next * audioRef.current.duration;
      }
    } else if (event.key === " ") {
      event.preventDefault();
      handleTogglePlay();
    }
  };

  const toggleLoop = () => {
    sound?.playDockTick();
    if (loopA === null) {
      setLoopA(progress);
      setLoopB(null);
    } else if (loopB === null) {
      if (progress > loopA + 0.04) {
        setLoopB(progress);
      } else {
        setLoopB(Math.min(1, loopA + 0.25));
      }
    } else {
      setLoopA(null);
      setLoopB(null);
    }
  };

  const visibleBars = useMemo(() => {
    const startIdx = Math.floor(windowStart * bars.length);
    const endIdx = Math.min(bars.length, Math.ceil(windowEnd * bars.length));
    return bars.slice(startIdx, Math.max(startIdx + 1, endIdx)).map((height, i) => {
      const globalIdx = startIdx + i;
      const barPos = (globalIdx + 0.5) / bars.length;
      return { height, globalIdx, barPos };
    });
  }, [bars, windowEnd, windowStart]);

  const playheadPct = Math.max(
    0,
    Math.min(100, ((progress - windowStart) / windowSpan) * 100),
  );
  const loopStartPct =
    loopA !== null
      ? Math.max(0, Math.min(100, ((loopA - windowStart) / windowSpan) * 100))
      : null;
  const loopEndPct =
    loopB !== null
      ? Math.max(0, Math.min(100, ((loopB - windowStart) / windowSpan) * 100))
      : null;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void loadLocalAudioFile(file);
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void loadLocalAudioFile(file);
  };

  return (
    <div
      ref={containerRef}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`mt-3 rounded-lg border px-2.5 py-2 font-mono text-[10.5px] transition-colors ${
        dragging
          ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,var(--logo-well))]"
          : "border-[var(--line)] bg-[var(--logo-well)]"
      } ${playing ? "nen-playing" : ""}`}
    >
      <div
        ref={waveformRef}
        role="slider"
        tabIndex={0}
        aria-label="Track waveform seek bar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          handleWaveformPointer(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons === 1) handleWaveformPointer(event);
        }}
        onKeyDown={handleWaveformKeyDown}
        className="relative flex h-6 w-full cursor-ew-resize items-end gap-[2px] rounded px-0.5 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        {loopStartPct !== null && loopEndPct !== null && loopEndPct > loopStartPct ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 rounded-sm bg-[color-mix(in_srgb,var(--pr)_18%,transparent)]"
            style={{
              left: `${loopStartPct}%`,
              width: `${loopEndPct - loopStartPct}%`,
            }}
          />
        ) : null}
        {loopStartPct !== null ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-[var(--pr)]"
            style={{ left: `${loopStartPct}%` }}
          />
        ) : null}
        {loopEndPct !== null ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-[var(--pr)]"
            style={{ left: `${loopEndPct}%` }}
          />
        ) : null}

        {visibleBars.map(({ height, globalIdx, barPos }) => {
          const passed = barPos <= progress;
          return (
            <span
              key={globalIdx}
              aria-hidden="true"
              className={`nen-bar min-w-[2px] flex-1 origin-bottom rounded-full transition-[height,background-color] duration-200 ${
                passed ? "bg-[var(--ink)]" : "bg-[var(--accent)]"
              }`}
              style={
                {
                  height: `${Math.max(4, Math.round(height * 20))}px`,
                  "--bar-delay": `${(globalIdx % 8) * 65}ms`,
                  "--bar-dur": `${680 + (globalIdx % 4) * 140}ms`,
                } as CSSProperties
              }
            />
          );
        })}

        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-[1.5px] rounded-full bg-[var(--ink)] opacity-85"
          style={{ left: `${playheadPct}%` }}
        />
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="truncate text-[var(--ink-faint)]">
          {dragging
            ? "drop audio (offline)"
            : trackName
              ? `${trackName}${duration > 0 ? ` · ${formatSeconds(progress * duration)}/${formatSeconds(duration)}` : ""}`
              : playing && !reduced
                ? "envelope · playing"
                : "track envelope"}
        </span>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-pressed={zoom === 2}
            aria-label={zoom === 1 ? "Zoom waveform to 2×" : "Reset waveform zoom to 1×"}
            title="Precision waveform zoom"
            onClick={() => {
              sound?.playDockTick();
              setZoom((prev) => (prev === 1 ? 2 : 1));
            }}
            className={`folio-btn cursor-pointer rounded border px-1 py-0.5 text-[9.5px] tabular-nums transition-colors ${
              zoom === 2
                ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,var(--card))] text-[var(--ink)]"
                : "border-[var(--line)] bg-[var(--card)] text-[var(--ink-faint)] hover:text-[var(--ink)]"
            }`}
          >
            {zoom}×
          </button>
          <button
            type="button"
            aria-pressed={loopA !== null}
            aria-label={
              loopA === null
                ? "Set A loop marker"
                : loopB === null
                  ? "Set B loop marker"
                  : "Clear A/B loop"
            }
            title="A/B loop section"
            onClick={toggleLoop}
            className={`folio-btn cursor-pointer rounded border px-1 py-0.5 text-[9.5px] transition-colors ${
              loopA !== null
                ? "border-[var(--pr)] bg-[color-mix(in_srgb,var(--pr)_14%,var(--card))] text-[var(--ink)]"
                : "border-[var(--line)] bg-[var(--card)] text-[var(--ink-faint)] hover:text-[var(--ink)]"
            }`}
          >
            {loopA === null ? "A/B" : loopB === null ? "A→?" : "Loop"}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            onChange={handleFileChange}
            aria-label="Load local audio file for offline envelope preview"
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Decode any local MP3/FLAC/WAV offline in your browser"
            className="folio-btn cursor-pointer rounded border border-[var(--line)] bg-[var(--card)] px-1.5 py-0.5 text-[10px] text-[var(--ink-faint)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
          >
            File
          </button>
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={
              playing
                ? "Pause track envelope preview"
                : "Play track envelope preview"
            }
            className="folio-btn cursor-pointer rounded border border-[var(--line)] bg-[var(--card)] px-1.5 py-0.5 text-[10px] text-[var(--ink-soft)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
          >
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>
    </div>
  );
}

const SEARCH_ARRAY = [4, 11, 18, 25, 32, 47, 56] as const;
const SEARCH_TARGETS = [47, 11, 32, 56] as const;

type BinarySearchStep = {
  low: number;
  high: number;
  mid: number | null;
  found: boolean;
  steps: number;
};

function initialSearchState(): BinarySearchStep {
  return {
    low: 0,
    high: SEARCH_ARRAY.length - 1,
    mid: null,
    found: false,
    steps: 0,
  };
}

export function BytewiseCacheStrip() {
  const reduced = usePrefersReducedMotion();
  const sound = useContext(SoundContext);
  const [tier, setTier] = useState<"ram" | "sqlite">("ram");
  const [pulsing, setPulsing] = useState(false);
  const [showDsa, setShowDsa] = useState(false);
  const [targetIdx, setTargetIdx] = useState(0);
  const [search, setSearch] = useState<BinarySearchStep>(initialSearchState);
  const timerRef = useRef<number>(0);

  const target = SEARCH_TARGETS[targetIdx] ?? 47;

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const probe = () => {
    sound?.playDockTick();
    setTier((prev) => (prev === "ram" ? "sqlite" : "ram"));
    if (reduced) return;
    setPulsing(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = 0;
      setPulsing(false);
    }, 520);
  };

  const stepSearch = () => {
    sound?.playDockTick();
    setSearch((prev) => {
      if (prev.found || prev.low > prev.high) return initialSearchState();
      const mid = Math.floor((prev.low + prev.high) / 2);
      const val = SEARCH_ARRAY[mid];
      if (val === target) {
        sound?.playTone?.({ kind: "fresh" });
        return { low: prev.low, high: prev.high, mid, found: true, steps: prev.steps + 1 };
      }
      if (val < target) {
        return {
          low: mid + 1,
          high: prev.high,
          mid,
          found: false,
          steps: prev.steps + 1,
        };
      }
      return {
        low: prev.low,
        high: mid - 1,
        mid,
        found: false,
        steps: prev.steps + 1,
      };
    });
  };

  const cycleTarget = () => {
    sound?.playDockTick();
    setTargetIdx((prev) => (prev + 1) % SEARCH_TARGETS.length);
    setSearch(initialSearchState());
  };

  const resetSearch = () => {
    sound?.playDockTick();
    setSearch(initialSearchState());
  };

  return (
    <div
      className={`mt-3 rounded-lg border border-[var(--line)] bg-[var(--logo-well)] px-2.5 py-1.5 font-mono text-[10.5px] ${
        pulsing ? "cache-pulsing" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className={`rounded px-1 py-0.5 text-[10px] transition-colors ${
              tier === "ram"
                ? "bg-[color-mix(in_srgb,var(--accent)_16%,var(--card))] text-[var(--ink)]"
                : "text-[var(--ink-faint)]"
            }`}
          >
            RAM
          </span>
          <span
            aria-hidden="true"
            className="cache-trace relative h-[2px] w-6 overflow-hidden rounded-full bg-[var(--line)]"
          >
            <span className="cache-packet absolute inset-y-0 left-0 w-3 rounded-full bg-[var(--accent)]" />
          </span>
          <span
            className={`rounded px-1 py-0.5 text-[10px] transition-colors ${
              tier === "sqlite"
                ? "bg-[color-mix(in_srgb,var(--accent)_16%,var(--card))] text-[var(--ink)]"
                : "text-[var(--ink-faint)]"
            }`}
          >
            SQLite
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            aria-expanded={showDsa}
            aria-label="Toggle binary search DSA demo"
            onClick={() => {
              sound?.playDockTick();
              setShowDsa((prev) => !prev);
            }}
            className={`folio-btn cursor-pointer rounded border px-1.5 py-0.5 text-[10px] transition-colors ${
              showDsa
                ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,var(--card))] text-[var(--ink)]"
                : "border-[var(--line)] bg-[var(--card)] text-[var(--ink-faint)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
            }`}
          >
            DSA
          </button>
          <button
            type="button"
            onClick={probe}
            aria-label="Toggle offline cache read layer"
            className="folio-btn shrink-0 cursor-pointer rounded border border-[var(--line)] bg-[var(--card)] px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--ink-soft)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
          >
            {tier === "ram" ? "hot · offline" : "drift · persisted"}
          </button>
        </div>
      </div>

      {showDsa ? (
        <div
          aria-label="Interactive binary search visualizer"
          className="panel-reveal mt-2 border-t border-[var(--line)] pt-2"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[9.5px] text-[var(--ink-faint)]">
            <button
              type="button"
              onClick={cycleTarget}
              aria-label={`Change search target (currently ${target})`}
              className="folio-btn cursor-pointer text-[var(--ink-soft)] hover:text-[var(--accent)]"
            >
              binary search · target <strong className="text-[var(--accent)]">{target}</strong>
            </button>
            <span aria-live="polite" className="tabular-nums">
              {search.found
                ? `found [${search.mid}] · ${search.steps} steps`
                : search.steps > 0
                  ? `step ${search.steps}`
                  : "O(log n)"}
            </span>
          </div>
          <ol className="grid grid-cols-7 gap-1 text-center text-[10px] tabular-nums">
            {SEARCH_ARRAY.map((val, idx) => {
              const isMid = search.mid === idx;
              const isFound = search.found && isMid;
              const inBounds = idx >= search.low && idx <= search.high;
              const eliminated = search.steps > 0 && !isFound && !inBounds;
              return (
                <li
                  key={val}
                  className={`rounded border py-1 transition-all duration-200 ${
                    isFound
                      ? "scale-[1.04] border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_24%,var(--card))] font-medium text-[var(--ink)]"
                      : isMid
                        ? "border-[var(--pr)] bg-[color-mix(in_srgb,var(--pr)_16%,var(--card))] text-[var(--ink)]"
                        : eliminated
                          ? "border-transparent bg-transparent text-[var(--ink-faint)] opacity-35 line-through"
                          : "border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)]"
                  }`}
                >
                  {val}
                </li>
              );
            })}
          </ol>
          <div className="mt-1.5 flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={resetSearch}
              className="folio-btn cursor-pointer rounded border border-[var(--line)] bg-[var(--card)] px-1.5 py-0.5 text-[9.5px] text-[var(--ink-faint)] hover:text-[var(--ink)]"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={stepSearch}
              className="folio-btn cursor-pointer rounded border border-[color-mix(in_srgb,var(--accent)_55%,var(--line))] bg-[color-mix(in_srgb,var(--accent)_14%,var(--card))] px-2 py-0.5 text-[9.5px] text-[var(--ink)] hover:border-[var(--accent)]"
            >
              {search.found ? "Replay" : "Step"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
