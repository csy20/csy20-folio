"use client";

import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { config } from "@/config";
import {
  getContributionDomId,
  mergedContributions,
} from "@/data/contributions";
import { networkSites } from "@/data/network";
import {
  ENGINEERING_NOTE_IDS,
  projects,
  resolveNote,
  resumeUrl,
  socialLinks,
} from "@/data/siteContent";
import { SoundContext } from "@/dock/useSound";
import { useTheme } from "@/dock/useTheme";
import {
  COPY_EMAIL_FOCUS_EVENT,
  FOCUS_REPO_EVENT,
  SPEECH_TRACE_EVENT,
} from "./events";
import { goToSection } from "./navigation";

type PaletteGroup =
  | "Actions"
  | "Projects"
  | "Engineering notes"
  | "Open source"
  | "Technologies"
  | "Connected sites"
  | "Links";

type PaletteItem = {
  id: string;
  group: PaletteGroup;
  title: string;
  subtitle: string;
  keywords: string;
  run: () => void;
};

/** Compact subsequence + prefix fuzzy matcher (0 = no match). */
function fuzzyScore(query: string, target: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const hay = target.toLowerCase();
  const direct = hay.indexOf(q);
  if (direct === 0) return 120;
  if (direct > 0) return 90 - Math.min(40, direct * 0.5);

  let qi = 0;
  let score = 0;
  let prevMatch = -2;
  for (let i = 0; i < hay.length && qi < q.length; i += 1) {
    if (hay[i] === q[qi]) {
      score += i === prevMatch + 1 ? 8 : i === 0 || /[\s/_#.-]/.test(hay[i - 1] ?? "") ? 6 : 2;
      prevMatch = i;
      qi += 1;
    }
  }
  return qi === q.length ? score : 0;
}

export function CommandPalette({
  open,
  onClose,
  onOpenNote,
}: {
  open: boolean;
  onClose: () => void;
  onOpenNote: (id: (typeof ENGINEERING_NOTE_IDS)[number]) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const { theme, toggleTheme } = useTheme();
  const sound = useContext(SoundContext);

  const items = useMemo<readonly PaletteItem[]>(() => {
    const out: PaletteItem[] = [
      {
        id: "action-theme",
        group: "Actions",
        title: `Switch to ${theme === "dark" ? "light" : "dark"} theme`,
        subtitle: "Circular reveal from toggle",
        keywords: "theme dark light mode appearance color",
        run: () => {
          const next = theme === "dark" ? "light" : "dark";
          sound?.playTone?.({ kind: "theme", next });
          toggleTheme();
        },
      },
      {
        id: "action-vad",
        group: "Actions",
        title: "Run Speech Relay VAD A/B comparison",
        subtitle: "3,597 ms vs 4,708 ms (−23.6%)",
        keywords: "speech relay vad latency benchmark trace audio",
        run: () => {
          void goToSection("speech-relay", {
            flash: ["speech-relay"],
            then: () =>
              window.dispatchEvent(
                new CustomEvent(SPEECH_TRACE_EVENT, {
                  detail: { mode: "vad-race" },
                }),
              ),
          });
        },
      },
      {
        id: "action-email",
        group: "Actions",
        title: "Copy email address",
        subtitle: config.email,
        keywords: "email contact mail copy reach out hire",
        run: () => {
          void navigator.clipboard?.writeText(config.email).catch(() => {});
          void goToSection("contact", {
            then: () => window.dispatchEvent(new Event(COPY_EMAIL_FOCUS_EVENT)),
          });
        },
      },
      {
        id: "action-resume",
        group: "Actions",
        title: "Open résumé (PDF)",
        subtitle: resumeUrl,
        keywords: "resume cv pdf hire job",
        run: () => {
          window.open(resumeUrl, "_blank", "noopener,noreferrer");
        },
      },
      {
        id: "action-sound",
        group: "Actions",
        title: sound?.soundEnabled ? "Mute tactile sounds" : "Enable tactile sounds",
        subtitle: "Web Audio interface ticks",
        keywords: "sound audio mute unmute tick",
        run: () => {
          sound?.toggleSound();
        },
      },
    ];

    for (const project of projects) {
      out.push({
        id: `project-${project.slug}`,
        group: "Projects",
        title: project.title,
        subtitle: project.eyebrow,
        keywords: `${project.title} ${project.eyebrow} ${project.tags.join(" ")} ${project.metric}`,
        run: () => {
          void goToSection(project.slug, { flash: [project.slug] });
        },
      });
    }

    for (const noteId of ENGINEERING_NOTE_IDS) {
      const resolved = resolveNote(noteId);
      out.push({
        id: `note-${noteId}`,
        group: "Engineering notes",
        title: `${resolved.project.title} notes`,
        subtitle:
          resolved.kind === "case-study"
            ? resolved.study.category
            : resolved.project.eyebrow,
        keywords: `${resolved.project.title} engineering notes deep dive case study architecture ${resolved.project.tags.join(" ")}`,
        run: () => {
          onOpenNote(noteId);
        },
      });
    }

    for (const pr of mergedContributions) {
      out.push({
        id: `pr-${getContributionDomId(pr)}`,
        group: "Open source",
        title: `${pr.repository}#${pr.number}`,
        subtitle: pr.title,
        keywords: `${pr.repository} ${pr.number} ${pr.title} open source pr merged`,
        run: () => {
          const domId = getContributionDomId(pr);
          window.dispatchEvent(
            new CustomEvent(FOCUS_REPO_EVENT, {
              detail: { repository: pr.repository, source: "palette" },
            }),
          );
          window.setTimeout(() => {
            window.location.hash = `#${domId}`;
            document.getElementById(domId)?.scrollIntoView({
              behavior: "smooth",
              block: "center",
            });
          }, 80);
        },
      });
    }

    const techMap = new Map<string, string[]>();
    for (const project of projects) {
      for (const tag of project.tags) {
        const list = techMap.get(tag) ?? [];
        list.push(project.slug);
        techMap.set(tag, list);
      }
    }
    for (const [tech, slugs] of techMap) {
      out.push({
        id: `tech-${tech}`,
        group: "Technologies",
        title: tech,
        subtitle: `${slugs.length} ${slugs.length === 1 ? "project" : "projects"}`,
        keywords: `${tech} stack skill tech ${slugs.join(" ")}`,
        run: () => {
          void goToSection(slugs[0] ?? "projects", { flash: slugs });
        },
      });
    }

    for (const site of networkSites) {
      out.push({
        id: `site-${site.id}`,
        group: "Connected sites",
        title: site.name,
        subtitle: site.domain,
        keywords: `${site.name} ${site.domain} ${site.tagline} ${site.category} ring site`,
        run: () => {
          if (site.id === "csy20") void goToSection("hero");
          else window.open(site.url, "_blank", "noopener,noreferrer");
        },
      });
    }

    for (const link of socialLinks) {
      out.push({
        id: `social-${link.icon}`,
        group: "Links",
        title: link.label,
        subtitle: link.detail,
        keywords: `${link.label} ${link.icon} social profile`,
        run: () => {
          if (link.href.startsWith("mailto:")) {
            window.location.href = link.href;
          } else {
            window.open(link.href, "_blank", "noopener,noreferrer");
          }
        },
      });
    }

    return out;
  }, [onOpenNote, sound, theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) {
      // Concise curated default view before typing.
      return items.filter(
        (item) =>
          item.group === "Actions" ||
          item.group === "Projects" ||
          item.group === "Engineering notes",
      );
    }
    return items
      .map((item) => ({
        item,
        score: Math.max(
          fuzzyScore(q, item.title) * 1.4,
          fuzzyScore(q, item.subtitle),
          fuzzyScore(q, item.keywords) * 0.9,
        ),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 18)
      .map((entry) => entry.item);
  }, [items, query]);

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      lastFocusedRef.current = document.activeElement as HTMLElement | null;
      document.documentElement.setAttribute("data-palette", "open");
      if (!dialog.open) {
        if (typeof dialog.showModal === "function") {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute("open", "");
          }
        } else {
          dialog.setAttribute("open", "");
        }
      }
      window.requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      document.documentElement.removeAttribute("data-palette");
      if (dialog.open) {
        if (typeof dialog.close === "function") {
          try {
            dialog.close();
          } catch {
            dialog.removeAttribute("open");
          }
        } else {
          dialog.removeAttribute("open");
        }
      }
      lastFocusedRef.current?.focus?.();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      document.documentElement.removeAttribute("data-palette");
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-palette-idx="${safeActiveIndex}"]`,
    );
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [open, safeActiveIndex]);

  const execute = useCallback(
    (item: PaletteItem) => {
      sound?.playDockTick();
      onClose();
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => item.run(), 0);
    },
    [onClose, sound],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (event.key === "Enter") {
      const selected = filtered[safeActiveIndex];
      if (selected) {
        event.preventDefault();
        execute(selected);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setQuery("");
      setActiveIndex(0);
      onClose();
    }
  };

  const groups = useMemo(() => {
    const map = new Map<PaletteGroup, { item: PaletteItem; index: number }[]>();
    filtered.forEach((item, index) => {
      const list = map.get(item.group) ?? [];
      list.push({ item, index });
      map.set(item.group, list);
    });
    return [...map.entries()];
  }, [filtered]);

  const activeId = filtered[safeActiveIndex]
    ? `cmd-opt-${filtered[safeActiveIndex].id}`
    : undefined;

  return (
    <dialog
      ref={dialogRef}
      aria-label="Command palette"
      onClose={() => {
        setQuery("");
        setActiveIndex(0);
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          setQuery("");
          setActiveIndex(0);
          onClose();
        }
      }}
      className="folio-dialog palette-panel m-auto mt-[12vh] w-[min(34rem,calc(100vw-2rem))] overflow-hidden rounded-2xl p-0 shadow-2xl max-sm:mt-[8vh]"
    >
      <div onKeyDown={handleKeyDown} className="flex max-h-[72dvh] flex-col">
        <div className="flex items-center gap-2.5 border-b border-[var(--line)] px-4 py-3">
          <svg
            aria-hidden="true"
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            className="shrink-0 text-[var(--ink-faint)]"
          >
            <circle cx="7" cy="7" r="4.8" stroke="currentColor" strokeWidth="1.4" />
            <path d="M11 11l3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-listbox"
            aria-activedescendant={activeId}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search projects, notes, PRs, tech, actions…"
            className="w-full bg-transparent font-mono text-[13px] text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveIndex(0);
              onClose();
            }}
            aria-label="Close command palette"
            className="folio-btn shrink-0 cursor-pointer rounded border border-[var(--line)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-faint)] hover:text-[var(--ink)]"
          >
            Esc
          </button>
        </div>

        <div
          ref={listRef}
          id="command-palette-listbox"
          role="listbox"
          aria-label="Matching commands"
          className="overflow-y-auto p-2"
        >
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center font-mono text-[12px] text-[var(--ink-faint)]">
              No matches for &ldquo;{query.trim()}&rdquo;
            </p>
          ) : (
            groups.map(([groupName, entries]) => (
              <div key={groupName} className="mb-2 last:mb-0">
                <p className="px-2.5 py-1 font-mono text-[10px] tracking-[0.08em] text-[var(--ink-faint)] uppercase">
                  {groupName}
                </p>
                {entries.map(({ item, index }) => {
                  const selected = index === safeActiveIndex;
                  return (
                    <button
                      key={item.id}
                      id={`cmd-opt-${item.id}`}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      data-palette-idx={index}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => execute(item)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                        selected
                          ? "bg-[color-mix(in_srgb,var(--accent)_14%,var(--card))] text-[var(--ink)]"
                          : "text-[var(--ink-soft)] hover:text-[var(--ink)]"
                      }`}
                    >
                      <span className="min-w-0 truncate text-[13px] font-medium">
                        {item.title}
                      </span>
                      <span className="max-w-[46%] shrink-0 truncate font-mono text-[10.5px] text-[var(--ink-faint)]">
                        {item.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--logo-well)] px-4 py-2 font-mono text-[10px] text-[var(--ink-faint)]">
          <span>↑↓ navigate · ↵ run · esc close</span>
          <span>0 runtime APIs</span>
        </div>
      </div>
    </dialog>
  );
}
