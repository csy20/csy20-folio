"use client";

import type { MouseEvent, ReactNode } from "react";
import { CountUp } from "./CountUp";
import { FOCUS_REPO_EVENT, SPEECH_TRACE_EVENT } from "./events";
import {
  flashTarget,
  goToSection,
  isPlainLeftClick,
  pulseMergeDays,
} from "./navigation";

export type HeroStatsProps = {
  reductionPercent: number;
  fixedWindowMs: number;
  vadMs: number;
  merged: number;
  repositories: number;
  playCount: number;
  playSummary: string;
  playSlugs: readonly string[];
};

/* All illustrations live in a 220 x 14 box centred on the stat's top rule. */
const VIEW_W = 220;
const VIEW_H = 14;

function wavePath(endX: number, step = 1.5) {
  const points: string[] = [];
  for (let x = 0; x <= endX; x += step) {
    const envelope = Math.sin((x / VIEW_W) * Math.PI * 3) ** 2 * 0.78 + 0.22;
    const y =
      VIEW_H / 2 + Math.sin(x * 0.62) * Math.cos(x * 0.17) * 5.2 * envelope;
    points.push(`${x === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(2)}`);
  }
  return points.join(" ");
}

function StatViz({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMinYMid meet"
      className="stat-viz pointer-events-none absolute inset-x-0 -top-[7px] h-[14px] w-full overflow-visible"
    >
      {children}
    </svg>
  );
}

function StatLink({
  href,
  label,
  onActivate,
  children,
}: {
  href: string;
  label?: string;
  onActivate: () => void;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      aria-label={label}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (!isPlainLeftClick(event)) return;
        event.preventDefault();
        onActivate();
      }}
      className="stat-link page-link press group relative border-t border-[var(--line)] pt-3 transition-colors hover:border-[var(--accent)] focus-visible:border-[var(--accent)]"
    >
      {children}
    </a>
  );
}

const numberClass =
  "block font-mono text-[1.35rem] leading-none font-medium tracking-[-0.04em] tabular-nums text-[var(--ink)] transition-colors group-hover:text-[var(--accent)] group-focus-visible:text-[var(--accent)] sm:text-[1.8rem]";
const labelClass =
  "mt-1.5 block text-[12px] leading-4 font-medium text-[var(--ink-soft)] sm:text-[13px]";
const captionClass =
  "mt-1 hidden text-[12px] leading-5 text-[var(--ink-faint)] sm:block";

export function HeroStats({
  reductionPercent,
  fixedWindowMs,
  vadMs,
  merged,
  repositories,
  playCount,
  playSummary,
  playSlugs,
}: HeroStatsProps) {
  const savedMs = fixedWindowMs - vadMs;
  const vadEnd = (vadMs / fixedWindowMs) * VIEW_W;
  const fmt = (value: number) => value.toLocaleString("en-US");

  return (
    <div
      className="hero-stagger mt-8 grid grid-cols-3 gap-x-4 gap-y-5 sm:mt-10 sm:gap-x-6"
      style={{ ["--stagger" as string]: 3 }}
    >
      <StatLink
        href="#speech-relay"
        label={`${reductionPercent}% less latency. Jump to Speech Relay and run the VAD A/B comparison (${fmt(fixedWindowMs)} ms vs ${fmt(vadMs)} ms)`}
        onActivate={() =>
          void goToSection("speech-relay", {
            flash: ["speech-relay"],
            then: () =>
              window.dispatchEvent(
                new CustomEvent(SPEECH_TRACE_EVENT, {
                  detail: { mode: "vad-race" },
                }),
              ),
          })
        }
      >
        <StatViz>
          <path
            d={wavePath(VIEW_W)}
            fill="none"
            stroke="var(--ink-faint)"
            strokeOpacity="0.5"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
          <rect
            x={vadEnd}
            y="1"
            width={VIEW_W - vadEnd}
            height={VIEW_H - 2}
            rx="2"
            fill="var(--accent)"
            opacity="0.1"
          />
          <path
            d={wavePath(vadEnd)}
            pathLength={1}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="stat-draw stat-wave"
          />
          <path
            d={`M${vadEnd} 1V${VIEW_H - 1}`}
            stroke="var(--accent)"
            strokeWidth="1"
            strokeDasharray="2 2"
            vectorEffect="non-scaling-stroke"
            className="stat-pop-fade"
          />
        </StatViz>
        <strong className={numberClass}>
          <CountUp to={reductionPercent} decimals={1} />%
        </strong>
        <span className={labelClass}>less latency</span>
        <span className="mt-1 hidden text-[12px] leading-5 text-[var(--ink-faint)] sm:grid stat-swap">
          <span className="stat-swap-a">Speech Relay · VAD vs fixed windows</span>
          <span className="stat-swap-b tabular-nums text-[var(--accent)]" aria-hidden="true">
            −{fmt(savedMs)} ms · {fmt(fixedWindowMs)} → {fmt(vadMs)} ms
          </span>
        </span>
      </StatLink>

      <StatLink
        href="#open-source"
        label={`${merged} merged upstream pull requests across ${repositories} repositories. Jump to Open source and highlight merge dates`}
        onActivate={() =>
          void goToSection("open-source", {
            then: () => {
              window.dispatchEvent(
                new CustomEvent(FOCUS_REPO_EVENT, {
                  detail: { repository: null },
                }),
              );
              pulseMergeDays();
              flashTarget(document.querySelector("#open-source figure"));
            },
          })
        }
      >
        <StatViz>
          <path
            d="M0 7H30C40 7 42 2 52 2H150C160 2 162 7 172 7H220"
            pathLength={1}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="1.4"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="stat-draw stat-branch"
          />
          {[70, 100, 130].map((x, index) => (
            <circle
              key={x}
              cx={x}
              cy="2"
              r="2"
              fill="var(--page-bg)"
              stroke="var(--accent)"
              strokeWidth="1.2"
              className="stat-pop"
              style={{ ["--d" as string]: `${340 + index * 150}ms` }}
            />
          ))}
          <circle
            cx="172"
            cy="7"
            r="2.4"
            fill="var(--accent)"
            className="stat-pop"
            style={{ ["--d" as string]: "820ms" }}
          />
        </StatViz>
        <strong className={numberClass}>
          <CountUp to={merged} />
        </strong>
        <span className={labelClass}>
          <span className="sm:hidden">merged PRs</span>
          <span className="hidden sm:inline">merged upstream PRs</span>
        </span>
        <span className={captionClass}>{repositories} repositories</span>
      </StatLink>

      <StatLink
        href={`#${playSlugs[0] ?? "projects"}`}
        label={`${playCount} Google Play apps: ${playSummary}. Jump to and highlight both apps`}
        onActivate={() =>
          void goToSection(playSlugs[0] ?? "projects", {
            flash: [...playSlugs],
          })
        }
      >
        <StatViz>
          {[4, 10].map((y, index) => (
            <g key={y}>
              <path
                d={`M0 ${y}H220`}
                pathLength={1}
                fill="none"
                stroke="var(--accent)"
                strokeOpacity={index === 0 ? 0.9 : 0.55}
                strokeWidth="1.2"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stat-draw"
                style={{ ["--d" as string]: `${index * 140}ms` }}
              />
              <path
                d={`M0 ${y}H220`}
                pathLength={100}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.2"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className="stat-flow"
                style={{ ["--d" as string]: `${index * 260}ms` }}
              />
              <circle
                cx="3"
                cy={y}
                r="2"
                fill="var(--accent)"
                className="stat-pop"
                style={{ ["--d" as string]: `${index * 140}ms` }}
              />
            </g>
          ))}
        </StatViz>
        <strong className={numberClass}>
          <CountUp to={playCount} />
        </strong>
        <span className={labelClass}>Google Play apps</span>
        <span className={captionClass}>{playSummary}</span>
      </StatLink>
    </div>
  );
}
