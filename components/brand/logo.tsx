"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * The mark: a thick ring carrying the red -> purple -> violet -> blue gradient
 * that the whole palette is derived from.
 *
 * The gradient id is generated with useId() rather than hardcoded. The source
 * SVG ships a fixed id, and two instances on one page would then share (and
 * fight over) a single <linearGradient> definition.
 */
export function Logo({ className, size = 28 }: { className?: string; size?: number }) {
  const id = useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 101 101"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className)}
    >
      <circle
        cx="50.7107"
        cy="50.7107"
        r="42.5"
        transform="rotate(-45 50.7107 50.7107)"
        stroke={`url(#${id})`}
        strokeWidth="15"
      />
      <defs>
        <linearGradient
          id={id}
          x1="50.7107"
          y1="0.710693"
          x2="50.7107"
          y2="100.711"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#FF0000" stopOpacity="0.8" />
          <stop offset="0.4" stopColor="#800080" />
          <stop offset="0.8" stopColor="#4000BF" />
          <stop offset="1" stopColor="#0000FF" stopOpacity="0.8" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** The mark plus the app name, for the dashboard header and the auth pages. */
export function Wordmark({
  className,
  size = 28,
  subtitle,
}: {
  className?: string;
  size?: number;
  subtitle?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <Logo size={size} />
      <div className="leading-tight">
        <div className="font-display text-[17px] font-semibold tracking-tightest">
          Finance Tracker
        </div>
        {subtitle && (
          <div className="text-[13px] text-muted-foreground">{subtitle}</div>
        )}
      </div>
    </div>
  );
}
