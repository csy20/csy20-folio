"use client";

import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { config } from "@/config";
import {
  activityAriaLabel,
  activityDays,
  activityRange,
  activityStats,
  activityTotal,
  activityWeeks,
  formatActivityCaption,
  monthLabelColumns,
  weekColumns,
  type ActivityDay,
} from "@/data/activity";
import {
  getContributionDomId,
  mergedContributionsByDate,
} from "@/data/contributions";
import { SoundContext } from "@/dock/useSound";
import { CountUp } from "@/site/CountUp";
import { FOCUS_REPO_EVENT } from "@/site/events";

const cell = 10;
const gap = 2;
const pitch = cell + gap;

const levelClass = [
  "bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]",
  "bg-[color-mix(in_srgb,var(--accent)_32%,transparent)]",
  "bg-[color-mix(in_srgb,var(--accent)_55%,transparent)]",
  "bg-[color-mix(in_srgb,var(--accent)_78%,transparent)]",
  "bg-[var(--accent)]",
] as const;

const columns = weekColumns(activityWeeks);
const monthLabels = monthLabelColumns(activityWeeks);
const summary = activityAriaLabel(
  activityTotal,
  activityRange.start,
  activityRange.end,
);
const dayIndexByDate = new Map(
  activityDays.map((day, index) => [day.date, index]),
);
const defaultFocusDate = activityDays.at(-1)?.date ?? "";

export function ActivityCalendar() {
  const scroller = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const calendarBoxRef = useRef<HTMLDivElement>(null);
  const lastSoundAtRef = useRef(0);
  const sound = useContext(SoundContext);
  const [active, setActive] = useState<ActivityDay | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; top: number } | null>(null);
  const [focusedRepo, setFocusedRepo] = useState<string | null>(null);
  const [fade, setFade] = useState({ left: false, right: false });

  useEffect(() => {
    const onFocusRepo = (event: Event) => {
      const repo = (event as CustomEvent<{ repository?: string | null }>).detail
        ?.repository;
      setFocusedRepo(repo ?? null);
    };
    window.addEventListener(FOCUS_REPO_EVENT, onFocusRepo);
    return () => window.removeEventListener(FOCUS_REPO_EVENT, onFocusRepo);
  }, []);

  const updateHoverPos = useCallback((element: HTMLElement | null) => {
    const box = calendarBoxRef.current;
    if (!box || !element) {
      setHoverPos(null);
      return;
    }
    const boxRect = box.getBoundingClientRect();
    const cellRect = element.getBoundingClientRect();
    if (boxRect.width === 0) {
      setHoverPos({ x: 96, top: 0 });
      return;
    }
    const rawX = cellRect.left - boxRect.left + cellRect.width / 2;
    const x = Math.max(96, Math.min(Math.max(96, boxRect.width - 96), rawX));
    const top = cellRect.top - boxRect.top - 8;
    setHoverPos({ x, top });
  }, []);

  const playDayCue = useCallback(
    (day: ActivityDay, merged: boolean) => {
      if (!sound?.playTone) return;
      const now = performance.now();
      if (now - lastSoundAtRef.current < 38) return;
      lastSoundAtRef.current = now;
      sound.playTone({ kind: "calendar", level: day.level, merged });
    },
    [sound],
  );

  const syncFade = useCallback(() => {
    const element = scroller.current;
    if (!element) return;
    setFade({
      left: element.scrollLeft > 2,
      right: element.scrollLeft + element.clientWidth < element.scrollWidth - 2,
    });
  }, []);

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    element.scrollLeft = element.scrollWidth;
    syncFade();
  }, [syncFade]);

  const focusedDate = active?.date ?? defaultFocusDate;

  const handleGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      const currentDay = activityDays.find((day) => day.date === focusedDate);
      const firstPr = currentDay
        ? mergedContributionsByDate.get(currentDay.date)?.[0]
        : undefined;
      if (firstPr) {
        event.preventDefault();
        window.location.hash = `#${getContributionDomId(firstPr)}`;
      }
      return;
    }

    let delta = 0;
    if (event.key === "ArrowLeft") delta = -7;
    else if (event.key === "ArrowRight") delta = 7;
    else if (event.key === "ArrowUp") delta = -1;
    else if (event.key === "ArrowDown") delta = 1;
    else if (event.key === "Home") delta = -activityDays.length;
    else if (event.key === "End") delta = activityDays.length;
    else if (event.key === "Escape") {
      setActive(null);
      setHoverPos(null);
      return;
    } else {
      return;
    }

    event.preventDefault();
    const currentIndex =
      dayIndexByDate.get(focusedDate) ?? activityDays.length - 1;
    const nextIndex = Math.max(
      0,
      Math.min(activityDays.length - 1, currentIndex + delta),
    );
    const nextDay = activityDays[nextIndex];
    if (!nextDay) return;

    const merged = Boolean(mergedContributionsByDate.get(nextDay.date)?.length);
    setActive(nextDay);
    playDayCue(nextDay, merged);
    const target = gridRef.current?.querySelector<HTMLElement>(
      `[data-date="${nextDay.date}"]`,
    );
    target?.focus();
    if (merged) updateHoverPos(target ?? null);
    else setHoverPos(null);
  };

  const activeMergedPrs = active
    ? mergedContributionsByDate.get(active.date) ?? null
    : null;

  return (
    <figure className="mt-8">
      <a
        href={`https://github.com/${config.githubUsername}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${activityTotal} contributions in the last year`}
        className="page-link inline-flex flex-wrap items-baseline gap-x-1.5 text-[15px]"
      >
        <span className="font-medium text-[var(--ink)]">
          <CountUp to={activityTotal} />
        </span>
        <span className="text-[var(--ink-soft)]">contributions in the last year</span>
      </a>

      <div className="mt-3 flex gap-2">
        <div className="w-7 shrink-0" aria-hidden="true">
          <div className="h-4" />
          <div
            className="grid gap-[2px] text-right font-mono text-[11px] leading-[10px] text-[var(--ink-faint)]"
            style={{ gridTemplateRows: `repeat(7, ${cell}px)` }}
          >
            <span />
            <span>Mon</span>
            <span />
            <span>Wed</span>
            <span />
            <span>Fri</span>
            <span />
          </div>
        </div>

        <div ref={calendarBoxRef} className="relative min-w-0 flex-1">
          {active && activeMergedPrs?.length && hoverPos ? (
            <div
              aria-hidden="true"
              className="cal-popover pointer-events-none absolute z-30 w-56 rounded-lg border border-[color-mix(in_srgb,var(--pr)_50%,var(--line))] bg-[var(--page-bg)] px-2.5 py-2 font-mono text-[10.5px] shadow-lg"
              style={{
                left: hoverPos.x,
                top: hoverPos.top,
                transform: "translate(-50%, -100%)",
              }}
            >
              <div className="flex items-center justify-between gap-2 text-[9.5px] text-[var(--pr)]">
                <span>
                  {activeMergedPrs.length === 1
                    ? "merged PR"
                    : `${activeMergedPrs.length} merged PRs`}
                </span>
                <span className="text-[var(--ink-faint)]">Jump ↓</span>
              </div>
              {activeMergedPrs.slice(0, 3).map((pr) => (
                <div key={pr.url} className="mt-1 border-t border-[var(--line)] pt-1 first:border-t-0 first:pt-0">
                  <p className="truncate text-[10.5px] text-[var(--ink)]">
                    {pr.repository}#{pr.number}
                  </p>
                  <p className="mt-0.5 line-clamp-1 font-sans text-[11px] leading-4 text-[var(--ink-soft)]">
                    {pr.title}
                  </p>
                </div>
              ))}
              {activeMergedPrs.length > 3 ? (
                <p className="mt-1 text-[9.5px] text-[var(--ink-faint)]">
                  +{activeMergedPrs.length - 3} more on this day
                </p>
              ) : null}
            </div>
          ) : null}
          <div ref={scroller} className="overflow-x-auto" onScroll={syncFade}>
            <div className="w-max">
              <div className="relative h-4" aria-hidden="true">
                {monthLabels.map((label) => (
                  <span
                    key={`${label.label}-${label.column}`}
                    className="absolute top-0 font-mono text-[11px] leading-4 whitespace-nowrap text-[var(--ink-faint)]"
                    style={{ left: label.column * pitch }}
                  >
                    {label.label}
                  </span>
                ))}
              </div>
              <div
                ref={gridRef}
                role="group"
                aria-label={summary}
                className="grid gap-[2px]"
                style={{
                  gridTemplateRows: `repeat(7, ${cell}px)`,
                  gridAutoColumns: `${cell}px`,
                  gridAutoFlow: "column",
                }}
                onMouseLeave={() => {
                  setActive(null);
                  setHoverPos(null);
                }}
                onKeyDown={handleGridKeyDown}
              >
                {columns.flatMap((slots, column) =>
                  slots.map((day, row) => {
                    if (!day) return <span key={`empty-${column}-${row}`} />;
                    const mergedOnDay = mergedContributionsByDate.get(day.date);
                    const hasMergedPr = Boolean(mergedOnDay?.length);
                    const matchesFocusedRepo = focusedRepo
                      ? Boolean(
                          mergedOnDay?.some(
                            (record) => record.repository === focusedRepo,
                          ),
                        )
                      : false;
                    const dimmedByFilter = focusedRepo !== null && !matchesFocusedRepo;
                    const prSummary = mergedOnDay
                      ?.map((record) => `${record.repository}#${record.number}`)
                      .join(", ");
                    return (
                      <span
                        key={day.date}
                        data-date={day.date}
                        data-merged-pr={hasMergedPr ? "true" : undefined}
                        data-repo-match={matchesFocusedRepo ? "true" : undefined}
                        tabIndex={day.date === focusedDate ? 0 : -1}
                        aria-label={
                          prSummary
                            ? `${formatActivityCaption(day)} — merged ${prSummary}`
                            : formatActivityCaption(day)
                        }
                        className={`activity-cell rounded-[2px] outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${levelClass[day.level]} ${
                          hasMergedPr
                            ? "cursor-pointer ring-1 ring-[var(--pr)] ring-inset"
                            : ""
                        } ${
                          matchesFocusedRepo
                            ? "scale-[1.18] ring-[1.5px] ring-[var(--pr)] shadow-[0_0_0_2px_color-mix(in_srgb,var(--pr)_30%,transparent)]"
                            : dimmedByFilter
                              ? "opacity-25"
                              : ""
                        }`}
                        style={{ "--col": column } as CSSProperties}
                        onMouseEnter={(event) => {
                          setActive(day);
                          playDayCue(day, hasMergedPr);
                          if (hasMergedPr) updateHoverPos(event.currentTarget);
                          else setHoverPos(null);
                        }}
                        onPointerEnter={(event) => {
                          setActive(day);
                          if (hasMergedPr) updateHoverPos(event.currentTarget);
                          else setHoverPos(null);
                          if (event.pointerType !== "touch") {
                            playDayCue(day, hasMergedPr);
                          }
                        }}
                        onPointerDown={(event) => {
                          setActive(day);
                          if (hasMergedPr) updateHoverPos(event.currentTarget);
                          else setHoverPos(null);
                        }}
                        onFocus={(event) => {
                          setActive(day);
                          if (hasMergedPr) updateHoverPos(event.currentTarget);
                          else setHoverPos(null);
                        }}
                        onClick={() => {
                          const firstPr = mergedOnDay?.[0];
                          if (!firstPr) return;
                          window.location.hash = `#${getContributionDomId(firstPr)}`;
                        }}
                      />
                    );
                  }),
                )}
              </div>
            </div>
          </div>
          {fade.left ? (
            <div className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-[var(--page-bg)] to-transparent" />
          ) : null}
          {fade.right ? (
            <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[var(--page-bg)] to-transparent" />
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex items-start justify-between gap-4 text-[12px]">
        <p
          aria-live="polite"
          className="min-h-5 text-[13px] leading-5 text-[var(--ink-soft)]"
        >
          {active ? (
            <>
              {formatActivityCaption(active)}
              {mergedContributionsByDate.get(active.date)?.length ? (
                <span className="ml-1.5 font-mono text-[11.5px] text-[var(--pr)]">
                  · merged{" "}
                  {mergedContributionsByDate
                    .get(active.date)!
                    .map((record) => `${record.repository}#${record.number}`)
                    .join(", ")}
                </span>
              ) : null}
            </>
          ) : (
            <>
              <span>Each square is a day.</span>{" "}
              <span className="font-mono text-[11.5px] text-[var(--ink-faint)]">
                {focusedRepo ? (
                  <span className="text-[var(--pr)]">
                    · highlighted: {focusedRepo}
                  </span>
                ) : (
                  <>
                    · {activityStats.activeDays} active days ·{" "}
                    {activityStats.longestStreakDays}d streak · peak{" "}
                    {activityStats.maxDay.count}
                  </>
                )}
              </span>
            </>
          )}
        </p>
        <div
          className="flex shrink-0 items-center gap-1 text-[var(--ink-faint)]"
          aria-hidden="true"
        >
          <span>Less</span>
          {levelClass.map((tone) => (
            <span
              key={tone}
              className={`rounded-[2px] ${tone}`}
              style={{ width: cell, height: cell }}
            />
          ))}
          <span className="ml-0.5">More</span>
        </div>
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[13px] leading-5 text-[var(--ink-faint)]">
        <span
          aria-hidden="true"
          className="inline-block size-2.5 shrink-0 rounded-[2px] ring-1 ring-[var(--pr)] ring-inset"
        />
        <span>
          Days on GitHub. Outlined days mark upstream merges; click one to jump
          to the pull request below.
        </span>
      </p>
    </figure>
  );
}
