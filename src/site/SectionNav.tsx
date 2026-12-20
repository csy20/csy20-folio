"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useActiveSection } from "./useActiveSection";

const links = [
  { id: "projects", label: "Work", short: "Work" },
  { id: "open-source", label: "Open source", short: "OSS" },
  { id: "contact", label: "Contact", short: "Contact" },
] as const;

const ids = links.map((link) => link.id);

export function SectionNav() {
  const active = useActiveSection(ids);
  const navRef = useRef<HTMLElement>(null);
  const linkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const [indicator, setIndicator] = useState<{
    left: number;
    width: number;
    visible: boolean;
  }>({ left: 0, width: 0, visible: false });
  const [progress, setProgress] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      const nav = navRef.current;
      const target = active ? linkRefs.current[active] : null;
      if (!nav || !target) {
        setIndicator((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const navRect = nav.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      if (rect.width === 0) return;
      setIndicator({
        left: rect.left - navRect.left,
        width: rect.width,
        visible: true,
      });
    };

    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    let raf = 0;

    const compute = () => {
      raf = 0;
      const section = document.getElementById(active);
      if (!section) return;
      const rect = section.getBoundingClientRect();
      const anchor = window.innerHeight * 0.35;
      const ratio = (anchor - rect.top) / Math.max(1, rect.height);
      setProgress(Math.max(0.08, Math.min(1, ratio)));
    };

    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(compute);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [active]);

  return (
    <nav
      ref={navRef}
      aria-label="Sections"
      className="relative flex items-center gap-2 sm:gap-5"
    >
      {links.map((link) => (
        <a
          key={link.id}
          ref={(node) => {
            linkRefs.current[link.id] = node;
          }}
          href={`#${link.id}`}
          aria-current={active === link.id ? "location" : undefined}
          className={`page-link press border-b border-transparent pb-0.5 text-[12px] text-[var(--ink-faint)] transition-colors duration-150 aria-[current=location]:text-[var(--ink)] sm:text-[13px] ${
            indicator.visible
              ? ""
              : "aria-[current=location]:border-[var(--accent)]"
          }`}
        >
          {link.short !== link.label ? (
            <>
              <span className="sm:hidden" aria-hidden="true">
                {link.short}
              </span>
              <span className="max-sm:sr-only">{link.label}</span>
            </>
          ) : (
            link.label
          )}
        </a>
      ))}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 h-[1.5px] origin-left bg-[color-mix(in_srgb,var(--accent)_28%,transparent)] transition-[transform,opacity] duration-[var(--dur-std)] ease-[var(--ease-out)] motion-reduce:transition-none"
        style={{
          width: "1px",
          opacity: indicator.visible ? 1 : 0,
          transform: `translate3d(${indicator.left}px, 0, 0) scaleX(${indicator.width})`,
        }}
      >
        <span
          className="block h-full w-full origin-left bg-[var(--accent)]"
          style={{
            transform: `scaleX(${indicator.visible ? progress : 0})`,
          }}
        />
      </span>
    </nav>
  );
}
