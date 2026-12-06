"use client";

import { usePathname } from "next/navigation";
import { ScrollProgressBar } from "@/components/ui/scroll-progress";

export default function BackgroundWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isHomePage = pathname === "/";

  return (
    <>
      <ScrollProgressBar />
      {/* Global Forest-Obsidian Backdrop (Homepage uses its own hero/canvas layers) */}
      {!isHomePage && (
        <div className="fixed inset-0 z-[-1] bg-[#07130F]">
          <div className="absolute inset-0 bg-[url('/premium_background.png')] bg-cover bg-center bg-fixed bg-no-repeat opacity-20" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#07130F]/80 via-[#07130F]/92 to-[#07130F]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_45%_at_50%_-10%,rgba(16,185,129,0.09),transparent_70%),radial-gradient(ellipse_50%_40%_at_85%_85%,rgba(110,231,183,0.04),transparent_70%)]" />
        </div>
      )}

      {/* Main Content */}
      <div className="relative z-0 min-h-screen">
        {children}
      </div>
    </>
  );
}
