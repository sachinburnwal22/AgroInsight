"use client";

import {
  Droplet,
  Thermometer,
  Leaf,
  Cloud,
  Menu,
  TrendingUp,
  AlertCircle,
  Settings,
  Bell,
  Search,
  ChevronDown,
  X,
  BarChart3,
  Book,
  Sprout,
  Users,
  Map,
} from "lucide-react";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import axios from "axios";
import dynamic from "next/dynamic";
import { API_BASE_URL } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import Particles from "@/components/ui/Particles";
import MapSection from "@/components/map/MapSection";
import FloatingNavbar from "@/components/ui/FloatingNavbar";
import FieldStatusSection from "@/components/dashboard/FieldStatusSection";
import AdvisoryWidget from "@/components/dashboard/AdvisoryWidget";
import FlowingMenu from "@/components/ui/FlowingMenu";
import { BentoGrid, BentoCard } from "@/components/ui/bento-grid";
import { StatsCard } from "@/components/ui/stats-card";
import { SpotlightCard } from "@/components/ui/spotlight-card";

const WeatherMiniMap = dynamic(
  () => import("@/components/map/WeatherMiniMap"),
  { ssr: false }
);

const WeatherIntelligence = dynamic(
  () => import("@/components/map/WeatherIntelligence"),
  { ssr: false }
);

function AnimatedCounter({ value, delay = 0 }: { value: string | number; delay?: number }) {
  const [displayValue, setDisplayValue] = useState(0);
  const numValue = parseInt(String(value));

  useEffect(() => {
    const duration = 1.5;
    const frameCount = 30;
    const increment = numValue / frameCount;
    let current = 0;
    let frame = 0;

    const interval = setInterval(() => {
      current += increment;
      frame++;
      if (frame >= frameCount) {
        setDisplayValue(numValue);
        clearInterval(interval);
      } else {
        setDisplayValue(Math.floor(current));
      }
    }, (duration * 1000) / frameCount);

    return () => clearInterval(interval);
  }, [numValue]);

  return <span>{displayValue}</span>;
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [isMounted, setIsMounted] = useState(false);
  const [hoveredStat, setHoveredStat] = useState<number | null>(null);
  const [activeAction, setActiveAction] = useState<string | null>(null);
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [actionResponse, setActionResponse] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState(false);
  const [weatherData, setWeatherData] = useState<any>(null);

  const [formData, setFormData] = useState({
    region: "Global",
    moisture: "45",
    crop: "Wheat",
    ph: "6.5",
    date: "",
    reportType: "Weekly Summary",
    irrigationThreshold: "30",
    tempThreshold: "35"
  });

  useEffect(() => {
    setIsMounted(true);
    setFormData((current) => ({
      ...current,
      date: new Date().toISOString().split("T")[0],
    }));
  }, []);

  useEffect(() => {
    if (user?.region) {
      setFormData((current) => ({ ...current, region: user.region }));
    }
  }, [user?.region]);

  useEffect(() => {
    const fetchDashboard = async () => {
      try {
        const token = localStorage.getItem("auth_token");
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const res = await axios.get(`${API_BASE_URL}/api/dashboard`, { headers });
        // The Laravel API wraps the payload in a 'data' key, so we need res.data.data
        setDashboardData(res.data.data);
      } catch (error) {
        console.error("Failed to fetch dashboard data", error);
        setDashboardData({}); // Prevent infinite loading
      }
    };
    fetchDashboard();
  }, []);

  const handleActionClick = (actionLabel: string) => {
    setActiveAction(actionLabel);
    setActionResponse(null);
    setWeatherData(null);
  };

  const handleActionSubmit = async () => {
    setLoadingAction(true);
    setActionResponse(null);
    try {
      let endpoint = "";
      let payload = {};

      switch (activeAction) {
        case "Start Irrigation":
          endpoint = "/api/irrigation/start";
          payload = {
            region: formData.region,
            irrigation: formData.moisture || dashboardData?.quick_stats?.[0]?.value || 50,
            crop: formData.crop
          };
          break;
        case "Schedule Spraying":
          endpoint = "/api/spraying/schedule";
          payload = { date: formData.date, crop: formData.crop, region: formData.region };
          break;
        case "Check Soil pH":
          endpoint = "/api/soil/analyze";
          payload = { ph: formData.ph, region: formData.region };
          break;
        case "View Weather":
          endpoint = "/api/weather/view";
          payload = { region: formData.region };
          break;
        case "Generate Report":
          endpoint = "/api/report/generate";
          payload = { type: formData.reportType, region: formData.region };
          break;
        case "Alert Settings":
          endpoint = "/api/alerts";
          payload = {
            irrigation_threshold: formData.irrigationThreshold,
            temperature_threshold: formData.tempThreshold
          };
          break;
      }

      const res = await axios.post(`${API_BASE_URL}${endpoint}`, payload);

      if (activeAction === "Check Soil pH" && res.data.soil_type) {
        setActionResponse(`**Soil Type:** ${res.data.soil_type}\n\n**Recommendation:**\n${res.data.recommendation}\n\n**Suggested Crops:** ${(res.data.suggested_crops || []).join(", ")}`);
      } else if (activeAction === "View Weather") {
        setWeatherData(res.data);
        setActionResponse(res.data.summary);
      } else {
        setActionResponse(res.data.message || res.data.summary || "Action completed successfully.");
      }
    } catch (error) {
      setActionResponse("Failed to process request. Please check the backend connection.");
    } finally {
      setLoadingAction(false);
    }
  };

  const iconMap: { [key: string]: any } = {
    Droplet,
    Thermometer,
    Leaf,
    Cloud,
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: { type: "spring" as const, stiffness: 100 },
    },
  };

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-[#07130F] via-[#0B1C15] to-[#07130F] text-foreground overflow-hidden">
      {/* Navbar */}
      <FloatingNavbar />

      <main className="pt-20 pb-12 relative z-10">
        {/* Hero Section with Aerial Farm Video & Realistic Vignette */}
        <div className="relative h-screen -mt-20 mb-0 flex items-center justify-center overflow-hidden">
          {/* Video Background */}
          <motion.div className="absolute inset-0 z-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1.2 }}>
            <video autoPlay loop muted playsInline className="w-full h-full object-cover brightness-90 contrast-105">
              <source src="https://www.pexels.com/download/video/16795683/" type="video/mp4" />
            </video>
            <div className="absolute inset-0 bg-gradient-to-b from-[#07130F]/50 via-[#07130F]/65 to-[#07130F]" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_25%,rgba(9,15,12,0.8)_100%)]" />
          </motion.div>

          {/* Subtle Atmospheric Particles (Morning Pollen / Mist) */}
          <div className="absolute inset-0 z-0 pointer-events-none opacity-45">
            <Particles
              particleColors={["#10b981", "#f59e0b", "#34d399"]}
              particleCount={65}
              particleSpread={12}
              speed={0.07}
              particleBaseSize={45}
              moveParticlesOnHover={true}
              alphaParticles={true}
              disableRotation={false}
            />
          </div>

          {/* Hero Content */}
          <motion.div
            className="relative z-10 text-center max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col items-center"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div className="mb-6 flex flex-wrap items-center justify-center gap-3">
              {isMounted && user?.region && (
                <motion.div
                  initial={{ opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#0B1C15]/85 border border-emerald-500/35 backdrop-blur-md shadow-lg"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <p className="text-emerald-50 text-sm font-medium">
                    Welcome, Farmer from <span className="text-emerald-400 font-semibold">{user.region}</span>
                  </p>
                </motion.div>
              )}
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0B1C15]/80 border border-white/15 backdrop-blur-md text-xs font-medium text-slate-200 shadow-lg">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                <span>Precision Agritech &middot; Live Satellite &amp; Mandi Platform</span>
              </div>
            </div>

            <h1 className="text-5xl sm:text-6xl md:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-b from-white via-emerald-50 to-emerald-400/90 bg-clip-text text-transparent drop-shadow-sm leading-[1.08]">
              Smart Agriculture Awaits
            </h1>
            <motion.p
              className="text-lg md:text-xl text-slate-200/90 mb-10 max-w-2xl mx-auto leading-relaxed"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.8 }}
            >
              Monitor your crops in real-time, make data-driven decisions, and maximize your agricultural yield with satellite-backed agronomic insights.
            </motion.p>

            <motion.div
              className="flex flex-col sm:flex-row gap-3.5 justify-center items-center mb-12"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.8 }}
            >
              <Link href="#dashboard">
                <motion.button
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="px-7 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#05130d] font-bold text-sm md:text-base shadow-xl shadow-emerald-950/60 transition-all duration-200 cursor-pointer flex items-center gap-2"
                >
                  <BarChart3 className="w-4 h-4" />
                  <span>View Farm Dashboard</span>
                </motion.button>
              </Link>
              <Link href="/market">
                <motion.button
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="px-7 py-3.5 rounded-xl border border-amber-400/40 bg-[#0B1C15]/85 hover:bg-[#16241d] text-amber-200 font-semibold text-sm md:text-base transition-all duration-200 backdrop-blur-md cursor-pointer flex items-center gap-2"
                >
                  <Sprout className="w-4 h-4 text-amber-400" />
                  <span>Explore AgriMarket 3D</span>
                </motion.button>
              </Link>
              <Link href="/community">
                <motion.button
                  whileHover={{ scale: 1.03, y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  className="px-7 py-3.5 rounded-xl border border-white/15 bg-[#0B1C15]/70 hover:bg-white/10 text-white font-semibold text-sm md:text-base transition-all duration-200 backdrop-blur-md cursor-pointer flex items-center gap-2"
                >
                  <Users className="w-4 h-4 text-emerald-400" />
                  <span>Join Community</span>
                </motion.button>
              </Link>
            </motion.div>

            {/* 21st-style Hero Telemetry Strip */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55, duration: 0.7 }}
              className="grid grid-cols-2 md:grid-cols-4 gap-3 w-full max-w-4xl"
            >
              {[
                { label: "Satellite Telemetry", value: "Live Sync", icon: "🛰️", href: "#dashboard" },
                { label: "Village Marketplace", value: "5 Active Stalls", icon: "🏪", href: "/market" },
                { label: "AI Crop Advisor", value: "NPK & Soil Ready", icon: "🌱", href: "/crop-recommendation" },
                { label: "AgriIntel News", value: "MSP & Advisories", icon: "📰", href: "/agri-intel" },
              ].map((pill) => (
                <Link
                  key={pill.label}
                  href={pill.href}
                  className="group p-3.5 rounded-2xl bg-[#0B1C15]/75 hover:bg-[#16241d]/90 border border-white/10 hover:border-emerald-500/35 backdrop-blur-xl text-left transition-all duration-200 flex items-center gap-3 shadow-lg"
                >
                  <span className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-lg shrink-0">
                    {pill.icon}
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[11px] text-slate-400 truncate">{pill.label}</span>
                    <span className="block text-xs font-semibold text-white group-hover:text-emerald-300 transition-colors truncate">
                      {pill.value}
                    </span>
                  </div>
                </Link>
              ))}
            </motion.div>
          </motion.div>
        </div>

        <div id="dashboard" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12">
          {/* Quick Stats Grid (21st Dev StatsCard with animated trend bars) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-16">
            {dashboardData && dashboardData.quick_stats ? dashboardData.quick_stats.map((stat: any, idx: number) => {
              const Icon = iconMap[stat.icon] || Droplet;
              const numVal = parseInt(String(stat.value)) || 0;
              const isPercent = numVal < 100;
              const paletteMap = {
                primary: {
                  iconBg: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
                  barDefault: "bg-emerald-500/25",
                  barHighlight: "bg-emerald-400",
                  pill: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
                },
                accent: {
                  iconBg: "bg-sky-500/15 border-sky-500/30 text-sky-400",
                  barDefault: "bg-sky-500/25",
                  barHighlight: "bg-sky-400",
                  pill: "bg-sky-500/10 text-sky-400 border-sky-500/20",
                },
                secondary: {
                  iconBg: "bg-amber-500/15 border-amber-500/30 text-amber-400",
                  barDefault: "bg-amber-500/25",
                  barHighlight: "bg-amber-400",
                  pill: "bg-amber-500/10 text-amber-400 border-amber-500/20",
                },
              };
              const theme = paletteMap[stat.color as keyof typeof paletteMap] || paletteMap.primary;
              const base = Math.max(25, Math.min(85, numVal));
              const trendBars = [
                { name: "D-5", value: Math.max(20, (base + idx * 7) % 85 + 15) },
                { name: "D-4", value: Math.max(20, (base + idx * 11 + 10) % 85 + 15) },
                { name: "D-3", value: Math.max(20, (base + idx * 5 + 18) % 85 + 15) },
                { name: "D-2", value: Math.max(20, (base + idx * 9 + 6) % 85 + 15) },
                { name: "D-1", value: Math.max(20, (base + idx * 3 + 12) % 85 + 15) },
                { name: "Now", value: Math.min(98, Math.max(30, numVal)) },
              ];

              return (
                <StatsCard
                  key={stat.label}
                  title={stat.label}
                  currentValue={numVal}
                  valuePostfix={isPercent ? "%" : ""}
                  icon={
                    <div className={`p-2 rounded-lg border ${theme.iconBg}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  }
                  badge={
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${theme.pill}`}>
                      Live
                    </span>
                  }
                  description={
                    <>
                      <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                      <span>{stat.trend}</span>
                    </>
                  }
                  chartData={trendBars}
                  defaultBarColor={theme.barDefault}
                  highlightedBarColor={theme.barHighlight}
                />
              );
            }) : (
              <div className="col-span-full flex justify-center py-12">
                <Loader2Icon className="w-10 h-10 animate-spin text-primary" />
              </div>
            )}
          </div>

          {/* Main Dashboard Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-20">
            {/* Left Column: Quick Actions */}
            <motion.div className="lg:col-span-1 space-y-5" initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }}>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold flex items-center gap-3 text-white">
                  <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
                    <Cloud className="w-4 h-4 text-emerald-400" />
                  </span>
                  Operational Controls
                </h2>
                <span className="text-xs text-muted-foreground">6 actions</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                {[
                  { label: "Start Irrigation", desc: "Automated zone valve control", icon: "💧", color: "primary" },
                  { label: "Schedule Spraying", desc: "Targeted crop protection", icon: "🌾", color: "accent" },
                  { label: "Check Soil pH", desc: "NPK & acidity diagnostics", icon: "🧪", color: "secondary" },
                  { label: "View Weather", desc: "Hyperlocal forecast & radar", icon: "⛅", color: "primary" },
                  { label: "Generate Report", desc: "Export farm compliance log", icon: "📊", color: "accent" },
                  { label: "Alert Settings", desc: "Moisture & temp thresholds", icon: "🔔", color: "destructive" },
                ].map((action) => (
                  <motion.button
                    key={action.label}
                    onClick={() => handleActionClick(action.label)}
                    whileHover={{ x: 4 }}
                    whileTap={{ scale: 0.98 }}
                    className="relative group p-4 rounded-xl bg-[#0B1C15]/90 border border-white/10 hover:border-emerald-500/35 hover:bg-[#16241d] text-left transition-all duration-200 flex items-center justify-between cursor-pointer shadow-sm"
                  >
                    <div className="flex items-center gap-3.5">
                      <span className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-xl">
                        {action.icon}
                      </span>
                      <div>
                        <span className="block font-semibold text-sm text-white group-hover:text-emerald-300 transition-colors">
                          {action.label}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {action.desc}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground group-hover:text-emerald-400 transition-colors">→</span>
                  </motion.button>
                ))}
              </div>
            </motion.div>

            {/* Right Column: Field Status */}
            <motion.div
              className="lg:col-span-2"
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.5 }}
            >
              <SpotlightCard className="p-1" tilt={false}>
                <FieldStatusSection />
              </SpotlightCard>
            </motion.div>
          </div>

          {/* AI Disaster Alert & Crop Recommendation Widget */}
          <motion.div
            className="mb-16"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
          >
            <AdvisoryWidget />
          </motion.div>

          {/* Interactive Map Section */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.5 }}
          >
            <MapSection />
          </motion.div>

          {/* Farming Tips Section (21st Dev BentoGrid with cursor-tracking spotlight) */}
          <div className="mb-20">
            <h2 className="text-3xl font-bold mb-2 text-white">Farming Tips & Best Practices</h2>
            <p className="text-muted-foreground mb-8">Sustainable agronomy techniques to protect soil health and maximize yield</p>
            <BentoGrid columns={3}>
              {[
                { title: "Crop Rotation", desc: "Rotate crops seasonally to reduce soil nutrient depletion and pest buildup", tips: ["Alternate legumes with cereals", "Improve soil fertility naturally", "Reduce pesticide use by 30%"], emoji: "🔄", spotlight: "#0ea5e9" },
                { title: "Water Management", desc: "Optimize irrigation schedules based on soil moisture and weather patterns", tips: ["Drip irrigation saves 40% water", "Monitor rainfall patterns", "Schedule irrigation wisely"], emoji: "💧", spotlight: "#06b6d4" },
                { title: "Soil Health", desc: "Maintain soil pH and nutrients for sustainable long-term productivity", tips: ["Test soil every 2-3 years", "Add organic compost regularly", "Avoid continuous monoculture"], emoji: "🌱", spotlight: "#10b981" },
                { title: "Pest Management", desc: "Integrated pest management reduces chemical usage and costs", tips: ["Use natural predators", "Companion planting works", "Early detection is key"], emoji: "🐛", spotlight: "#f59e0b" },
                { title: "Seasonal Planting", desc: "Plant crops according to seasons and regional climate patterns", tips: ["Follow local rainfall patterns", "Check government crop calendars", "Plan 3-6 months ahead"], emoji: "📅", spotlight: "#d97706" },
                { title: "Market Analysis", desc: "Choose crops based on market demand and price trends", tips: ["Check MSP rates", "Research buyer networks", "Plan crop diversity"], emoji: "📈", spotlight: "#10b981" }
              ].map((tip) => (
                <BentoCard
                  key={tip.title}
                  title={tip.title}
                  description={tip.desc}
                  icon={<span>{tip.emoji}</span>}
                  spotlightColor={tip.spotlight}
                >
                  <div className="space-y-2.5 mt-5 pt-4 border-t border-white/5">
                    {tip.tips.map((item) => (
                      <div key={item} className="flex items-start gap-2.5 text-sm text-slate-200">
                        <span className="text-emerald-400 font-bold mt-0.5">✓</span>
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </BentoCard>
              ))}
            </BentoGrid>
          </div>

          {/* Features Section */}
          <motion.div variants={containerVariants} initial="hidden" whileInView="visible" viewport={{ once: true }} className="mb-20">
            <h2 className="text-3xl font-bold mb-2">Why Choose AgroInsight</h2>
            <p className="text-muted-foreground mb-8">Powerful features designed for modern farmers</p>
            <div className="relative w-full overflow-hidden">
              <FlowingMenu 
                items={[
                  { 
                    link: "#", 
                    text: "Real-Time Monitoring", 
                    image: "https://images.unsplash.com/photo-1563514220-ea979fda5a18?auto=format&fit=crop&w=600&q=80" 
                  },
                  { 
                    link: "#", 
                    text: "Weather Integration", 
                    image: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=600&q=80" 
                  },
                  { 
                    link: "#", 
                    text: "Crop Analytics", 
                    image: "https://images.unsplash.com/photo-1530595467537-0b5996c41f2d?auto=format&fit=crop&w=600&q=80" 
                  },
                  { 
                    link: "#", 
                    text: "Expert Guidance", 
                    image: "https://images.unsplash.com/photo-1595974482597-4b8da8879bc5?auto=format&fit=crop&w=600&q=80" 
                  },
                  { 
                    link: "#", 
                    text: "Market Insights", 
                    image: "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=600&q=80" 
                  },
                  { 
                    link: "#", 
                    text: "Government Schemes", 
                    image: "https://images.unsplash.com/photo-1536240478700-b869070f9279?auto=format&fit=crop&w=600&q=80" 
                  }
                ]} 
                marqueeBgColor="#00d084" 
                marqueeTextColor="#09090b" 
                borderColor="rgba(255, 255, 255, 0.08)"
                speed={12} 
              />
            </div>
          </motion.div>
        </div>
      </main>

      {/* AI Assistant Modal */}
      <AnimatePresence>
        {activeAction === "View Weather" && (
          <WeatherIntelligence onClose={() => setActiveAction(null)} />
        )}
        {activeAction && activeAction !== "View Weather" && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => setActiveAction(null)} />
            <motion.div initial={{ scale: 0.95, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 20 }} className="relative w-full max-w-2xl bg-[#0B1C15]/95 border border-emerald-500/25 rounded-3xl shadow-2xl p-8 backdrop-blur-2xl">
              <button onClick={() => setActiveAction(null)} className="absolute top-6 right-6 p-2 rounded-full bg-white/5 hover:bg-white/10 text-white cursor-pointer"><X className="w-5 h-5" /></button>
              <h3 className="text-2xl font-bold text-white mb-6 flex items-center gap-3"><span className="text-2xl">🌿</span> Agronomic Assistant: <span className="text-emerald-400">{activeAction}</span></h3>
              
              <div className="min-h-[150px] max-h-[60vh] overflow-y-auto pr-2">
                {!loadingAction && !actionResponse && (
                  <div className="space-y-4">
                    {activeAction === "Start Irrigation" && (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm text-muted-foreground mb-1">Region</label>
                          <input type="text" value={formData.region} onChange={e => setFormData({...formData, region: e.target.value})} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white focus:border-primary" />
                        </div>
                        <div>
                          <label className="block text-sm text-muted-foreground mb-1">Soil Moisture (%)</label>
                          <input type="number" value={formData.moisture} onChange={e => setFormData({...formData, moisture: e.target.value})} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white focus:border-primary" />
                        </div>
                      </div>
                    )}
                    {activeAction === "Schedule Spraying" && (
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm text-muted-foreground mb-1">Crop Type</label>
                          <input type="text" value={formData.crop} onChange={e => setFormData({...formData, crop: e.target.value})} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white focus:border-primary" />
                        </div>
                        <div>
                          <label className="block text-sm text-muted-foreground mb-1">Date</label>
                          <input type="date" value={formData.date} onChange={e => setFormData({...formData, date: e.target.value})} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white focus:border-primary" />
                        </div>
                      </div>
                    )}
                    {activeAction === "Check Soil pH" && (
                      <div>
                        <label className="block text-sm text-muted-foreground mb-1">Soil pH Value</label>
                        <input type="number" step="0.1" value={formData.ph} onChange={e => setFormData({...formData, ph: e.target.value})} className="w-full bg-black/40 border border-white/10 rounded-lg p-3 text-white focus:border-primary" />
                      </div>
                    )}
                    <button onClick={handleActionSubmit} className="w-full py-3 mt-4 rounded-xl bg-primary hover:bg-primary/90 text-black font-bold shadow-[0_0_20px_rgba(0,208,132,0.4)]">Execute AI Task</button>
                  </div>
                )}
                {loadingAction && (
                  <div className="h-[200px] flex flex-col items-center justify-center gap-4">
                    <Loader2Icon className="w-12 h-12 text-primary animate-spin" />
                    <p className="text-primary font-medium animate-pulse">Gemini is processing your request...</p>
                  </div>
                )}
                {!loadingAction && actionResponse && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-white/5 p-6 rounded-2xl border border-primary/20">
                    <p className="text-white/90 whitespace-pre-wrap leading-relaxed">{actionResponse}</p>
                    <button onClick={() => setActionResponse(null)} className="mt-6 px-6 py-2 bg-white/10 hover:bg-white/20 rounded-lg text-white font-medium transition-colors">Start Over</button>
                  </motion.div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Loader2Icon(props: any) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
  );
}

function LogOutIcon(props: any) {
  return (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>
  );
}
