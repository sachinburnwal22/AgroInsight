"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import dynamic from "next/dynamic";
import axios from "axios";
import { useAuth } from "@/context/AuthContext";
import { API_BASE_URL } from "@/lib/utils";
import FloatingNavbar from "@/components/ui/FloatingNavbar";
import { SpotlightCard } from "@/components/ui/spotlight-card";
import { 
  Sprout, 
  MapPin, 
  AlertTriangle, 
  Layers, 
  CheckCircle2, 
  CloudRain, 
  Thermometer, 
  Wind, 
  ShoppingBag, 
  ChevronRight, 
  Volume2, 
  Compass, 
  ShieldAlert, 
  CornerDownRight, 
  TrendingUp, 
  BrainCircuit,
  Info
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

// Dynamically import AdvisorMap to disable Server-Side Rendering (Leaflet relies on 'window' global)
const AdvisorMap = dynamic(() => import("@/components/map/AdvisorMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[400px] flex items-center justify-center bg-black/60 rounded-3xl border border-white/10">
      <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
    </div>
  ),
});

interface CropRec {
  crop_name: string;
  suitability_percentage: number;
  yield: string;
  season: string;
  reason: string;
  emoji: string;
}

interface ProductRec {
  product_name: string;
  category: string;
  reason: string;
  shop_product_name: string;
  price: number;
  stock: number;
  image: string;
  shop_id: number;
  shop_name: string;
  shop_position: { x: number; z: number };
}

interface WeatherSnapshot {
  temp: number;
  humidity: number;
  wind_speed: number;
  rain_chance: number;
  precipitation: number;
}

export default function CropAdvisorPage() {
  const { token, user } = useAuth();

  // Location and Geolocation Permission State
  const [coords, setCoords] = useState({ lat: 18.5204, lng: 73.8567 }); // default Pune
  const [regionName, setRegionName] = useState("Maharashtra");
  const [trackingStatus, setTrackingStatus] = useState<"idle" | "tracking" | "success" | "denied">("idle");
  const locationRequested = useRef(false);

  useEffect(() => {
    if (user?.region && trackingStatus !== "success") {
      setRegionName(user.region);
    }
  }, [user?.region, trackingStatus]);

  // Live Weather State
  const [weather, setWeather] = useState<any>({
    temp: 29.5,
    humidity: 58,
    wind_speed: 10.5,
    rain_chance: 8,
    precipitation: 0
  });

  // Threat alert / disaster warning State
  const [activeAlert, setActiveAlert] = useState<any>(null);
  const [loadingAlert, setLoadingAlert] = useState(false);
  const [activeSimulation, setActiveSimulation] = useState<string>("none");

  // Tab views State
  const [activeTab, setActiveTab] = useState<"crops" | "products" | "alert-guide">("crops");

  // Advisor parameters State
  const [soilType, setSoilType] = useState("Loamy");
  const [loadingCrops, setLoadingCrops] = useState(false);
  const [cropRecs, setCropRecs] = useState<CropRec[]>([]);
  const [advisorUpdatedAt, setAdvisorUpdatedAt] = useState<string | null>(null);

  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productRecs, setProductRecs] = useState<ProductRec[]>([]);
  const [productError, setProductError] = useState<string | null>(null);

  // Map layer toggles
  const [mapOverlay, setMapOverlay] = useState<"rain" | "heat" | "none">("none");

  // Request browser notifications permission on mount
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        Notification.requestPermission();
      }
    }
  }, []);

  // Browser Geolocation Permission handler
  const requestLocation = () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      toast.error("Browser Geolocation is not supported.");
      return;
    }

    setTrackingStatus("tracking");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const latitude = pos.coords.latitude;
        const longitude = pos.coords.longitude;
        setCoords({ lat: latitude, lng: longitude });
        setTrackingStatus("success");
        toast.success(`Coordinates captured: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);

        // Update User region name (reverse geocode approximation based on latitude range)
        let resolvedRegion = "Central India";
        if (latitude > 28) resolvedRegion = "Punjab";
        else if (latitude > 24) resolvedRegion = "Uttar Pradesh";
        else if (latitude > 18) resolvedRegion = "Maharashtra";
        else resolvedRegion = "Karnataka";
        setRegionName(resolvedRegion);

        // Send to backend location update
        try {
          const headers = token ? { Authorization: `Bearer ${token}` } : {};
          await axios.post(
            `${API_BASE_URL}/api/location/update`,
            { latitude, longitude, current_region: resolvedRegion },
            { headers }
          );
        } catch (err) {
          console.warn("Could not save user location coordinates in database.", err);
        }

        // Trigger updates based on new coordinates
        const liveSnapshot = await fetchLiveWeather(latitude, longitude);
        fetchWeatherAlerts(latitude, longitude, activeSimulation, resolvedRegion, liveSnapshot || undefined);
      },
      (err) => {
        console.warn("Could not retrieve browser location", err);
        setTrackingStatus(err.code === err.PERMISSION_DENIED ? "denied" : "idle");
        toast.error(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Allow location access in your browser settings to show your position on the map."
            : err.code === err.POSITION_UNAVAILABLE
              ? "Your current location is unavailable. Using the default map location."
              : "The location request timed out. Use Request Live GPS to try again."
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  useEffect(() => {
    if (locationRequested.current) return;
    locationRequested.current = true;
    requestLocation();
    // Request location once on initial page load; the button remains available for retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live Weather Fetcher
  const fetchLiveWeather = async (
    latitude: number,
    longitude: number
  ): Promise<WeatherSnapshot | null> => {
    const parseSnapshot = (payload: any): WeatherSnapshot | null => {
      if (!payload) return null;
      const values = [
        payload.temp,
        payload.humidity,
        payload.wind_speed,
        payload.rain_chance,
        payload.precipitation
      ];
      if (!values.every((value) => typeof value === "number" && Number.isFinite(value))) {
        return null;
      }
      return {
        temp: payload.temp,
        humidity: payload.humidity,
        wind_speed: payload.wind_speed,
        rain_chance: payload.rain_chance,
        precipitation: payload.precipitation
      };
    };

    let backendFallback: WeatherSnapshot | null = null;
    try {
      const res = await axios.get(`${API_BASE_URL}/api/weather/live`, {
        params: { latitude, longitude }
      });
      if (res.data?.status === "success") {
        const snapshot = parseSnapshot(res.data);
        if (snapshot) {
          setWeather(snapshot);
          return snapshot;
        }
      } else if (res.data?.status === "mock_success") {
        backendFallback = parseSnapshot(res.data);
      }
    } catch (err) {
      console.warn("Backend live weather fetch failed, trying direct Open-Meteo fallback", err);
    }

    // Fallback: query Open-Meteo directly from the browser (avoids Render shared-IP rate limits)
    try {
      const meteoRes = await axios.get("https://api.open-meteo.com/v1/forecast", {
        params: {
          latitude,
          longitude,
          current_weather: "true",
          hourly: "relative_humidity_2m,precipitation_probability,precipitation",
          timezone: "auto"
        },
        timeout: 8000
      });
      const current = meteoRes.data?.current_weather;
      const hourly = meteoRes.data?.hourly;
      if (current && hourly?.time?.length) {
        const currentMs = new Date(current.time).getTime();
        let bestIdx = 0;
        let bestDiff = Infinity;
        for (let i = 0; i < hourly.time.length; i++) {
          const diff = Math.abs(new Date(hourly.time[i]).getTime() - currentMs);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestIdx = i;
          }
        }
        const snapshot = parseSnapshot({
          temp: Number(current.temperature),
          wind_speed: Number(current.windspeed),
          humidity: Number(hourly.relative_humidity_2m?.[bestIdx]),
          rain_chance: Number(hourly.precipitation_probability?.[bestIdx]),
          precipitation: Number(hourly.precipitation?.[bestIdx])
        });
        if (snapshot) {
          setWeather(snapshot);
          return snapshot;
        }
      }
    } catch (err) {
      console.warn("Direct Open-Meteo fallback failed", err);
    }

    if (backendFallback) {
      setWeather(backendFallback);
      return backendFallback;
    }

    return null;
  };

  // Weather Threat and AI advice Fetcher
  const fetchWeatherAlerts = async (
    latitude: number,
    longitude: number,
    simType: string,
    region: string,
    weatherSnapshot?: WeatherSnapshot
  ) => {
    const activeWeather = weatherSnapshot || weather;
    setLoadingAlert(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/api/weather/alerts`, {
        params: {
          latitude,
          longitude,
          simulate: simType === "none" ? "" : simType,
          region,
          temp: activeWeather.temp,
          wind_speed: activeWeather.wind_speed,
          humidity: activeWeather.humidity,
          rain_chance: activeWeather.rain_chance
        }
      });

      if (res.data.status === "success") {
        const alertObj = res.data.alert_active ? res.data : null;
        setActiveAlert(alertObj);

        // Trigger sound warning and notification on threat discovery
        if (alertObj) {
          playWarningSound(alertObj.severity);
          sendBrowserNotification(alertObj.alert_type, alertObj.message);
          toast.warning(`DISASTER WARNING: ${alertObj.alert_type} detected.`);
          setActiveTab("alert-guide"); // Switch to guide tab automatically
        }
      }
    } catch (err) {
      console.error("Alerts lookup failed", err);
    } finally {
      setLoadingAlert(false);
    }
  };

  // Web Audio Warning Sound Synthesizer
  const playWarningSound = (severity: string) => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (severity === "severe") {
        // Red alert alarm (double sharp beep)
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(800, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.01, audioCtx.currentTime + 0.18);

        osc.frequency.setValueAtTime(800, audioCtx.currentTime + 0.28);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime + 0.28);
        gain.gain.setValueAtTime(0.01, audioCtx.currentTime + 0.46);

        osc.start();
        osc.stop(audioCtx.currentTime + 0.5);
      } else {
        // Moderate alert (calm upward sweep)
        osc.type = "sine";
        osc.frequency.setValueAtTime(400, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(600, audioCtx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.01, audioCtx.currentTime + 0.3);

        osc.start();
        osc.stop(audioCtx.currentTime + 0.35);
      }
    } catch (err) {
      console.warn("Failed to trigger alert synthesizer audio", err);
    }
  };

  // HTML5 push notification warning
  const sendBrowserNotification = (title: string, message: string) => {
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "granted") {
        new Notification(`AgroInsight: ${title}`, {
          body: message,
          icon: "/favicon.ico"
        });
      }
    }
  };

  // Run crop advisor calculations
  const runCropAdvisor = async () => {
    setLoadingCrops(true);
    setCropRecs([]);
    setProductRecs([]);
    setAdvisorUpdatedAt(null);

    try {
      const liveWeather = await fetchLiveWeather(coords.lat, coords.lng);
      if (!liveWeather) {
        throw new Error("Live weather is unavailable. Check your internet connection and try again.");
      }

      const res = await axios.get(`${API_BASE_URL}/api/crop/recommendations`, {
        params: {
          latitude: coords.lat,
          longitude: coords.lng,
          soil_type: soilType,
          region: regionName,
          temp: liveWeather.temp,
          humidity: liveWeather.humidity,
          wind_speed: liveWeather.wind_speed,
          rain_chance: liveWeather.rain_chance,
          precipitation: liveWeather.precipitation
        }
      });

      if (res.data.status === "success") {
        setCropRecs(res.data.data);
        setAdvisorUpdatedAt(res.data.generated_at);
        setActiveTab("crops");
        toast.success("Recommendations generated from your current weather and soil inputs.");

        // Automatically fetch pesticides and matching products
        const cropNames = res.data.data.map((c: CropRec) => c.crop_name).join(",");
        fetchProductRecommendations(cropNames);
      }
    } catch (err) {
      console.warn("AI recommendations query failed", err);
      let message = "Failed to generate recommendations.";
      if (axios.isAxiosError(err)) {
        const responseData = err.response?.data;
        const errors = responseData?.errors;
        const validationMessage =
          errors && typeof errors === "object"
            ? Object.values(errors).flat().join(" ")
            : "";
        message =
          validationMessage ||
          responseData?.message ||
          "Check the backend server and Gemini API configuration.";
      } else if (err instanceof Error) {
        message = err.message;
      }
      toast.error(message);
    } finally {
      setLoadingCrops(false);
    }
  };

  // Pesticide & matching shops fetcher
  const fetchProductRecommendations = async (cropsList: string) => {
    setLoadingProducts(true);
    setProductError(null);
    try {
      const res = await axios.get(`${API_BASE_URL}/api/product/recommendations`, {
        params: { crops: cropsList }
      });
      if (res.data.status === "success") {
        setProductRecs(res.data.data);
      }
    } catch (err) {
      console.warn("Pesticides lookup failed", err);
      setProductError("Could not load matching supplies from AI right now.");
    } finally {
      setLoadingProducts(false);
    }
  };

  // Refresh alert state when simulation toggles
  const handleSimulationChange = (type: string) => {
    setActiveSimulation(type);
    if (type === "none") {
      setActiveAlert(null);
      toast.info("Disaster simulation deactivated.");
    } else {
      fetchWeatherAlerts(coords.lat, coords.lng, type, regionName);
    }
  };

  // Set default weather and location queries on load
  useEffect(() => {
    fetchLiveWeather(coords.lat, coords.lng);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#07130F] via-[#0B1C15] to-[#07130F] text-foreground overflow-hidden">
      {/* Floating Navbar */}
      <FloatingNavbar />

      <main className="pt-28 pb-16 px-4 md:px-8 max-w-7xl mx-auto flex flex-col space-y-8 relative z-10">
        
        {/* Advisory Header Card with Cursor Spotlight */}
        <SpotlightCard className="p-6 md:p-7" spotlightColor="rgba(16, 185, 129, 0.25)" tilt={false}>
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-emerald-500/70 via-amber-400/40 to-transparent" />
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-5">
            <div className="text-left space-y-2">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/12 border border-emerald-500/25 rounded-full text-[11px] font-semibold tracking-wide text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  AI Advisor Center
                </span>
                <span className="text-xs text-muted-foreground">Live Telemetry &middot; {regionName}</span>
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight flex items-center gap-2.5">
                <span>🛡️</span>
                <span>Crop &amp; <span className="text-emerald-400">Safety</span> Advisor</span>
              </h1>
              <p className="text-sm text-slate-300/90 max-w-2xl">
                Precision farming command center integrating live geolocation, extreme weather threat monitors, and Gemini-guided crop diagnostics.
              </p>
            </div>

            {/* Location Access Trigger */}
            <div className="flex items-center gap-3">
              <motion.button
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={requestLocation}
                disabled={trackingStatus === "tracking"}
                className={`px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 select-none border transition-all cursor-pointer shadow-lg ${
                  trackingStatus === "success" 
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300" 
                    : "bg-emerald-500 hover:bg-emerald-400 text-[#05130d] border-transparent shadow-emerald-950/50"
                }`}
              >
                <MapPin className="w-4 h-4" />
                <span>
                  {trackingStatus === "tracking" ? "Tracking..." : trackingStatus === "success" ? "Location Logged" : "Request Live GPS"}
                </span>
              </motion.button>
            </div>
          </div>
        </SpotlightCard>

        {/* Extreme weather Warning banner if alert active */}
        <AnimatePresence>
          {activeAlert && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.98 }}
              className={`p-5 rounded-3xl border flex flex-col md:flex-row items-center gap-5 justify-between relative overflow-hidden backdrop-blur-2xl shadow-xl z-20 ${
                activeAlert.severity === "severe" 
                  ? "bg-rose-950/40 border-rose-500/40 shadow-rose-950/20" 
                  : "bg-amber-950/40 border-amber-500/40 shadow-amber-950/20"
              }`}
            >
              <div className="flex items-center gap-4 text-left">
                <div className={`p-4 rounded-2xl flex items-center justify-center ${
                  activeAlert.severity === "severe" ? "bg-rose-500/15 text-rose-400" : "bg-amber-500/15 text-amber-400"
                }`}>
                  <ShieldAlert className="w-8 h-8 animate-bounce" />
                </div>
                <div className="space-y-1">
                  <h4 className={`font-black text-sm tracking-widest font-mono uppercase ${
                    activeAlert.severity === "severe" ? "text-rose-400" : "text-amber-400"
                  }`}>
                    {activeAlert.alert_type} Active
                  </h4>
                  <p className="text-xs text-white/95 max-w-2xl leading-relaxed">
                    {activeAlert.message}
                  </p>
                </div>
              </div>
              
              <button
                onClick={() => {
                  setActiveTab("alert-guide");
                  const element = document.getElementById("advisory-tabs");
                  element?.scrollIntoView({ behavior: "smooth" });
                }}
                className={`px-4.5 py-2.5 rounded-xl font-mono text-[10px] font-black uppercase tracking-widest border transition-all cursor-pointer select-none flex items-center gap-1 flex-shrink-0 ${
                  activeAlert.severity === "severe" 
                    ? "bg-rose-500 hover:bg-rose-600 border-rose-500 text-white" 
                    : "bg-amber-500 hover:bg-amber-600 border-amber-500 text-black"
                }`}
              >
                <span>Read AI Guide</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 2-Column Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
          
          {/* LEFT AREA: Weather Feed, Map & Simulation (3/5 width) */}
          <div className="lg:col-span-3 space-y-8">
            
            {/* Live Weather Metrics Feed with Cursor Spotlight & 3D Tilt */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "Temp", value: `${weather.temp.toFixed(1)}°C`, icon: Thermometer, iconClass: "text-amber-300 bg-amber-500/12 border-amber-500/25", spot: "rgba(245, 158, 11, 0.25)", delay: 0.05 },
                { label: "Rain Chance", value: `${weather.rain_chance}%`, icon: CloudRain, iconClass: "text-sky-400 bg-sky-500/12 border-sky-500/25", spot: "rgba(14, 165, 233, 0.25)", delay: 0.1 },
                { label: "Wind Speed", value: `${weather.wind_speed.toFixed(1)} km/h`, icon: Wind, iconClass: "text-emerald-400 bg-emerald-500/12 border-emerald-500/25", spot: "rgba(16, 185, 129, 0.25)", delay: 0.15 },
                { label: "Humidity", value: `${weather.humidity}%`, icon: Layers, iconClass: "text-teal-300 bg-teal-500/12 border-teal-500/25", spot: "rgba(20, 184, 166, 0.25)", delay: 0.2 },
              ].map((metric) => {
                const MIcon = metric.icon;
                return (
                  <SpotlightCard
                    key={metric.label}
                    className="p-4 rounded-2xl"
                    spotlightColor={metric.spot}
                    delay={metric.delay}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`p-2.5 rounded-xl border ${metric.iconClass} shrink-0`}>
                        <MIcon className="w-4 h-4" />
                      </div>
                      <div className="text-left min-w-0">
                        <span className="text-[11px] font-medium text-slate-400 block leading-tight">{metric.label}</span>
                        <span className="text-lg font-bold text-white tracking-tight">{metric.value}</span>
                      </div>
                    </div>
                  </SpotlightCard>
                );
              })}
            </div>

            {/* Interactive Threat Simulator Control */}
            <SpotlightCard className="p-6 text-left space-y-4" spotlightColor="rgba(245, 158, 11, 0.22)" delay={0.1}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-500/12 border border-amber-500/25 text-amber-400">
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-white tracking-tight">
                    Disaster Simulator
                  </h4>
                </div>
                <span className="text-[11px] font-medium text-muted-foreground">Interactive Test</span>
              </div>
              <p className="text-xs text-slate-300/85 leading-relaxed">
                Click any condition below to simulate extreme weather threats, trigger browser warnings, play synthesized alert sweeps, and generate crop prevention guides.
              </p>
              
              <div className="flex flex-wrap gap-2.5">
                {[
                  { name: "clear", label: "Clear Sky", value: "none", color: "border-white/10 bg-white/5 text-slate-300" },
                  { name: "flood", label: "Flood Alert", value: "flood", color: "border-sky-500/30 bg-sky-500/10 text-sky-300" },
                  { name: "cyclone", label: "Cyclone Alert", value: "cyclone", color: "border-rose-500/30 bg-rose-500/10 text-rose-300" },
                  { name: "heatwave", label: "Heatwave", value: "heatwave", color: "border-amber-500/30 bg-amber-500/10 text-amber-300" },
                  { name: "drought", label: "Drought Warning", value: "drought", color: "border-orange-600/30 bg-orange-600/10 text-orange-300" }
                ].map((sim) => (
                  <motion.button
                    key={sim.name}
                    whileHover={{ scale: 1.04, y: -1 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => handleSimulationChange(sim.value)}
                    className={`px-3.5 py-2 border rounded-xl text-xs font-semibold transition-all select-none cursor-pointer hover:brightness-110 ${sim.color} ${
                      activeSimulation === sim.value ? "ring-2 ring-emerald-400/80 shadow-lg" : ""
                    }`}
                  >
                    {sim.label}
                  </motion.button>
                ))}
              </div>
            </SpotlightCard>

            {/* Interactive Map Layout Panel */}
            <SpotlightCard className="p-6 flex flex-col space-y-4" tilt={false} delay={0.15}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-400">
                    <Compass className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-white tracking-tight">
                    Disaster Zone Map
                  </h4>
                </div>
                
                {/* Map Overlay Selector */}
                <div className="flex items-center gap-1 bg-[#07130F]/80 border border-white/10 rounded-xl p-1">
                  <button 
                    onClick={() => setMapOverlay("none")} 
                    className={`px-3 py-1 text-xs font-medium rounded-lg cursor-pointer transition-colors ${mapOverlay === "none" ? "bg-emerald-500 text-[#05130d] font-bold" : "text-slate-400 hover:text-white"}`}
                  >
                    Off
                  </button>
                  <button 
                    onClick={() => setMapOverlay("rain")} 
                    className={`px-3 py-1 text-xs font-medium rounded-lg cursor-pointer transition-colors ${mapOverlay === "rain" ? "bg-emerald-500 text-[#05130d] font-bold" : "text-slate-400 hover:text-white"}`}
                  >
                    Rain
                  </button>
                  <button 
                    onClick={() => setMapOverlay("heat")} 
                    className={`px-3 py-1 text-xs font-medium rounded-lg cursor-pointer transition-colors ${mapOverlay === "heat" ? "bg-emerald-500 text-[#05130d] font-bold" : "text-slate-400 hover:text-white"}`}
                  >
                    Thermal
                  </button>
                </div>
              </div>

              {/* Dynamic Leaflet component container */}
              <div className="w-full h-[360px] md:h-[420px] rounded-2xl overflow-hidden relative z-0 border border-white/10">
                <AdvisorMap 
                  latitude={coords.lat} 
                  longitude={coords.lng} 
                  isLiveLocation={trackingStatus === "success"}
                  threatType={activeAlert ? activeAlert.alert_type : null}
                  overlayType={mapOverlay}
                />
              </div>
            </SpotlightCard>

          </div>

          {/* RIGHT AREA: Crop recommendation parameters & tabbed advisor outputs (2/5 width) */}
          <div className="lg:col-span-2 space-y-8">
            
            {/* Input params controller card */}
            <SpotlightCard className="p-6 text-left space-y-5" delay={0.1}>
              <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-500/12 border border-emerald-500/25 text-emerald-400">
                    <Sprout className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-white tracking-tight">
                    Advisor Configuration
                  </h4>
                </div>
                <span className="text-[11px] font-medium text-emerald-400">Gemini AI</span>
              </div>

              {/* Selectors */}
              <div className="space-y-4 text-sm text-slate-200">
                <div className="space-y-2">
                  <label className="block font-medium text-slate-400 text-xs">Soil Class</label>
                  <select
                    value={soilType}
                    onChange={(e) => setSoilType(e.target.value)}
                    className="w-full bg-[#07130F]/80 border border-white/10 rounded-xl px-3.5 py-3 text-white text-sm focus:outline-none focus:border-emerald-500/60 transition-colors"
                  >
                    <option value="Clay">Clay Soil (Black Cotton)</option>
                    <option value="Loamy">Loamy Soil (Fertile Riverbeds)</option>
                    <option value="Sandy">Sandy Soil (Dry Coastal)</option>
                    <option value="Sandy-Loam">Sandy-Loam (Medium drain)</option>
                    <option value="Red">Red Soil (Iron-rich)</option>
                  </select>
                </div>
                
                <div className="space-y-2">
                  <label className="block font-medium text-slate-400 text-xs">Location Region</label>
                  <input
                    type="text"
                    value={regionName}
                    onChange={(e) => setRegionName(e.target.value)}
                    className="w-full bg-[#07130F]/80 border border-white/10 rounded-xl px-3.5 py-3 text-white text-sm focus:outline-none focus:border-emerald-500/60 transition-colors"
                    placeholder="e.g. Maharashtra"
                  />
                </div>
              </div>

              {/* Run button */}
              <motion.button
                whileHover={{ scale: 1.02, y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={runCropAdvisor}
                disabled={loadingCrops || trackingStatus === "tracking"}
                className="w-full py-4 bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 bg-[length:200%_auto] hover:bg-right text-[#05130d] font-bold text-sm uppercase tracking-wider rounded-2xl shadow-lg shadow-emerald-950/50 transition-all duration-500 select-none cursor-pointer disabled:opacity-50"
              >
                {loadingCrops || trackingStatus === "tracking" ? (
                  <div className="flex items-center justify-center gap-2">
                    <div className="w-4 h-4 border-2 border-[#05130d] border-t-transparent rounded-full animate-spin" />
                    <span>{trackingStatus === "tracking" ? "Locating Farm..." : "Fetching Live Weather & Analyzing..."}</span>
                  </div>
                ) : (
                  <span>Query AI Advisor</span>
                )}
              </motion.button>
              {advisorUpdatedAt && (
                <p className="text-center text-[11px] text-slate-400">
                  Live weather and recommendations updated at {new Date(advisorUpdatedAt).toLocaleTimeString()}
                </p>
              )}
            </SpotlightCard>

            {/* TAB OUTLET CARD */}
            <SpotlightCard id="advisory-tabs" className="p-6 flex flex-col min-h-[460px] text-left" tilt={false} delay={0.18}>
              
              {/* Tabs selector */}
              <div className="flex border-b border-white/5 gap-4 mb-5">
                {[
                  { id: "crops", label: "Crops" },
                  { id: "products", label: "Supplies" },
                  { id: "alert-guide", label: "Safety Guide", badge: activeAlert ? "!" : null }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`pb-2.5 font-mono text-[10px] font-black uppercase tracking-widest transition-all relative cursor-pointer select-none ${
                      activeTab === tab.id ? "text-primary font-extrabold" : "text-slate-500 hover:text-white"
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.badge && (
                      <span className="ml-1 px-1 bg-rose-500 text-white rounded font-sans text-[8px] animate-ping">
                        {tab.badge}
                      </span>
                    )}
                    {activeTab === tab.id && (
                      <motion.div layoutId="tab-underline" className="absolute bottom-0 inset-x-0 h-0.5 bg-primary" />
                    )}
                  </button>
                ))}
              </div>

              {/* Tab Display Area */}
              <div className="flex-1 flex flex-col justify-start overflow-y-auto max-h-[380px] scrollbar-thin scrollbar-thumb-white/5 scrollbar-track-transparent">
                
                {/* 1. CROPS RECOMMENDATIONS LIST */}
                {activeTab === "crops" && (
                  <div className="space-y-4">
                    {cropRecs.length === 0 ? (
                      <div className="h-44 flex flex-col items-center justify-center text-center text-muted-foreground text-xs gap-1 opacity-70">
                        <BrainCircuit className="w-8 h-8 text-primary/30 animate-pulse mb-1" />
                        <span>No Crop recommendations loaded.</span>
                        <span>Select soil and click Query AI Advisor.</span>
                      </div>
                    ) : (
                      cropRecs.map((crop, idx) => (
                        <div key={crop.crop_name} className="p-4.5 bg-white/5 border border-white/5 rounded-2xl flex items-center gap-4 group hover:border-primary/20 transition-all duration-300 relative overflow-hidden">
                          {/* Percent Suitability Circle */}
                          <div className="w-14 h-14 rounded-full bg-black/40 border border-primary/20 flex flex-col items-center justify-center flex-shrink-0 relative">
                            <span className="text-xs font-black text-primary leading-none font-mono">{crop.suitability_percentage}%</span>
                            <span className="text-[7px] text-slate-500 uppercase tracking-widest font-mono mt-0.5">Fit</span>
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-lg leading-none">{crop.emoji}</span>
                              <h4 className="font-extrabold text-sm text-white">{crop.crop_name}</h4>
                            </div>
                            <p className="text-[10px] text-slate-400 mt-1 leading-normal">
                              {crop.reason}
                            </p>
                            <div className="flex gap-4 text-[9px] font-mono text-slate-500 mt-2 border-t border-white/5 pt-1.5">
                              <span>Season: <b className="text-slate-300">{crop.season}</b></span>
                              <span>Est Yield: <b className="text-slate-300">{crop.yield}</b></span>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* 2. MATCHED MARKET SUPPLIES */}
                {activeTab === "products" && (
                  <div className="space-y-4">
                    {loadingProducts ? (
                      <div className="h-44 flex flex-col items-center justify-center gap-3">
                        <div className="w-8 h-8 border-3 border-primary/20 border-t-primary rounded-full animate-spin" />
                        <span className="text-[9px] font-mono text-slate-500 uppercase tracking-widest">Matching database items...</span>
                      </div>
                    ) : productError ? (
                      <div className="h-44 flex flex-col items-center justify-center text-center text-muted-foreground text-xs gap-2">
                        <ShoppingBag className="w-8 h-8 text-amber-400/60 mb-1" />
                        <span className="text-amber-300">{productError}</span>
                        {cropRecs.length > 0 && (
                          <button
                            onClick={() => fetchProductRecommendations(cropRecs.map((c) => c.crop_name).join(","))}
                            className="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 rounded-lg text-[10px] font-mono font-bold uppercase cursor-pointer"
                          >
                            Retry Supplies
                          </button>
                        )}
                      </div>
                    ) : productRecs.length === 0 ? (
                      <div className="h-44 flex flex-col items-center justify-center text-center text-muted-foreground text-xs gap-1 opacity-70">
                        <ShoppingBag className="w-8 h-8 text-primary/30 animate-pulse mb-1" />
                        <span>No supply matching matches found.</span>
                        <span>Complete Crop recommendation query first.</span>
                      </div>
                    ) : (
                      productRecs.map((prod) => (
                        <div key={prod.product_name} className="p-4 bg-white/5 border border-white/5 rounded-2xl flex flex-col gap-3 group hover:border-accent/20 transition-all">
                          <div className="flex items-start justify-between">
                            <div className="min-w-0 text-left">
                              <span className="px-1.5 py-0.5 bg-accent/10 border border-accent/20 rounded font-mono text-[8px] font-bold text-accent uppercase tracking-wider">
                                {prod.category}
                              </span>
                              <h4 className="font-bold text-xs text-white truncate mt-1">{prod.product_name}</h4>
                            </div>
                            <span className="text-xs font-black text-primary">₹{prod.price}</span>
                          </div>
                          
                          <p className="text-[9px] text-slate-400 leading-normal">
                            {prod.reason}
                          </p>

                          <div className="h-[1px] bg-white/5" />

                          <div className="flex items-center justify-between">
                            <div className="flex flex-col text-left">
                              <span className="text-[8px] font-mono text-slate-500 uppercase tracking-wider">Available at shop</span>
                              <span className="text-[10px] font-extrabold text-white">🌾 {prod.shop_name}</span>
                            </div>

                            {/* Direct Navigate to 3D Stall Link */}
                            <Link
                              href={`/market?targetShopId=${prod.shop_id}&productName=${encodeURIComponent(prod.shop_product_name || prod.product_name)}`}
                              className="flex-shrink-0"
                            >
                              <button className="px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-lg text-[9px] font-mono font-bold uppercase transition-all select-none cursor-pointer flex items-center gap-0.5">
                                <span>Navigate 3D</span>
                                <CornerDownRight className="w-3 h-3" />
                              </button>
                            </Link>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* 3. AI DISASTER PREVENTION MANUAL */}
                {activeTab === "alert-guide" && (
                  <div className="space-y-4">
                    {loadingAlert ? (
                      <div className="h-44 flex flex-col items-center justify-center gap-3">
                        <div className="w-8 h-8 border-3 border-rose-500/20 border-t-rose-500 rounded-full animate-spin" />
                        <span className="text-[9px] font-mono text-rose-400 uppercase tracking-widest animate-pulse">Gemini threat mapping...</span>
                      </div>
                    ) : !activeAlert ? (
                      <div className="h-44 flex flex-col items-center justify-center text-center text-muted-foreground text-xs gap-1 opacity-70">
                        <Info className="w-8 h-8 text-slate-600 mb-1" />
                        <span>No threat alert guidelines active.</span>
                        <span>Use simulator panel to test.</span>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-4 bg-rose-950/20 border border-rose-500/20 rounded-2xl text-left">
                          <h5 className="text-[10px] font-mono text-rose-400 uppercase tracking-widest font-black mb-1.5">
                            AI Disaster Diagnostics
                          </h5>
                          <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                            {activeAlert.ai_prevention_guide}
                          </p>
                        </div>

                        <div className="p-4 bg-blue-950/10 border border-blue-500/20 rounded-2xl text-left font-mono text-[9px] text-blue-400 uppercase tracking-widest">
                          🛡️ Advisory Locked // Synced GPS
                        </div>
                      </div>
                    )}
                  </div>
                )}

              </div>
            </SpotlightCard>

          </div>

        </div>

      </main>
    </div>
  );
}
