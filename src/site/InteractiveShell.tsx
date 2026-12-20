"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type HTMLAttributes,
  type PointerEvent,
  type ReactNode,
} from "react";
import { SocialDock } from "@/dock/SocialDock";
import { SoundToggle } from "@/dock/SoundToggle";
import { SoundContext } from "@/dock/useSound";
import {
  CaseStudyDialog,
  parseNoteHash,
  type EngineeringNoteId,
} from "./CaseStudyDialog";
import { Opening, useHasSeenOpening } from "./Opening";
import { PageTelemetry } from "./PageTelemetry";
import { XRayToggle } from "./XRayMode";
import { flushSync } from "react-dom";
import { COPY_EMAIL_FOCUS_EVENT, OPEN_PALETTE_EVENT } from "./events";
import {
  runViewTransition,
  subscribeNoop,
  useHydrated,
  usePrefersReducedMotion,
} from "./motion";
import { flashTarget, goToSection, isPlainLeftClick } from "./navigation";

const CommandPalette = dynamic(
  () => import("./CommandPalette").then((mod) => mod.CommandPalette),
  { ssr: false },
);

export const noteHashEvent = "csy20-note-hash";

function subscribeToNoteHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener(noteHashEvent, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener(noteHashEvent, onChange);
  };
}

function readNoteHash(): EngineeringNoteId | null {
  return parseNoteHash(window.location.hash);
}

export function openEngineeringNote(id: EngineeringNoteId) {
  const apply = () => {
    window.history.replaceState(null, "", `#notes-${id}`);
    window.dispatchEvent(new Event(noteHashEvent));
  };
  if (typeof document !== "undefined" && !document.documentElement.hasAttribute("data-note-open")) {
    runViewTransition(() => {
      flushSync(apply);
    });
    return;
  }
  apply();
}

function canUseClipboard(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.clipboard?.writeText === "function"
  );
}

export function MagneticLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const reduced = usePrefersReducedMotion();
  const ref = useRef<HTMLAnchorElement>(null);

  const handlePointerMove = (event: PointerEvent<HTMLAnchorElement>) => {
    if (reduced || event.pointerType !== "mouse") return;
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    node.style.transform = `translate3d(${(nx * 7).toFixed(1)}px, ${(ny * 5).toFixed(1)}px, 0)`;
  };

  const handlePointerLeave = () => {
    const node = ref.current;
    if (node) node.style.transform = "";
  };

  return (
    <a
      ref={ref}
      href={href}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`magnetic-link ${className ?? ""}`}
    >
      {children}
    </a>
  );
}

export function CopyEmailButton({ email }: { email: string }) {
  const supported = useSyncExternalStore(
    subscribeNoop,
    canUseClipboard,
    () => false,
  );
  const [copied, setCopied] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number>(0);
  const sound = useContext(SoundContext);

  useEffect(() => {
    const onFocusEmail = () => {
      const btn = buttonRef.current;
      if (!btn) return;
      btn.focus({ preventScroll: true });
      flashTarget(btn, 1400);
    };
    window.addEventListener(COPY_EMAIL_FOCUS_EVENT, onFocusEmail);
    return () => {
      window.removeEventListener(COPY_EMAIL_FOCUS_EVENT, onFocusEmail);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!supported) return null;

  const handleCopy = async () => {
    sound?.playDockTick();
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      sound?.playTone?.({ kind: "fresh" });
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1700);
    } catch {
      // Clipboard write may fail if permission is denied.
    }
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleCopy}
      aria-label={copied ? "Email address copied" : "Copy email address"}
      className={`folio-btn relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors ${
        copied
          ? "copy-ripple border-[color-mix(in_srgb,var(--accent)_65%,var(--line))] bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] text-[var(--ink)]"
          : "border-[var(--line)] bg-[var(--card)] text-[var(--ink-soft)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
      }`}
    >
      <span aria-hidden="true" className="relative inline-flex h-3 w-3 items-center justify-center">
        <svg
          width="12"
          height="12"
          viewBox="0 0 14 14"
          fill="none"
          className={`absolute inset-0 transition-[opacity,transform] duration-200 ease-[var(--ease-out)] ${
            copied ? "scale-75 opacity-0" : "scale-100 opacity-75"
          }`}
        >
          <rect
            x="4.5"
            y="4.5"
            width="7.5"
            height="7.5"
            rx="1.5"
            stroke="currentColor"
            strokeWidth="1.3"
          />
          <path
            d="M9.5 4.5V3.5A1.5 1.5 0 0 0 8 2H3.5A1.5 1.5 0 0 0 2 3.5V8a1.5 1.5 0 0 0 1.5 1.5h1"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
        <svg
          width="12"
          height="12"
          viewBox="0 0 14 14"
          fill="none"
          className={`absolute inset-0 text-[var(--accent)] transition-[opacity,transform] duration-200 ease-[var(--ease-out)] ${
            copied ? "scale-100 opacity-100" : "scale-75 opacity-0"
          }`}
        >
          <path
            d="M2.5 7.5L5.5 10.5L11.5 3.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={copied ? "check-stroke" : undefined}
          />
        </svg>
      </span>
      <span className="inline-block min-w-[3.1ch] text-left">
        {copied ? "Copied" : "Copy"}
      </span>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Email address copied to clipboard." : ""}
      </span>
    </button>
  );
}

export function OpenNoteButton({ noteId }: { noteId: EngineeringNoteId }) {
  const sound = useContext(SoundContext);

  return (
    <button
      type="button"
      data-note-trigger={noteId}
      onClick={() => {
        sound?.playDockTick();
        openEngineeringNote(noteId);
      }}
      className="folio-btn cursor-pointer text-[12px] font-medium text-[var(--accent)] underline-offset-4 hover:underline"
    >
      Engineering notes
    </button>
  );
}

export function ProjectCardShell({
  id,
  className,
  children,
  ...rest
}: {
  id: string;
  className: string;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "id" | "className" | "children">) {
  return (
    <article
      id={id}
      className={className}
      {...rest}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty(
          "--mx",
          `${event.clientX - rect.left}px`,
        );
        event.currentTarget.style.setProperty(
          "--my",
          `${event.clientY - rect.top}px`,
        );
      }}
    >
      {children}
    </article>
  );
}

export function FooterClientControls() {
  const mounted = useHydrated();
  const sound = useContext(SoundContext);
  if (!mounted) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          sound?.playDockTick();
          window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));
        }}
        aria-label="Open command palette (Ctrl+K or Cmd+K)"
        title="Quick search & actions (⌘K / Ctrl+K)"
        className="folio-btn inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 font-mono text-[11.5px] text-[var(--ink-faint)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)]"
      >
        <span>⌘K</span>
      </button>
      <SoundToggle />
      <XRayToggle />
      <PageTelemetry />
    </>
  );
}

export function HeroAvailabilityLink({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href="#contact"
      onClick={(event) => {
        if (!isPlainLeftClick(event)) return;
        event.preventDefault();
        void goToSection("contact", {
          then: () => window.dispatchEvent(new Event(COPY_EMAIL_FOCUS_EVENT)),
        });
      }}
      className={className}
    >
      {children}
    </a>
  );
}

export function InteractiveOverlays() {
  const mounted = useHydrated();
  const reducedMotion = usePrefersReducedMotion();
  const seenOpening = useHasSeenOpening();
  const [opened, setOpened] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteLoaded, setPaletteLoaded] = useState(false);
  const activeNote = useSyncExternalStore(
    subscribeToNoteHash,
    readNoteHash,
    () => null,
  );
  const lastNoteRef = useRef<EngineeringNoteId | null>(null);
  const play = reducedMotion || seenOpening || opened;

  useEffect(() => {
    if (activeNote) {
      lastNoteRef.current = activeNote;
    } else if (lastNoteRef.current) {
      const trigger = document.querySelector<HTMLElement>(
        `[data-note-trigger="${lastNoteRef.current}"]`,
      );
      lastNoteRef.current = null;
      trigger?.focus({ preventScroll: true });
    }
  }, [activeNote]);

  useEffect(() => {
    const openPalette = () => {
      setPaletteLoaded(true);
      setPaletteOpen(true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteLoaded(true);
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener(OPEN_PALETTE_EVENT, openPalette);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(OPEN_PALETTE_EVENT, openPalette);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const onLeave = useCallback(() => {
    document.documentElement.classList.remove("is-opening");
    setOpened(true);
  }, []);

  const closeNote = useCallback(() => {
    if (parseNoteHash(window.location.hash)) {
      const apply = () => {
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
        window.dispatchEvent(new Event(noteHashEvent));
      };
      runViewTransition(() => {
        flushSync(apply);
      });
    }
  }, []);

  const closePalette = useCallback(() => {
    setPaletteOpen(false);
  }, []);

  return (
    <>
      <Opening onLeave={onLeave} />
      {mounted ? (
        <>
          <CaseStudyDialog
            noteId={activeNote}
            onClose={closeNote}
            onNavigate={openEngineeringNote}
          />
          {paletteLoaded ? (
            <CommandPalette
              open={paletteOpen}
              onClose={closePalette}
              onOpenNote={openEngineeringNote}
            />
          ) : null}
          {play ? <SocialDock /> : null}
        </>
      ) : null}
    </>
  );
}
