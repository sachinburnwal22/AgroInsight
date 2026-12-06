"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence, useScroll, useMotionValueEvent } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import axios from "axios";
import { API_BASE_URL } from "@/lib/utils";
import {
  BarChart3,
  Sprout,
  Leaf,
  Users,
  LogOut,
  Bell,
  Settings,
  Menu,
  X,
  ChevronRight,
  ShoppingBag,
  Newspaper,
} from "lucide-react";

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

export default function FloatingNavbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { scrollY } = useScroll();

  const [notifications, setNotifications] = useState<any[]>([]);
  const [mounted, setMounted] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const token = localStorage.getItem("auth_token");
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await axios.get(`${API_BASE_URL}/api/alerts/government`, { headers });
        setNotifications(res.data.data || []);
      } catch (err) {
        console.warn("Navbar notifications unavailable in offline mode.", err);
      }
    };
    fetchNotifications();
  }, [user]);

  useMotionValueEvent(scrollY, "change", (latest) => {
    setIsScrolled(latest > 24);
  });

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const navItems: NavItem[] = [
    { name: "Dashboard", href: "/", icon: BarChart3 },
    { name: "Crop Advisor", href: "/crop-recommendation", icon: Sprout },
    { name: "Community", href: "/community", icon: Users },
    { name: "AgriMarket", href: "/market", icon: ShoppingBag },
    { name: "AgriIntel", href: "/agri-intel", icon: Newspaper },
  ];

  const menuVariants = {
    closed: {
      opacity: 0,
      y: -16,
      transition: { duration: 0.2 },
    },
    open: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.25,
        staggerChildren: 0.04,
        delayChildren: 0.05,
      },
    },
  };

  const menuItemVariants = {
    closed: { opacity: 0, y: -6 },
    open: { opacity: 1, y: 0 },
  };

  return (
    <>
      <motion.nav
        style={{ left: "50%", x: "-50%" }}
        initial={{ y: -24, opacity: 0, x: "-50%" }}
        animate={{
          y: 0,
          opacity: 1,
          top: isScrolled ? "12px" : "0px",
          width: isScrolled ? "min(94%, 1240px)" : "100%",
          borderRadius: isScrolled ? "16px" : "0px",
          backgroundColor: isScrolled ? "rgba(11, 28, 21, 0.86)" : "rgba(7, 19, 15, 0.72)",
          borderColor: "rgba(255, 255, 255, 0.08)",
          borderWidth: isScrolled ? "1px" : "0px 0px 1px 0px",
          paddingLeft: isScrolled ? "20px" : "28px",
          paddingRight: isScrolled ? "20px" : "28px",
          height: isScrolled ? "58px" : "66px",
          boxShadow: isScrolled
            ? "0 16px 40px -12px rgba(0, 0, 0, 0.65)"
            : "0 1px 0 rgba(255, 255, 255, 0.04)",
        }}
        transition={{ type: "spring", stiffness: 260, damping: 28 }}
        className="fixed z-50 flex items-center justify-between backdrop-blur-xl border-solid"
      >
        {/* Left: Brand */}
        <Link href="/" className="flex items-center gap-2.5 group cursor-pointer shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10251B] border border-emerald-500/25 text-emerald-400 transition-colors group-hover:bg-emerald-500 group-hover:text-[#07130F]">
            <Leaf className="w-4 h-4" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[17px] font-bold tracking-tight text-[#F4F7F2]">
              Agro<span className="text-emerald-400">Insight</span>
            </span>
            <span className="hidden xl:inline-block text-[10px] font-mono text-[#A7B9AA]/70 tracking-wider">
              AGRI-OS
            </span>
          </div>
        </Link>

        {/* Center: Desktop Navigation */}
        <div className="hidden lg:flex items-center gap-1 relative">
          {navItems.map((item, index) => {
            const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
            return (
              <Link
                key={item.name}
                href={item.href}
                onMouseEnter={() => setHoveredIdx(index)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`relative px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors duration-200 flex items-center gap-2 select-none cursor-pointer ${
                  isActive ? "text-[#F4F7F2]" : "text-[#A7B9AA] hover:text-[#F4F7F2]"
                }`}
              >
                {hoveredIdx === index && !isActive && (
                  <motion.div
                    layoutId="nav-hover-bg"
                    className="absolute inset-0 bg-white/[0.05] rounded-lg -z-10"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                {isActive && (
                  <motion.div
                    layoutId="nav-active-bg"
                    className="absolute inset-0 bg-[#10251B] border border-emerald-500/25 rounded-lg -z-10"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <item.icon className={`w-3.5 h-3.5 ${isActive ? "text-emerald-400" : "text-[#A7B9AA]"}`} />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </div>

        {/* Right: Utilities & Auth */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:flex items-center gap-1 border-r border-white/[0.08] pr-2.5">
            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                aria-label="Government Alerts"
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 rounded-lg hover:bg-white/[0.06] text-[#A7B9AA] hover:text-[#F4F7F2] transition-colors relative cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2 w-80 bg-[#0B1C15]/95 border border-white/10 rounded-xl p-3.5 shadow-2xl backdrop-blur-xl z-50 text-xs text-left max-h-[340px] overflow-y-auto"
                  >
                    <div className="flex justify-between items-center mb-2.5 pb-2 border-b border-white/[0.08]">
                      <span className="font-semibold text-[#F4F7F2]">Government Alerts</span>
                      <span className="text-[10px] font-mono text-emerald-400">
                        {notifications.length} Active
                      </span>
                    </div>
                    <div className="space-y-2">
                      {notifications.length === 0 ? (
                        <p className="text-[#A7B9AA] text-center py-4">No active alerts right now.</p>
                      ) : (
                        notifications.map((notif) => (
                          <div
                            key={notif.id}
                            className="p-2.5 hover:bg-white/[0.04] rounded-lg border border-white/[0.06] transition-colors"
                          >
                            <div className="flex justify-between items-center gap-2 mb-1">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase ${
                                  notif.severity === "severe"
                                    ? "bg-red-500/15 text-red-400"
                                    : notif.severity === "moderate"
                                    ? "bg-amber-500/15 text-amber-400"
                                    : "bg-emerald-500/15 text-emerald-400"
                                }`}
                              >
                                {notif.type}
                              </span>
                              <span className="text-[10px] text-[#A7B9AA] font-mono">{notif.state}</span>
                            </div>
                            <p className="font-medium text-[#F4F7F2] leading-snug">{notif.title}</p>
                            <p className="text-[11px] text-[#A7B9AA] mt-1 line-clamp-2 leading-relaxed">
                              {notif.message}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Settings */}
            <Link
              href="/settings"
              aria-label="Settings"
              className="p-2 rounded-lg hover:bg-white/[0.06] text-[#A7B9AA] hover:text-[#F4F7F2] transition-colors"
            >
              <Settings className="w-4 h-4" />
            </Link>
          </div>

          {mounted ? (
            user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/profile"
                  className="flex items-center gap-2 bg-[#10251B]/80 hover:bg-[#10251B] px-2.5 py-1 rounded-lg transition-colors cursor-pointer border border-white/[0.08]"
                >
                  <div className="w-6 h-6 rounded-md bg-emerald-500/20 flex items-center justify-center text-xs font-semibold text-emerald-300 overflow-hidden">
                    {user.profile_image ? (
                      <img
                        src={`${API_BASE_URL}${user.profile_image}`}
                        alt={user.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      user.name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <span className="hidden sm:block text-xs font-medium text-[#F4F7F2] max-w-[100px] truncate">
                    {user.name}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Log out"
                  title="Logout"
                  className="p-2 rounded-lg hover:bg-red-500/10 text-[#A7B9AA] hover:text-red-400 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="hidden sm:inline-flex px-3 py-1.5 text-[13px] font-medium text-[#A7B9AA] hover:text-[#F4F7F2] transition-colors rounded-lg hover:bg-white/[0.04]"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#07130F] text-[13px] font-semibold transition-colors group"
                >
                  <span>Join Agro</span>
                  <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            )
          ) : (
            <div className="w-28 h-8 opacity-0 pointer-events-none" />
          )}

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden p-2 rounded-lg bg-[#10251B] hover:bg-white/10 text-[#F4F7F2] cursor-pointer border border-white/[0.08]"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </motion.nav>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-40 bg-black/75 backdrop-blur-md lg:hidden"
            />
            <motion.div
              variants={menuVariants}
              initial="closed"
              animate="open"
              exit="closed"
              className="fixed inset-x-0 top-0 z-45 bg-[#0B1C15] border-b border-white/[0.08] pt-20 pb-6 px-5 max-h-[85vh] overflow-y-auto shadow-2xl rounded-b-2xl lg:hidden"
            >
              <div className="max-w-md mx-auto space-y-5">
                <nav className="flex flex-col gap-1.5">
                  {navItems.map((item) => {
                    const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                    return (
                      <motion.div key={item.name} variants={menuItemVariants}>
                        <Link
                          href={item.href}
                          className={`flex items-center justify-between px-3.5 py-3 rounded-xl transition-colors cursor-pointer ${
                            isActive
                              ? "bg-[#10251B] text-[#F4F7F2] border border-emerald-500/25"
                              : "text-[#A7B9AA] hover:bg-white/[0.04] hover:text-[#F4F7F2]"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <item.icon className={`w-4 h-4 ${isActive ? "text-emerald-400" : ""}`} />
                            <span className="font-medium text-sm">{item.name}</span>
                          </div>
                          <ChevronRight className="w-4 h-4 opacity-50" />
                        </Link>
                      </motion.div>
                    );
                  })}
                </nav>

                <div className="h-px bg-white/[0.08]" />

                <motion.div variants={menuItemVariants}>
                  {user ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <Link href="/profile" className="w-full">
                        <button className="w-full py-2.5 bg-[#10251B] hover:bg-white/10 rounded-xl font-medium text-xs text-[#F4F7F2] border border-white/[0.08]">
                          Profile
                        </button>
                      </Link>
                      <button
                        onClick={logout}
                        className="w-full py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl font-medium text-xs border border-red-500/20"
                      >
                        Log Out
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <Link href="/login" className="w-full">
                        <button className="w-full py-2.5 bg-[#10251B] rounded-xl font-medium text-xs text-[#F4F7F2] border border-white/[0.08]">
                          Sign In
                        </button>
                      </Link>
                      <Link href="/signup" className="w-full">
                        <button className="w-full py-2.5 bg-emerald-500 text-[#07130F] rounded-xl font-semibold text-xs">
                          Join Agro
                        </button>
                      </Link>
                    </div>
                  )}
                </motion.div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
