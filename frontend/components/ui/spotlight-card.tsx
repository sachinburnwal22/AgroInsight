"use client";

import React, { useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from "framer-motion";
import { cn } from "@/lib/utils";

export interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  tilt?: boolean;
  delay?: number;
  id?: string;
}

/**
 * Interactive card with cursor-tracking radial spotlight, 1px border glow,
 * subtle spring 3D tilt on hover, and scroll-triggered entrance animation.
 */
export function SpotlightCard({
  children,
  className,
  spotlightColor = "rgba(16, 185, 129, 0.28)",
  tilt = true,
  delay = 0,
  id,
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const [hovered, setHovered] = useState(false);

  const mouseX = useMotionValue(-200);
  const mouseY = useMotionValue(-200);

  const normX = useMotionValue(0);
  const normY = useMotionValue(0);

  const springConfig = { stiffness: 220, damping: 24, mass: 0.6 };
  const rotateX = useSpring(useTransform(normY, [-0.5, 0.5], [3.2, -3.2]), springConfig);
  const rotateY = useSpring(useTransform(normX, [-0.5, 0.5], [-3.2, 3.2]), springConfig);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current || reduceMotion) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    mouseX.set(x - 180);
    mouseY.set(y - 180);

    if (tilt) {
      normX.set(x / rect.width - 0.5);
      normY.set(y / rect.height - 0.5);
    }
  };

  const handleMouseLeave = () => {
    setHovered(false);
    normX.set(0);
    normY.set(0);
  };

  return (
    <motion.div
      ref={cardRef}
      id={id}
      initial={reduceMotion ? false : { opacity: 0, y: 22, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={handleMouseLeave}
      style={
        tilt && !reduceMotion
          ? {
              rotateX,
              rotateY,
              transformPerspective: 1000,
            }
          : undefined
      }
      className={cn(
        "group/spot relative isolate overflow-hidden rounded-3xl border border-white/10 bg-[#111b16]/90 backdrop-blur-2xl shadow-xl transition-colors duration-300 hover:border-emerald-500/35",
        className
      )}
    >
      {/* Cursor-tracking radial surface wash */}
      {!reduceMotion && (
        <>
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 -z-10 overflow-hidden transition-opacity duration-300",
              hovered ? "opacity-100" : "opacity-0"
            )}
          >
            <motion.span
              style={{
                x: mouseX,
                y: mouseY,
                width: 360,
                height: 360,
                background: `radial-gradient(circle closest-side, ${spotlightColor}, transparent 75%)`,
              }}
              className="pointer-events-none absolute left-0 top-0 rounded-full"
            />
          </span>

          {/* Cursor-tracking 1px border highlight */}
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-[inherit] p-px transition-opacity duration-300 [mask-composite:exclude] [mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)]",
              hovered ? "opacity-100" : "opacity-0"
            )}
          >
            <motion.span
              style={{
                x: mouseX,
                y: mouseY,
                width: 360,
                height: 360,
                background: `radial-gradient(circle closest-side, rgba(52, 211, 153, 0.85), transparent 70%)`,
              }}
              className="pointer-events-none absolute left-0 top-0 rounded-full"
            />
          </span>
        </>
      )}

      {children}
    </motion.div>
  );
}
