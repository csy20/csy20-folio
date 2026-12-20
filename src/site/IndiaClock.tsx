"use client";

import { useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SoundContext } from "@/dock/useSound";

const timeZone = "Asia/Kolkata";
const IST_OFFSET_MINUTES = 330; // UTC+5:30

const formatter = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone,
});

type ClockFace = {
  key: string;
  hh: string;
  mm: string;
  ss: string;
  hours: number;
  minutes: number;
  hourAngle: number;
  minuteAngle: number;
  secondAngle: number;
  dateTime: string;
};

const emptyFace: ClockFace = {
  key: "",
  hh: "--",
  mm: "--",
  ss: "--",
  hours: 0,
  minutes: 0,
  hourAngle: 0,
  minuteAngle: 0,
  secondAngle: 0,
  dateTime: "",
};

let face = emptyFace;

function hand(degrees: number, length: number) {
  const rad = (degrees * Math.PI) / 180;
  return {
    x2: 16 + Math.sin(rad) * length,
    y2: 16 - Math.cos(rad) * length,
  };
}

function readFace(): ClockFace {
  const now = new Date();
  const parts = formatter.formatToParts(now);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "00";
  const hh = pick("hour");
  const mm = pick("minute");
  const ss = pick("second");
  const key = `${hh}:${mm}:${ss}`;
  if (face.key === key) return face;
  const hours = Number(hh);
  const minutes = Number(mm);
  const seconds = Number(ss);
  face = {
    key,
    hh,
    mm,
    ss,
    hours,
    minutes,
    hourAngle: ((hours % 12) + minutes / 60) * 30,
    minuteAngle: (minutes + seconds / 60) * 6,
    // Epoch-based so the angle only ever grows; it never snaps back at 60s.
    secondAngle: Math.floor(now.getTime() / 1000) * 6,
    dateTime: `${hh}:${mm}:${ss}`,
  };
  return face;
}

function subscribe(onChange: () => void) {
  const id = window.setInterval(onChange, 200);
  return () => window.clearInterval(id);
}

function subscribeMounted() {
  return () => {};
}

function getDayPhase(hours: number): { label: string; isDay: boolean } {
  if (hours >= 6 && hours < 12) return { label: "Morning · Bhilai", isDay: true };
  if (hours >= 12 && hours < 17) return { label: "Afternoon · Bhilai", isDay: true };
  if (hours >= 17 && hours < 21) return { label: "Evening · Bhilai", isDay: true };
  return { label: "Late night · Bhilai", isDay: false };
}

function formatHourMin(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function dayOffsetLabel(totalMinutes: number): string {
  if (totalMinutes >= 1440) return "+1d";
  if (totalMinutes < 0) return "−1d";
  return "";
}

function computeOverlapSegments(visitorCore: BarSegment[]): BarSegment[] {
  const istStart = 37.5; // 09:00 / 24:00
  const istEnd = 37.5 + 41.67; // 19:00 / 24:00
  const out: BarSegment[] = [];
  for (const seg of visitorCore) {
    const start = Math.max(istStart, seg.leftPct);
    const end = Math.min(istEnd, seg.leftPct + seg.widthPct);
    if (end > start) {
      out.push({ leftPct: start, widthPct: end - start });
    }
  }
  return out;
}

type ZonePreset = {
  id: string;
  label: string;
  timeZone: string | null; // null = visitor local timezone
};

const ZONE_PRESETS: readonly ZonePreset[] = [
  { id: "local", label: "Local", timeZone: null },
  { id: "sf", label: "SF", timeZone: "America/Los_Angeles" },
  { id: "nyc", label: "NYC", timeZone: "America/New_York" },
  { id: "lon", label: "LON", timeZone: "Europe/London" },
  { id: "blr", label: "BLR", timeZone: "Asia/Kolkata" },
  { id: "tyo", label: "TYO", timeZone: "Asia/Tokyo" },
];

function getUtcOffsetMinutes(targetZone: string | null): number {
  if (!targetZone) return -new Date().getTimezoneOffset();
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: targetZone,
      timeZoneName: "shortOffset",
    }).formatToParts(new Date());
    const raw = parts.find((part) => part.type === "timeZoneName")?.value ?? "";
    if (raw === "GMT" || raw === "UTC") return 0;
    const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(raw);
    if (!match) return -new Date().getTimezoneOffset();
    const sign = match[1] === "-" ? -1 : 1;
    return sign * (Number(match[2]) * 60 + Number(match[3] ?? 0));
  } catch {
    return -new Date().getTimezoneOffset();
  }
}

function getZoneShortLabel(preset: ZonePreset): string {
  if (!preset.timeZone) return getLocalZoneLabel();
  return preset.label;
}

function getTimezoneDelta(visitorOffsetFromUtcMinutes: number, targetLabel = "you") {
  // visitorOffsetFromUtcMinutes = offset from UTC in minutes
  const deltaMin = IST_OFFSET_MINUTES - visitorOffsetFromUtcMinutes;
  if (deltaMin === 0) return { label: `Same timezone as ${targetLabel}`, deltaMin };
  const absH = Math.abs(deltaMin) / 60;
  const formatted = Number.isInteger(absH) ? `${absH}h` : `${absH.toFixed(1)}h`;
  return {
    label:
      deltaMin > 0
        ? `Bhilai is ${formatted} ahead of ${targetLabel}`
        : `Bhilai is ${formatted} behind ${targetLabel}`,
    deltaMin,
  };
}

export function IndiaClock() {
  const mounted = useSyncExternalStore(subscribeMounted, () => true, () => false);
  if (!mounted) {
    return (
      <span
        className="inline-block h-6 w-[4.1rem] sm:h-8 sm:w-[7rem]"
        aria-hidden="true"
      />
    );
  }
  return <RunningClock />;
}

const DIAL_RADIUS = 14.25;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;
const DIAL_TICKS = Array.from({ length: 12 }, (_, index) => {
  const angle = (index * 30 * Math.PI) / 180;
  const isCardinal = index % 3 === 0;
  const inner = isCardinal ? 11.4 : 12.6;
  const outer = 13.7;
  return {
    index,
    isCardinal,
    x1: 16 + Math.sin(angle) * inner,
    y1: 16 - Math.cos(angle) * inner,
    x2: 16 + Math.sin(angle) * outer,
    y2: 16 - Math.cos(angle) * outer,
  };
});

type BarSegment = { leftPct: number; widthPct: number };

function buildWrappedSegments(startMin: number, durationMin: number): BarSegment[] {
  const start = ((startMin % 1440) + 1440) % 1440;
  const firstLen = Math.min(durationMin, 1440 - start);
  const segments: BarSegment[] = [
    { leftPct: (start / 1440) * 100, widthPct: (firstLen / 1440) * 100 },
  ];
  const remainder = durationMin - firstLen;
  if (remainder > 0) {
    segments.push({ leftPct: 0, widthPct: (remainder / 1440) * 100 });
  }
  return segments;
}

function getLocalZoneLabel(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZoneName: "short",
    }).formatToParts(new Date());
    return parts.find((part) => part.type === "timeZoneName")?.value ?? "Local";
  } catch {
    return "Local";
  }
}

function PhaseIcon({ isDay }: { isDay: boolean }) {
  if (isDay) {
    return (
      <svg
        aria-hidden="true"
        width="12"
        height="12"
        viewBox="0 0 16 16"
        fill="none"
        className="shrink-0 text-[var(--accent)]"
      >
        <circle cx="8" cy="8" r="3" fill="currentColor" />
        <path
          d="M8 1.5v1.8M8 12.7v1.8M1.5 8h1.8M12.7 8h1.8M3.4 3.4l1.3 1.3M11.3 11.3l1.3 1.3M12.6 3.4l-1.3 1.3M4.7 11.3l-1.3 1.3"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      className="shrink-0 text-[var(--pr)]"
    >
      <path
        d="M12.8 10.4A5.4 5.4 0 0 1 5.6 3.2a5.5 5.5 0 1 0 7.2 7.2Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        fill="color-mix(in srgb, var(--pr) 22%, transparent)"
      />
    </svg>
  );
}

function RunningClock() {
  const time = useSyncExternalStore(subscribe, readFace, () => emptyFace);
  const sound = useContext(SoundContext);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [presetId, setPresetId] = useState<string>("local");
  const [scrubMin, setScrubMin] = useState<number | null>(null);
  const [copiedTime, setCopiedTime] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number>(0);
  const copyTimerRef = useRef<number>(0);

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = 0;
    }
  };

  useEffect(() => {
    return () => {
      clearCloseTimer();
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        clearCloseTimer();
        setPinned(false);
        setOpen(false);
        setScrubMin(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        clearCloseTimer();
        setPinned(false);
        setOpen(false);
        setScrubMin(null);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const hour = hand(time.hourAngle, 5.8);
  const minute = hand(time.minuteAngle, 8.8);
  const phase = getDayPhase(time.hours);

  // Selected timezone comparison (defaults to visitor local vs IST = UTC+5:30).
  const activePreset =
    ZONE_PRESETS.find((preset) => preset.id === presetId) ?? ZONE_PRESETS[0];
  const targetUtcOffsetMin = getUtcOffsetMinutes(activePreset.timeZone);
  const localZone = getZoneShortLabel(activePreset);
  const delta = getTimezoneDelta(
    targetUtcOffsetMin,
    activePreset.timeZone ? activePreset.label : "you",
  );

  // Chitresh's core overlap window: 09:00 - 19:00 IST (540..1140).
  const nowIstMin = time.hours * 60 + time.minutes;
  const inCoreHours = nowIstMin >= 540 && nowIstMin < 1140;
  const localWorkStart = 9 * 60 - delta.deltaMin;
  const localWorkEnd = 19 * 60 - delta.deltaMin;
  const nowIstPct = (nowIstMin / 1440) * 100;

  // Solar arc along the bezel represents daylight progress (06:00 -> 18:00 IST).
  const solarProgress = Math.max(0, Math.min(1, (nowIstMin - 360) / 720));
  const solarDash = DIAL_CIRCUMFERENCE * solarProgress;

  // Visitor's own typical 09:00-19:00 mapped onto the IST 24h axis.
  const visitorCoreInIstStart = 9 * 60 + delta.deltaMin;
  const visitorCoreSegments = buildWrappedSegments(visitorCoreInIstStart, 600);
  const overlapSegments = computeOverlapSegments(visitorCoreSegments);

  // Scrubber preview (defaults to current time).
  const activeMin = scrubMin ?? nowIstMin;
  const activePct = (activeMin / 1440) * 100;
  const activeLocalMin = activeMin - delta.deltaMin;
  const localDayShift = dayOffsetLabel(activeLocalMin);
  const activeInIstCore = activeMin >= 540 && activeMin < 1140;
  const normalizedLocal = ((activeLocalMin % 1440) + 1440) % 1440;
  const activeInLocalCore = normalizedLocal >= 540 && normalizedLocal < 1140;
  const activeInCore = activeInIstCore;
  const activeMutualOverlap = activeInIstCore && activeInLocalCore;

  const copyMeetingTime = async () => {
    sound?.playDockTick();
    const text = `${formatHourMin(activeMin)} IST / ${formatHourMin(activeLocalMin)}${localDayShift ? ` (${localDayShift})` : ""} ${localZone}`;
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedTime(true);
      sound?.playTone?.({ kind: "fresh" });
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedTime(false), 1600);
    } catch {
      // Clipboard may be unavailable.
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative shrink-0"
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        clearCloseTimer();
        setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "mouse" || pinned) return;
        clearCloseTimer();
        closeTimerRef.current = window.setTimeout(() => {
          closeTimerRef.current = 0;
          setOpen(false);
          setScrubMin(null);
        }, 160);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label="Inspect IST timezone overlap"
        onClick={() => {
          sound?.playDockTick();
          clearCloseTimer();
          if (open && pinned) {
            setPinned(false);
            setOpen(false);
            setScrubMin(null);
          } else {
            setPinned(true);
            setOpen(true);
          }
        }}
        className="folio-btn group/clock inline-flex cursor-pointer items-center rounded-lg px-1 py-0.5 transition-colors hover:bg-[var(--card)]"
      >
        <time
          dateTime={time.dateTime || undefined}
          className="inline-flex shrink-0 items-center gap-1.5 text-[var(--ink)] sm:gap-2"
          aria-label={`${time.hh}:${time.mm} India Standard Time`}
        >
          <svg
            width="32"
            height="32"
            viewBox="0 0 32 32"
            aria-hidden="true"
            className="h-6 w-6 shrink-0 max-[359px]:hidden sm:h-8 sm:w-8"
          >
            <circle
              cx="16"
              cy="16"
              r={DIAL_RADIUS}
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.16"
              strokeWidth="1"
              className="transition-colors duration-200 group-hover/clock:stroke-[var(--accent)]"
            />
            {phase.isDay && solarProgress > 0 ? (
              <circle
                cx="16"
                cy="16"
                r={DIAL_RADIUS}
                fill="none"
                stroke="var(--accent)"
                strokeOpacity="0.65"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeDasharray={`${solarDash} ${DIAL_CIRCUMFERENCE}`}
                transform="rotate(-90 16 16)"
                className="transition-[stroke-dasharray] duration-500 motion-reduce:transition-none"
              />
            ) : null}
            {DIAL_TICKS.map((tick) => (
              <line
                key={tick.index}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                stroke="currentColor"
                strokeOpacity={tick.isCardinal ? "0.42" : "0.18"}
                strokeWidth={tick.isCardinal ? "1" : "0.75"}
                strokeLinecap="round"
              />
            ))}
            <line
              x1="16"
              y1="16"
              x2={hour.x2}
              y2={hour.y2}
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <line
              x1="16"
              y1="16"
              x2={minute.x2}
              y2={minute.y2}
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
            <g
              className="clock-second"
              style={{
                transform: `rotate(${time.secondAngle}deg)`,
                transformOrigin: "16px 16px",
              }}
            >
              <line
                x1="16"
                y1="16"
                x2="16"
                y2="4.8"
                stroke="var(--accent)"
                strokeWidth="0.95"
                strokeLinecap="round"
              />
            </g>
            <circle cx="16" cy="16" r="1.25" fill="currentColor" />
          </svg>
          <span className="flex flex-col items-start">
            <span className="font-mono text-[12px] leading-none tabular-nums tracking-[0.04em] sm:text-[13px]">
              <span className="inline-block overflow-hidden align-top">
                <span key={`h-${time.hh}`} className="clock-digit-roll">
                  {time.hh}
                </span>
              </span>
              <span className="clock-colon">:</span>
              <span className="inline-block overflow-hidden align-top">
                <span key={`m-${time.mm}`} className="clock-digit-roll">
                  {time.mm}
                </span>
              </span>
              <span className="hidden text-[var(--ink-faint)] sm:inline">
                <span className="clock-colon">:</span>
                <span className="inline-block overflow-hidden align-top">
                  <span key={`s-${time.ss}`} className="clock-digit-roll">
                    {time.ss}
                  </span>
                </span>
              </span>
            </span>
            <span className="mt-1 hidden items-center gap-1.5 text-[9px] leading-none tracking-[0.18em] text-[var(--ink-faint)] sm:flex">
              <span
                className={`relative h-1.5 w-1.5 rounded-full ${
                  inCoreHours
                    ? "status-dot-pulse bg-[var(--accent)]"
                    : "bg-[var(--ink-faint)] opacity-60"
                }`}
                aria-hidden="true"
              />
              IST · BHILAI
            </span>
          </span>
        </time>
      </button>

      {open ? (
        <div
          role="region"
          aria-label="IST timezone overlap"
          className="absolute top-full right-0 z-50 pt-2.5"
        >
          <div className="tz-popover w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[var(--line)] bg-[var(--page-bg)] p-3.5 font-mono text-[11px] shadow-xl">
          <div className="flex items-center justify-between gap-2 text-[var(--ink)]">
            <span className="inline-flex items-center gap-1.5">
              <PhaseIcon isDay={phase.isDay} />
              <span>{phase.label}</span>
            </span>
            <span className="tabular-nums text-[var(--accent)]">
              UTC+5:30
            </span>
          </div>

          <p className="mt-1.5 text-[10.5px] text-[var(--ink-soft)]">
            {delta.label}
          </p>

          <div
            role="group"
            aria-label="Compare timezone presets"
            className="mt-2.5 flex flex-wrap gap-1"
          >
            {ZONE_PRESETS.map((preset) => {
              const active = preset.id === activePreset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    sound?.playDockTick();
                    setPresetId(preset.id);
                  }}
                  className={`folio-btn cursor-pointer rounded-md border px-1.5 py-0.5 text-[9.5px] transition-colors ${
                    active
                      ? "border-[color-mix(in_srgb,var(--pr)_55%,var(--line))] bg-[color-mix(in_srgb,var(--pr)_14%,var(--card))] text-[var(--ink)]"
                      : "border-[var(--line)] bg-[var(--card)] text-[var(--ink-faint)] hover:text-[var(--ink)]"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div
            className="mt-3 select-none"
            onPointerLeave={() => setScrubMin(null)}
          >
            <div className="mb-1 flex items-center justify-between text-[10px] text-[var(--ink-faint)]">
              <span>00:00</span>
              <span>Core 09–19h</span>
              <span>24:00</span>
            </div>

            <div className="relative space-y-2 rounded-md py-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-[var(--page-bg)]">
              <div>
                <div className="mb-0.5 flex items-center justify-between text-[9.5px] text-[var(--ink-faint)]">
                  <span>Bhilai (IST)</span>
                  <span className="tabular-nums text-[var(--ink-soft)]">
                    {formatHourMin(activeMin)}
                  </span>
                </div>
                <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--logo-well)]">
                  <div
                    className="absolute inset-y-0 rounded-full bg-[color-mix(in_srgb,var(--accent)_45%,transparent)]"
                    style={{ left: "37.5%", width: "41.67%" }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 w-[2px] bg-[var(--accent)]"
                    style={{ left: `${nowIstPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-0.5 flex items-center justify-between text-[9.5px] text-[var(--ink-faint)]">
                  <span>Your clock ({localZone})</span>
                  <span className="tabular-nums text-[var(--ink-soft)]">
                    {formatHourMin(activeLocalMin)}
                    {localDayShift ? (
                      <span className="ml-1 text-[8.5px] text-[var(--pr)]">
                        {localDayShift}
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--logo-well)]">
                  {visitorCoreSegments.map((seg, idx) => (
                    <div
                      key={idx}
                      className="absolute inset-y-0 rounded-full bg-[color-mix(in_srgb,var(--pr)_38%,transparent)] transition-[left,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                      style={{ left: `${seg.leftPct}%`, width: `${seg.widthPct}%` }}
                    />
                  ))}
                  {overlapSegments.map((seg, idx) => (
                    <div
                      key={`ov-${idx}`}
                      title="Mutual 09:00–19:00 overlap window"
                      className="absolute inset-y-0 rounded-full bg-[color-mix(in_srgb,var(--accent)_52%,var(--pr)_30%)] opacity-85"
                      style={{ left: `${seg.leftPct}%`, width: `${seg.widthPct}%` }}
                    />
                  ))}
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 w-[2px] bg-[var(--accent)]"
                    style={{ left: `${nowIstPct}%` }}
                  />
                </div>
              </div>

              {scrubMin !== null ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 w-px border-l border-dashed border-[var(--ink)] opacity-70"
                  style={{ left: `${activePct}%` }}
                />
              ) : null}

              <input
                type="range"
                min={0}
                max={1410}
                step={30}
                value={Math.round(activeMin / 30) * 30}
                aria-label="Scrub 24-hour timezone overlap"
                onChange={(event) => setScrubMin(Number(event.target.value))}
                onPointerMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  if (rect.width === 0) return;
                  const ratio = Math.max(
                    0,
                    Math.min(1, (event.clientX - rect.left) / rect.width),
                  );
                  setScrubMin(Math.round((ratio * 1410) / 30) * 30);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape") return;
                  if (event.key === "Home" || event.key === "End") {
                    event.stopPropagation();
                  }
                }}
                className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
              />
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-[var(--ink-faint)]">
              <span>
                In your clock:{" "}
                <span className="text-[var(--ink)] tabular-nums">
                  {formatHourMin(localWorkStart)}–{formatHourMin(localWorkEnd)}
                </span>
              </span>
              <span
                className={`rounded border px-1.5 py-0.5 text-[9.5px] ${
                  activeMutualOverlap || (scrubMin === null && inCoreHours)
                    ? "border-[color-mix(in_srgb,var(--accent)_45%,var(--line))] text-[var(--accent)]"
                    : activeInCore
                      ? "border-[color-mix(in_srgb,var(--pr)_45%,var(--line))] text-[var(--pr)]"
                      : "border-[var(--line)] text-[var(--ink-faint)]"
                }`}
              >
                {scrubMin === null
                  ? inCoreHours
                    ? "online window"
                    : "off hours"
                  : activeInCore
                    ? "overlap"
                    : "off hours"}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--line)] pt-2">
              <span className="text-[9.5px] text-[var(--ink-faint)]">
                {activeMutualOverlap
                  ? "Mutual 09–19h slot"
                  : activeInCore
                    ? "Bhilai core · outside local 09–19h"
                    : "Slide to propose a time"}
              </span>
              <button
                type="button"
                onClick={copyMeetingTime}
                aria-label="Copy proposed meeting time"
                className={`folio-btn inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[9.5px] transition-colors ${
                  copiedTime
                    ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,var(--card))] text-[var(--ink)]"
                    : "border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
                }`}
              >
                {copiedTime ? "Copied" : "Copy slot"}
              </button>
              <span role="status" aria-live="polite" className="sr-only">
                {copiedTime ? "Proposed meeting time copied." : ""}
              </span>
            </div>
          </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
