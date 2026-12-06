"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, useInView, useAnimation, useSpring, useMotionValue } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

const MotionCard = motion.create(Card);

export type ChartDataItem = {
  name: string;
  value: number;
  color?: string;
};

export interface StatsCardProps {
  title: string;
  currentValue: number;
  valuePrefix?: string;
  valuePostfix?: string;
  description: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  chartData: ChartDataItem[];
  onActionClick?: () => void;
  className?: string;
  defaultBarColor?: string;
  highlightedBarColor?: string;
}

const AnimatedValue = ({
  value,
  prefix = "",
  postfix = "",
}: {
  value: number;
  prefix?: string;
  postfix?: string;
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true });
  const spring = useSpring(0, { damping: 30, stiffness: 100, mass: 1 });

  useEffect(() => {
    if (isInView) {
      spring.set(value);
    }
  }, [spring, isInView, value]);

  useEffect(() => {
    const unsubscribe = spring.on("change", (latest) => {
      if (ref.current) {
        ref.current.textContent = `${prefix}${Intl.NumberFormat("en-US").format(
          Number(latest.toFixed(0))
        )}${postfix}`;
      }
    });
    return () => unsubscribe();
  }, [prefix, postfix, spring]);

  return <span ref={ref}>{`${prefix}${value}${postfix}`}</span>;
};

/**
 * 21st Dev StatsCard: displays key telemetry metric, trend summary, and animated mini bar chart.
 */
export const StatsCard = React.forwardRef<HTMLDivElement, StatsCardProps>(
  (
    {
      title,
      currentValue,
      valuePrefix,
      valuePostfix,
      description,
      icon,
      badge,
      chartData,
      onActionClick,
      className,
      defaultBarColor = "bg-emerald-500/25",
      highlightedBarColor = "bg-emerald-400",
    },
    ref
  ) => {
    const cardRef = useRef<HTMLDivElement>(null);
    const isInView = useInView(cardRef, { once: true, amount: 0.3 });
    const controls = useAnimation();
    const [hovered, setHovered] = useState(false);
    const spotX = useMotionValue(-150);
    const spotY = useMotionValue(-150);

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      spotX.set(e.clientX - rect.left - 140);
      spotY.set(e.clientY - rect.top - 140);
    };

    const barVariants = {
      hidden: { height: "0%" },
      visible: {
        height: "var(--bar-height, 0%)",
        transition: { type: "spring" as const, damping: 16, stiffness: 110 },
      },
    };

    useEffect(() => {
      if (isInView) {
        controls.start("visible");
      }
    }, [isInView, controls]);

    const HeaderElement = onActionClick ? "button" : "div";

    return (
      <MotionCard
        ref={ref}
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        onMouseMove={handleMouseMove}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className={cn(
          "relative w-full overflow-hidden bg-[#111b16]/90 border-white/10 hover:border-emerald-500/40 backdrop-blur-xl shadow-lg transition-colors",
          className
        )}
        whileHover={{ y: -5, scale: 1.015 }}
        transition={{ type: "spring", stiffness: 280, damping: 22 }}
      >
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-300",
            hovered ? "opacity-100" : "opacity-0"
          )}
        >
          <motion.span
            style={{
              x: spotX,
              y: spotY,
              width: 280,
              height: 280,
              background: "radial-gradient(circle closest-side, rgba(16, 185, 129, 0.18), transparent 75%)",
            }}
            className="pointer-events-none absolute left-0 top-0 rounded-full"
          />
        </span>
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <HeaderElement
            onClick={onActionClick}
            className={cn(
              "flex w-full items-center justify-between text-left",
              onActionClick &&
                "group rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            )}
            aria-label={onActionClick ? `${title}, click to view more` : undefined}
          >
            <div className="flex items-center gap-2.5">
              {icon}
              <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
            </div>
            <div className="flex items-center gap-2">
              {badge}
              {onActionClick && (
                <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
              )}
            </div>
          </HeaderElement>
        </CardHeader>
        <CardContent>
          <div ref={cardRef} className="flex flex-col gap-4">
            <div>
              <h2 className="text-3xl font-bold tracking-tight text-white">
                <AnimatedValue
                  value={currentValue}
                  prefix={valuePrefix}
                  postfix={valuePostfix}
                />
              </h2>
              <div className="text-xs text-emerald-400 font-medium mt-1.5 flex items-center gap-1.5">
                {description}
              </div>
            </div>

            <motion.div
              className="flex h-16 w-full items-end gap-2 pt-2 border-t border-white/5"
              initial="hidden"
              animate={controls}
              transition={{ staggerChildren: 0.08 }}
              aria-label={`${title} trend chart`}
            >
              {chartData.map((item, index) => (
                <div
                  key={item.name}
                  className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                >
                  <motion.div
                    className={cn(
                      "w-full rounded-t-md",
                      item.color
                        ? item.color
                        : index === chartData.length - 1
                        ? highlightedBarColor
                        : defaultBarColor
                    )}
                    variants={barVariants}
                    style={{ "--bar-height": `${item.value}%` } as React.CSSProperties}
                  />
                  <span className="text-[10px] font-medium text-muted-foreground">
                    {item.name}
                  </span>
                </div>
              ))}
            </motion.div>
          </div>
        </CardContent>
      </MotionCard>
    );
  }
);

StatsCard.displayName = "StatsCard";
