"use client";

import { useEffect, useState } from "react";

/**
 * Tracks which section sits in a band near the upper-middle of the viewport.
 * Falls back to the last section when scrolled to the bottom of the page,
 * and returns `null` while none of the given sections is in range (e.g. hero).
 */
export function useActiveSection(ids: readonly string[]): string | null {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((element): element is HTMLElement => element !== null);
    if (elements.length === 0) return;

    const visible = new Set<string>();
    const pickActive = () => {
      const scrollBottom = window.scrollY + window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      if (
        ids.length > 0 &&
        docHeight > window.innerHeight + 80 &&
        scrollBottom >= docHeight - 64
      ) {
        setActive(ids[ids.length - 1] ?? null);
        return;
      }
      setActive(ids.find((id) => visible.has(id)) ?? null);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id);
          else visible.delete(entry.target.id);
        }
        pickActive();
      },
      { rootMargin: "-22% 0px -52% 0px" },
    );

    elements.forEach((element) => observer.observe(element));
    window.addEventListener("scroll", pickActive, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", pickActive);
    };
  }, [ids]);

  return active;
}
