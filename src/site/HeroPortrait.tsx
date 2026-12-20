"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { portraits } from "@/data/siteContent";
import { createSpring2D, usePrefersReducedMotion } from "./motion";

/** Maximum tilt in degrees and subtle parallax shift in px; the portrait should lean, never swing. */
const MAX_TILT = 4;
const MAX_SHIFT = 2.5;

export function HeroPortrait() {
  const reduced = usePrefersReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);
  const springRef = useRef<ReturnType<typeof createSpring2D> | null>(null);

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const spring = createSpring2D(
      (rx, ry) => {
        node.style.setProperty("--rx", `${rx.toFixed(3)}deg`);
        node.style.setProperty("--ry", `${ry.toFixed(3)}deg`);
        // Subtle parallax shift coupled to the same spring for cohesive motion.
        node.style.setProperty("--tx", `${((ry / MAX_TILT) * MAX_SHIFT).toFixed(2)}px`);
        node.style.setProperty("--ty", `${((-rx / MAX_TILT) * MAX_SHIFT).toFixed(2)}px`);
      },
      { stiffness: 210, damping: 14 },
    );
    springRef.current = spring;
    return () => {
      spring.destroy();
      springRef.current = null;
    };
  }, []);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    // Pointer-dependent effects are mouse-only; touch never tilts.
    if (reduced || event.pointerType !== "mouse") return;
    const node = frameRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    springRef.current?.set(-ny * 2 * MAX_TILT, nx * 2 * MAX_TILT);
    node.style.setProperty("--px", `${((nx + 0.5) * 100).toFixed(1)}%`);
    node.style.setProperty("--py", `${((ny + 0.5) * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = () => {
    // The spring overshoots slightly on its way home, like a real print.
    springRef.current?.set(0, 0);
  };

  return (
    <div
      ref={frameRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="portrait-tilt relative shrink-0 rounded-[1.15rem] shadow-[0_12px_28px_-18px_rgba(0,0,0,0.42)] ring-1 ring-[var(--line)]"
    >
      <picture className="block">
        <source
          srcSet="/portrait-twitter-256.webp 1x, /portrait-twitter.webp 2x"
          type="image/webp"
        />
        <img
          src={portraits.twitter.src}
          alt={portraits.twitter.alt}
          width={256}
          height={256}
          fetchPriority="high"
          decoding="async"
          className="h-[5.5rem] w-[5.5rem] rounded-[1.15rem] object-cover sm:h-28 sm:w-28"
        />
      </picture>
      <span
        aria-hidden="true"
        className="portrait-sheen pointer-events-none absolute inset-0 rounded-[1.15rem]"
      />
    </div>
  );
}
