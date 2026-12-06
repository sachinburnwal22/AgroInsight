"use client";

import { ArrowRight } from "lucide-react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  type Variants,
} from "framer-motion";
import { type MouseEvent, type ReactNode, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_OUT_CSS = "cubic-bezier(0.22, 1, 0.36, 1)";

function useHoverCapable() {
  const [canHover, setCanHover] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    setCanHover(mq.matches);
    const onChange = () => setCanHover(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return canHover;
}

export type BentoSpan = 1 | 2 | 3 | 4;

export interface BentoGridProps {
  children: ReactNode;
  columns?: 2 | 3 | 4;
  animateOnView?: boolean;
  className?: string;
}

const GRID_COLS: Record<2 | 3 | 4, string> = {
  2: "md:grid-cols-2",
  3: "md:grid-cols-2 lg:grid-cols-3",
  4: "md:grid-cols-2 lg:grid-cols-4",
};
const COL_SPAN: Record<BentoSpan, string> = {
  1: "",
  2: "lg:col-span-2",
  3: "lg:col-span-3",
  4: "lg:col-span-4",
};
const ROW_SPAN: Record<BentoSpan, string> = {
  1: "",
  2: "lg:row-span-2",
  3: "lg:row-span-3",
  4: "lg:row-span-4",
};

const STAGGER = 0.06;

/**
 * 21st Dev BentoGrid: responsive bento layout with stagger-on-scroll.
 */
export function BentoGrid({
  children,
  columns = 3,
  animateOnView = true,
  className,
}: BentoGridProps) {
  return (
    <div className={cn("w-full", className)}>
      <motion.div
        initial={animateOnView ? "hidden" : false}
        whileInView="show"
        viewport={{ once: true, amount: 0.15 }}
        variants={{ show: { transition: { staggerChildren: STAGGER } } }}
        className={cn(
          "grid grid-cols-1 auto-rows-[minmax(10rem,auto)] gap-4",
          GRID_COLS[columns],
        )}
      >
        {children}
      </motion.div>
    </div>
  );
}

export interface BentoCardProps {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  visual?: ReactNode;
  href?: string;
  onClick?: () => void;
  cta?: ReactNode;
  colSpan?: BentoSpan;
  rowSpan?: BentoSpan;
  spotlightColor?: string;
  className?: string;
  children?: ReactNode;
}

const SPOT_SIZE = 300;

/**
 * 21st Dev BentoCard: cursor-tracking radial spotlight on hover and elevated surface.
 */
export function BentoCard({
  title,
  description,
  icon,
  visual,
  href,
  onClick,
  cta = "Explore",
  colSpan = 1,
  rowSpan = 1,
  spotlightColor = "#10b981",
  className,
  children,
}: BentoCardProps) {
  const reduce = useReducedMotion();
  const canHover = useHoverCapable();
  const spotlight = canHover;
  const lift = canHover && !reduce;
  const [hovered, setHovered] = useState(false);

  const x = useMotionValue(-SPOT_SIZE);
  const y = useMotionValue(-SPOT_SIZE);

  const onMove = (event: MouseEvent<HTMLElement>) => {
    if (!spotlight) return;
    const rect = event.currentTarget.getBoundingClientRect();
    x.set(event.clientX - rect.left - SPOT_SIZE / 2);
    y.set(event.clientY - rect.top - SPOT_SIZE / 2);
  };

  const item: Variants = {
    hidden: { opacity: 0, y: reduce ? 0 : 14 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.45, ease: EASE_OUT },
    },
  };

  const interactive = Boolean(href || onClick);
  const ctaClass =
    "mt-4 inline-flex w-fit items-center gap-1.5 rounded-md text-xs font-semibold text-emerald-400 outline-none after:absolute after:inset-0 after:z-30 after:rounded-[inherit] after:content-[''] focus-visible:ring-2 focus-visible:ring-primary";

  const ctaInner = (
    <>
      <span>{cta}</span>
      <ArrowRight
        aria-hidden
        className={cn(
          "size-3.5 transition-transform duration-200",
          !reduce &&
            "group-hover/bento:translate-x-1 group-focus-within/bento:translate-x-1",
        )}
        style={{ transitionTimingFunction: EASE_OUT_CSS }}
      />
    </>
  );

  const spot = (opacityClass: string) => (
    <motion.span
      aria-hidden
      style={{
        x,
        y,
        width: SPOT_SIZE,
        height: SPOT_SIZE,
        background: `radial-gradient(circle closest-side, ${spotlightColor}, transparent)`,
      }}
      className={cn(
        "pointer-events-none absolute left-0 top-0 rounded-full",
        opacityClass,
      )}
    />
  );

  return (
    <motion.article
      variants={item}
      onMouseMove={onMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "group/bento relative isolate flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#111b16]/90 p-6 text-card-foreground backdrop-blur-xl shadow-lg transition-colors duration-200 hover:border-emerald-500/35",
        interactive && "cursor-pointer",
        COL_SPAN[colSpan],
        ROW_SPAN[rowSpan],
        className,
      )}
    >
      {spotlight ? (
        <>
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 -z-10 overflow-hidden transition-opacity duration-300",
              hovered ? "opacity-[0.09]" : "opacity-0",
            )}
          >
            {spot("")}
          </span>
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[inherit] p-px transition-opacity duration-300 [mask-composite:exclude] [mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)]",
              hovered ? "opacity-100" : "opacity-0",
            )}
          >
            {spot("opacity-75")}
          </span>
        </>
      ) : null}

      {visual ? (
        <div
          aria-hidden
          className={cn(
            "relative mb-4 flex min-h-0 flex-1 items-center justify-center transition-transform duration-500",
            lift &&
              "group-hover/bento:-translate-y-1 group-hover/bento:scale-[1.02]",
          )}
          style={{ transitionTimingFunction: EASE_OUT_CSS }}
        >
          {visual}
        </div>
      ) : null}

      <div className="relative z-10 flex flex-col h-full justify-between">
        <div>
          <div className="flex items-center gap-3 mb-3">
            {icon ? (
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-foreground text-xl">
                {icon}
              </span>
            ) : null}
            <h3 className="text-lg font-bold tracking-tight text-white">
              {title}
            </h3>
          </div>
          {description ? (
            <p className="text-sm text-muted-foreground leading-relaxed">
              {description}
            </p>
          ) : null}
          {children}
        </div>

        {href ? (
          <a href={href} className={ctaClass}>
            {ctaInner}
          </a>
        ) : onClick ? (
          <button type="button" onClick={onClick} className={ctaClass}>
            {ctaInner}
          </button>
        ) : null}
      </div>
    </motion.article>
  );
}
