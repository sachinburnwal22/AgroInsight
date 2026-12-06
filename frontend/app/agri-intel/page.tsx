"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import axios from "axios";
import { useAuth } from "@/context/AuthContext";
import { API_BASE_URL } from "@/lib/utils";
import FloatingNavbar from "@/components/ui/FloatingNavbar";
import {
  Newspaper,
  BookOpen,
  Search,
  Filter,
  MapPin,
  Calendar,
  Sparkles,
  Bookmark,
  Volume2,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  Info,
  CheckCircle,
  HelpCircle,
  ArrowUpRight,
  RefreshCw,
  MessageSquare
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

// Multi-language UI translations dictionary
const translations: { [key: string]: { [key: string]: string } } = {
  English: {
    title: "AgriIntel Center",
    subtitle: "Real-time AI-powered agricultural command center",
    breaking: "BREAKING:",
    searchPlaceholder: "Search news, schemes or alerts...",
    filters: "Filters",
    stateLabel: "State",
    cropLabel: "Crop",
    categoryLabel: "Category",
    resetFilters: "Reset Filters",
    tabNews: "Live News & AI Insights",
    tabSchemes: "Government Schemes",
    trending: "Trending Agricultural Topics",
    readMore: "Read Full Article & AI Summary",
    applyNow: "Apply Online",
    benefits: "Benefits Offered",
    eligibility: "Eligibility Criteria",
    aiExplainer: "AI Explainer",
    stateAvailable: "State Availability",
    noNews: "No agricultural news found matching the criteria.",
    noSchemes: "No government schemes found matching the criteria.",
    savedOnly: "Saved Articles Only",
    recommendedTitle: "AI Advisor Recommendations",
    recommendedSubtitle: "Based on your region and crops",
  },
  Hindi: {
    title: "एग्री-इंटेल केंद्र",
    subtitle: "वास्तविक समय एआई-संचालित कृषि कमान केंद्र",
    breaking: "ताज़ा खबर:",
    searchPlaceholder: "समाचार, योजनाएं या अलर्ट खोजें...",
    filters: "फिल्टर",
    stateLabel: "राज्य",
    cropLabel: "फसल",
    categoryLabel: "श्रेणी",
    resetFilters: "फिल्टर हटाएं",
    tabNews: "लाइव समाचार और एआई अंतर्दृष्टि",
    tabSchemes: "सरकारी योजनाएं",
    trending: "प्रचलित कृषि विषय",
    readMore: "पूरा लेख और एआई सारांश पढ़ें",
    applyNow: "ऑनलाइन आवेदन करें",
    benefits: "प्रदान किए जाने वाले लाभ",
    eligibility: "पात्रता मानदंड",
    aiExplainer: "एआई स्पष्टीकरण",
    stateAvailable: "राज्य उपलब्धता",
    noNews: "मापदंड से मेल खाते कोई कृषि समाचार नहीं मिले।",
    noSchemes: "मापदंड से मेल खाती कोई सरकारी योजनाएं नहीं मिलीं।",
    savedOnly: "केवल सहेजे गए लेख",
    recommendedTitle: "एआई सलाहकार सिफारिशें",
    recommendedSubtitle: "आपके क्षेत्र और फसलों के आधार पर",
  },
  Punjabi: {
    title: "ਐਗਰੀ-ਇੰਟੈੱਲ ਕੇਂਦਰ",
    subtitle: "ਰੀਅਲ-ਟਾਈਮ ਏਆਈ-ਸੰਚਾਲਿਤ ਖੇਤੀਬਾੜੀ ਕਮਾਂਡ ਕੇਂਦਰ",
    breaking: "ਤਾਜ਼ਾ ਖ਼ਬਰ:",
    searchPlaceholder: "ਖ਼ਬਰਾਂ, ਯੋਜਨਾਵਾਂ ਜਾਂ ਅਲਰਟ ਲੱਭੋ...",
    filters: "ਫਿਲਟਰ",
    stateLabel: "ਰਾਜ",
    cropLabel: "ਫਸਲ",
    categoryLabel: "ਸ਼੍ਰੇਣੀ",
    resetFilters: "ਫਿਲਟਰ ਹਟਾਓ",
    tabNews: "ਲਾਈਵ ਖ਼ਬਰਾਂ ਅਤੇ ਏਆਈ ਸੂਝ-ਬੂਝ",
    tabSchemes: "ਸਰਕਾਰੀ ਯੋਜਨਾਵਾਂ",
    trending: "ਪ੍ਰਚਲਿਤ ਖੇਤੀਬਾੜੀ ਵਿਸ਼ੇ",
    readMore: "ਪੂਰਾ ਲੇਖ ਅਤੇ ਏਆਈ ਸਾਰਾਂਸ਼ ਪੜ੍ਹੋ",
    applyNow: "ਆਨਲਾਈਨ ਅਪਲਾਈ ਕਰੋ",
    benefits: "ਮਿਲਣ ਵਾਲੇ ਲਾਭ",
    eligibility: "ਪਾਤਰਤਾ ਮਾਪਦੰਡ",
    aiExplainer: "ਏਆਈ ਸਪਸ਼ਟੀਕਰਨ",
    stateAvailable: "ਰਾਜ ਉਪਲਬਧਤਾ",
    noNews: "ਮਾਪਦੰਡ ਨਾਲ ਮੇਲ ਖਾਂਦੀਆਂ ਕੋਈ ਖੇਤੀਬਾੜੀ ਖ਼ਬਰਾਂ ਨਹੀਂ ਮਿਲੀਆਂ।",
    noSchemes: "ਮਾਪਦੰਡ ਨਾਲ ਮੇਲ ਖਾਂਦੀਆਂ ਕੋਈ ਸਰਕਾਰੀ ਯੋਜਨਾਵਾਂ ਨਹੀਂ ਮਿਲੀਆਂ।",
    savedOnly: "ਸਿਰਫ਼ ਬੁੱਕਮਾਰਕ ਕੀਤੀਆਂ ਖ਼ਬਰਾਂ",
    recommendedTitle: "ਏਆਈ ਸਲਾਹਕਾਰ ਸਿਫਾਰਸ਼ਾਂ",
    recommendedSubtitle: "ਤੁਹਾਡੇ ਖੇਤਰ ਅਤੇ ਫਸਲਾਂ ਦੇ ਅਧਾਰ ਤੇ",
  },
  Bengali: {
    title: "এগ্রি-ইন্টেল সেন্টার",
    subtitle: "রিয়েল-টাইম এআই-চালিত কৃষি কমান্ড সেন্টার",
    breaking: "ব্রেকিং নিউজ:",
    searchPlaceholder: "খবর, প্রকল্প বা অ্যালার্ট খুঁজুন...",
    filters: "ফিল্টার",
    stateLabel: "রাজ্য",
    cropLabel: "ফসল",
    categoryLabel: "বিভাগ",
    resetFilters: "ফিল্টার মুছুন",
    tabNews: "লাইভ খবর ও এআই অন্তর্দৃষ্টি",
    tabSchemes: "সরকারি প্রকল্পসমূহ",
    trending: "চলতি কৃষি বিষয়াবলী",
    readMore: "সম্পূর্ণ নিবন্ধ ও এআই সারাংশ পড়ুন",
    applyNow: "অনলাইনে আবেদন করুন",
    benefits: "প্রদেয় সুবিধাসমূহ",
    eligibility: "যোগ্যতার মানদণ্ড",
    aiExplainer: "এআই ব্যাখ্যা",
    stateAvailable: "রাজ্য প্রাপ্যতা",
    noNews: "নির্ধারিত মানদণ্ডের সাথে মেলে এমন কোনো কৃষি খবর পাওয়া যায়নি।",
    noSchemes: "নির্ধারিত মানদণ্ডের সাথে মেলে এমন কোনো সরকারি প্রকল্প পাওয়া যায়নি।",
    savedOnly: "শুধুমাত্র সংরক্ষিত নিবন্ধ",
    recommendedTitle: "এআই উপদেষ্টা সুপারিশ",
    recommendedSubtitle: "আপনার অঞ্চল ও ফসলের ভিত্তিতে",
  },
  Tamil: {
    title: "அக்ரி-இன்டெல் மையம்",
    subtitle: "உண்நேர ஏஐ-இயங்கும் விவசாய கட்டுப்பாட்டு மையம்",
    breaking: "முக்கிய செய்தி:",
    searchPlaceholder: "செய்திகள், திட்டங்கள் அல்லது எச்சரிக்கைகளைத் தேடுங்கள்...",
    filters: "வடிப்பான்கள்",
    stateLabel: "மாநிலம்",
    cropLabel: "பயிர்",
    categoryLabel: "வகை",
    resetFilters: "வடிப்பான்களை நீக்கு",
    tabNews: "நேரடி செய்திகள் & ஏஐ நுண்ணறிவு",
    tabSchemes: "அரசு திட்டங்கள்",
    trending: "பிரபலமான விவசாய தலைப்புகள்",
    readMore: "முழு கட்டுரை மற்றும் ஏஐ சுருக்கத்தைப் படியுங்கள்",
    applyNow: "ஆன்லைனில் விண்ணப்பிக்கவும்",
    benefits: "வழங்கப்படும் நன்மைகள்",
    eligibility: "தகுதி வரம்புகள்",
    aiExplainer: "ஏஐ விளக்கம்",
    stateAvailable: "மாநில கிடைக்கும் தன்மை",
    noNews: "விவரங்களுடன் பொருந்தக்கூடிய விவசாய செய்திகள் எதுவும் இல்லை.",
    noSchemes: "விவரங்களுடன் பொருந்தக்கூடிய அரசு திட்டங்கள் எதுவும் இல்லை.",
    savedOnly: "சேமிக்கப்பட்ட கட்டுரைகள் மட்டும்",
    recommendedTitle: "ஏஐ ஆலோசகர் பரிந்துரைகள்",
    recommendedSubtitle: "உங்கள் பிராந்தியம் மற்றும் பயிர்களின் அடிப்படையில்",
  }
};

const CATEGORIES = ["Crops", "Weather", "MSP", "Insurance", "Technology", "Organic farming"];
const STATES = [
  "All India",
  "Punjab",
  "Haryana",
  "Uttar Pradesh",
  "Maharashtra",
  "Madhya Pradesh",
  "Karnataka",
  "Tamil Nadu",
  "West Bengal",
  "North India",
  "South India",
  "East India",
  "West India",
  "Central India",
];

export default function AgriIntelPage() {
  const { user, updateUser } = useAuth();
  const autoPersonalizedRef = React.useRef(false);
  
  // Interface States
  const [activeTab, setActiveTab] = useState<"news" | "schemes">("news");
  const [language, setLanguage] = useState<string>("English");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedState, setSelectedState] = useState<string>("");
  const [selectedCrop, setSelectedCrop] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");
  const [showSavedOnly, setShowSavedOnly] = useState<boolean>(false);
  
  // Data States
  const [newsList, setNewsList] = useState<any[]>([]);
  const [trendingNews, setTrendingNews] = useState<any[]>([]);
  const [schemesList, setSchemesList] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [savedArticleIds, setSavedArticleIds] = useState<number[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  
  // AI Explainer Modal States
  const [explainerOpen, setExplainerOpen] = useState<boolean>(false);
  const [selectedScheme, setSelectedScheme] = useState<any>(null);
  const [explanation, setExplanation] = useState<string>("");
  const [explainerLoading, setExplainerLoading] = useState<boolean>(false);
  const [explainerLanguage, setExplainerLanguage] = useState<string>("English");
  
  // Carousel Hero news index
  const [heroIdx, setHeroIdx] = useState<number>(0);

  // Fetch all initial data
  const fetchData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem("auth_token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};

      // 1. Fetch live news (with current filters)
      const newsParams: any = {};
      if (selectedState) newsParams.state = selectedState;
      if (selectedCrop) newsParams.crop = selectedCrop;
      if (selectedCategory) newsParams.category = selectedCategory;
      if (searchQuery) newsParams.search = searchQuery;

      const newsRes = await axios.get(`${API_BASE_URL}/api/news/live`, {
        headers,
        params: newsParams
      });
      setNewsList(newsRes.data.data?.data || []);

      // 2. Fetch trending
      const trendingRes = await axios.get(`${API_BASE_URL}/api/news/trending`, { headers });
      setTrendingNews(trendingRes.data.data || []);

      // 3. Fetch schemes
      const schemeParams: any = {};
      if (selectedState) schemeParams.state = selectedState;
      if (selectedCategory) schemeParams.category = selectedCategory;
      if (searchQuery) schemeParams.search = searchQuery;

      const schemesRes = await axios.get(`${API_BASE_URL}/api/schemes/all`, {
        headers,
        params: schemeParams
      });
      setSchemesList(schemesRes.data.data || []);

      // 4. Fetch alerts
      const alertParams: any = {};
      if (selectedState) alertParams.state = selectedState;
      const alertsRes = await axios.get(`${API_BASE_URL}/api/alerts/government`, {
        headers,
        params: alertParams
      });
      setAlerts(alertsRes.data.data || []);

      // 5. Fetch saved article ids if logged in
      if (token) {
        const savedRes = await axios.get(`${API_BASE_URL}/api/articles/saved`, { headers });
        const ids = (savedRes.data.data || []).map((art: any) => art.id);
        setSavedArticleIds(ids);
      }
    } catch (err) {
      console.warn("Agricultural intelligence API unavailable; using local fallback.", err);
      toast.error("Failed to load live data. Check backend connectivity.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && !autoPersonalizedRef.current) {
      autoPersonalizedRef.current = true;
      const preferred = user.current_region || user.region;
      if (preferred && preferred !== "Global" && !selectedState) {
        setSelectedState(preferred);
        return;
      }
    }
    fetchData();
  }, [selectedState, selectedCrop, selectedCategory, searchQuery, user?.region, user?.current_region]);

  // Handle personalized settings from user profile
  const enablePersonalization = () => {
    if (!user) {
      toast.error("Please login to apply personalized settings");
      return;
    }
    const targetRegion = user.current_region || user.region;
    if (targetRegion) {
      setSelectedState(targetRegion);
      toast.success(`Filters customized to your location: ${targetRegion}`);
    } else {
      toast.warning("No region set in your profile. Update settings to personalize.");
    }
  };

  // Update geolocation live from Agri-Intel
  const detectLiveLocation = () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser.");
      return;
    }
    toast.info("Detecting your farm location...");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let state = "Maharashtra";
        if (lat > 29.5) state = "Punjab";
        else if (lat > 27.5) state = "Haryana";
        else if (lat > 24.5) state = lng > 84 ? "West Bengal" : "Uttar Pradesh";
        else if (lat > 21.5) state = lng > 85 ? "West Bengal" : "Madhya Pradesh";
        else if (lat > 17.5) state = "Maharashtra";
        else if (lat > 13.5) state = "Karnataka";
        else state = "Tamil Nadu";

        setSelectedState(state);
        const token = localStorage.getItem("auth_token");
        if (token && user) {
          try {
            await axios.post(
              `${API_BASE_URL}/api/location/update`,
              { latitude: lat, longitude: lng, current_region: state },
              { headers: { Authorization: `Bearer ${token}` } }
            );
            updateUser({ ...user, current_region: state, latitude: lat, longitude: lng });
          } catch (err) {
            console.warn("Could not persist location update", err);
          }
        }
        toast.success(`AgriIntel customized for ${state}`);
      },
      () => toast.error("Location permission denied or unavailable."),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  // Sync news manually
  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const token = localStorage.getItem("auth_token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      
      toast.info("Connecting to Agricultural open portals...");
      const res = await axios.get(`${API_BASE_URL}/api/news/live`, { headers });
      setNewsList(res.data.data?.data || []);
      toast.success("Intelligence feed updated from live API sources.");
    } catch (err) {
      toast.error("Failed to synchronise new data.");
    } finally {
      setSyncing(false);
    }
  };

  // Toggle Save/Bookmark
  const toggleSaveArticle = async (articleId: number) => {
    const token = localStorage.getItem("auth_token");
    if (!token) {
      toast.error("Please log in to save articles");
      return;
    }

    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/articles/save`,
        { article_id: articleId },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (res.data.is_saved) {
        setSavedArticleIds((prev) => [...prev, articleId]);
        toast.success("Article saved to bookmarks.");
      } else {
        setSavedArticleIds((prev) => prev.filter((id) => id !== articleId));
        toast.info("Article removed from bookmarks.");
      }
    } catch (err) {
      toast.error("Failed to save article");
    }
  };

  // AI Explain Scheme Trigger
  const triggerExplainScheme = async (scheme: any) => {
    setSelectedScheme(scheme);
    setExplanation("");
    setExplainerLanguage(language);
    setExplainerOpen(true);
    setExplainerLoading(true);

    try {
      const token = localStorage.getItem("auth_token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      
      const res = await axios.post(
        `${API_BASE_URL}/api/schemes/${scheme.id}/explain`,
        { language },
        { headers }
      );

      setExplanation(res.data.explanation);
    } catch (err) {
      console.error(err);
      setExplanation("### Error\nFailed to reach AI Scheme Explainer. Using default scheme description.");
    } finally {
      setExplainerLoading(false);
    }
  };

  // Regenerate Explainer on language switch in sidebar drawer
  const changeExplainerLang = async (lang: string) => {
    setExplainerLanguage(lang);
    setExplainerLoading(true);
    try {
      const token = localStorage.getItem("auth_token");
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      
      const res = await axios.post(
        `${API_BASE_URL}/api/schemes/${selectedScheme.id}/explain`,
        { language: lang },
        { headers }
      );
      setExplanation(res.data.explanation);
    } catch (err) {
      toast.error("Failed to translate explanation");
    } finally {
      setExplainerLoading(false);
    }
  };

  // Auto transition hero news
  useEffect(() => {
    if (trendingNews.length === 0) return;
    const timer = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % Math.min(trendingNews.length, 3));
    }, 6000);
    return () => clearInterval(timer);
  }, [trendingNews]);

  // UI local helper
  const t = translations[language] || translations["English"];

  // Filter list locally for saved articles if clicked
  const visibleNews = showSavedOnly 
    ? newsList.filter(art => savedArticleIds.includes(art.id))
    : newsList;

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-[#07130F] via-[#0B1C15] to-[#07130F] text-foreground overflow-x-hidden font-sans">
      <FloatingNavbar />

      {/* Subtle Botanical Atmospheric Backdrop */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-emerald-500/10 via-transparent to-transparent pointer-events-none z-0" />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e302725_1px,transparent_1px),linear-gradient(to_bottom,#1e302725_1px,transparent_1px)] bg-[size:4rem_4rem] pointer-events-none z-0" />

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-16 relative z-10">
        
        {/* Top Alerts / Ticker (Feature 6) */}
        {alerts.length > 0 && (
          <div className="w-full bg-[#111b16]/90 border-y border-emerald-500/25 backdrop-blur-md py-2.5 mb-8 rounded-xl overflow-hidden relative flex items-center shadow-lg">
            <div className="px-4 font-black text-xs text-primary tracking-widest uppercase flex items-center gap-1.5 shrink-0 border-r border-primary/30 mr-4">
              <span className="w-2.5 h-2.5 rounded-full bg-accent animate-ping" />
              {t.breaking}
            </div>
            
            <div className="relative w-full overflow-hidden h-5 flex items-center">
              <motion.div
                className="flex whitespace-nowrap gap-12 text-sm font-semibold tracking-wide text-white/90"
                animate={{ x: ["100%", "-100%"] }}
                transition={{
                  repeat: Infinity,
                  duration: 70,
                  ease: "linear"
                }}
              >
                {alerts.map((al, idx) => (
                  <span key={al.id || idx} className="flex items-center gap-2">
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      al.severity === 'severe' ? 'bg-red-500' : al.severity === 'moderate' ? 'bg-orange-500' : 'bg-primary'
                    }`} />
                    <span className="text-muted-foreground">[{al.state}]</span> {al.title}: {al.message}
                  </span>
                ))}
              </motion.div>
            </div>
          </div>
        )}

        {/* Dashboard Title & Language Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
          <div>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex items-center gap-3"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#10251B] border border-emerald-500/25 text-emerald-400">
                <Newspaper className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-emerald-400 block">
                  Agricultural Intelligence
                </span>
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#F4F7F2]">
                  {t.title}
                </h1>
              </div>
            </motion.div>
            <p className="text-sm text-[#A7B9AA] mt-2 max-w-xl">
              {t.subtitle}
            </p>
          </div>

          {/* Language Selector */}
          <div className="flex items-center gap-1 bg-[#0B1C15] border border-white/[0.08] p-1 rounded-xl shrink-0">
            {["English", "Hindi", "Punjabi", "Bengali", "Tamil"].map((lang) => (
              <button
                key={lang}
                onClick={() => setLanguage(lang)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  language === lang
                    ? "bg-emerald-500 text-[#07130F] font-semibold"
                    : "text-[#A7B9AA] hover:text-[#F4F7F2] hover:bg-white/[0.04]"
                }`}
              >
                {lang === "Punjabi" ? "ਪੰਜਾਬੀ" : lang === "Tamil" ? "தமிழ்" : lang === "Bengali" ? "বাংলা" : lang === "Hindi" ? "हिंदी" : "EN"}
              </button>
            ))}
          </div>
        </div>

        {/* AGRIINTEL COMMAND CENTER HERO */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-10">
          {/* Left: Featured Intelligence Carousel (7 cols) */}
          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-white/[0.08] bg-[#0B1C15] h-[320px] md:h-[360px] shadow-xl">
            {trendingNews.length > 0 ? (
              <>
                <AnimatePresence mode="wait">
                  {trendingNews.map((tn, idx) => {
                    if (idx !== heroIdx) return null;
                    const heroImage =
                      tn.image ||
                      "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80";
                    return (
                      <motion.div
                        key={tn.id}
                        className="absolute inset-0 flex flex-col justify-end p-6 md:p-8"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.4 }}
                      >
                        <div className="absolute inset-0 z-0">
                          <img
                            src={heroImage}
                            alt={tn.title}
                            className="w-full h-full object-cover brightness-[0.45]"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#07130F] via-[#07130F]/65 to-transparent" />
                        </div>

                        <div className="relative z-10 max-w-2xl">
                          <div className="flex items-center gap-2.5 mb-2.5">
                            <span className="px-2.5 py-0.5 text-[10px] uppercase font-semibold tracking-wider bg-emerald-500/20 border border-emerald-500/30 rounded-md text-emerald-300 font-mono">
                              {tn.category}
                            </span>
                            <span className="text-xs font-medium text-[#A7B9AA] flex items-center gap-1">
                              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                              Featured Brief
                            </span>
                          </div>

                          <h2 className="text-xl md:text-2xl font-bold text-[#F4F7F2] leading-snug mb-2.5 line-clamp-2">
                            {tn.title}
                          </h2>

                          <p className="text-xs md:text-sm text-[#A7B9AA] line-clamp-2 mb-5 leading-relaxed">
                            {tn.summary}
                          </p>

                          <div className="flex flex-wrap items-center gap-3">
                            <Link href={`/agri-intel/news/${tn.id}?lang=${language}`}>
                              <button className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-[#07130F] font-semibold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 group">
                                <span>{t.readMore}</span>
                                <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                              </button>
                            </Link>

                            <button
                              onClick={() => toggleSaveArticle(tn.id)}
                              aria-label="Bookmark article"
                              className={`p-2.5 rounded-xl border transition-colors cursor-pointer ${
                                savedArticleIds.includes(tn.id)
                                  ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                                  : "bg-[#10251B]/80 border-white/[0.08] text-[#A7B9AA] hover:text-[#F4F7F2]"
                              }`}
                            >
                              <Bookmark className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                <div className="absolute bottom-6 right-6 z-20 flex gap-1.5">
                  {trendingNews.slice(0, 3).map((_, idx) => (
                    <button
                      key={idx}
                      aria-label={`Slide ${idx + 1}`}
                      onClick={() => setHeroIdx(idx)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        heroIdx === idx ? "bg-emerald-400 w-6" : "bg-white/25 hover:bg-white/45 w-2"
                      }`}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="relative h-full flex flex-col justify-end p-6 md:p-8">
                <img
                  src="https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1200&q=80"
                  alt="Indian agricultural fields"
                  className="absolute inset-0 w-full h-full object-cover brightness-[0.38]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#07130F] via-[#07130F]/70 to-transparent" />
                <div className="relative z-10 max-w-xl">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/30 text-[10px] font-mono uppercase tracking-wider text-emerald-300 mb-3">
                    <Sparkles className="w-3 h-3" /> National Crop Outlook
                  </span>
                  <h2 className="text-xl md:text-2xl font-bold text-[#F4F7F2] mb-2">
                    Real-Time Policy, Mandi &amp; Weather Intelligence
                  </h2>
                  <p className="text-xs md:text-sm text-[#A7B9AA] leading-relaxed">
                    Browse curated agricultural bulletins, MSP updates, and state-wise subsidy schemes tailored to your region and crop cycle.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Right: Live Market & Weather Pulse (5 cols) */}
          <div className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#0B1C15] p-5 md:p-6 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-emerald-400">
                  Mandi &amp; Climate Pulse
                </span>
                <h3 className="text-base font-semibold text-[#F4F7F2] mt-0.5">
                  Regional Market Indicators
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#10251B] border border-emerald-500/25 px-2.5 py-1 text-[10px] font-mono text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                LIVE INDEX
              </span>
            </div>

            <div className="space-y-2.5">
              {[
                { crop: "Wheat (MSP / Spot)", price: "₹2,425 / qtl", delta: "+2.1%", region: "Punjab · Haryana" },
                { crop: "Pusa Basmati Paddy", price: "₹3,850 / qtl", delta: "+1.4%", region: "North & East India" },
                { crop: "Mustard (Oilseed)", price: "₹5,650 / qtl", delta: "+0.8%", region: "Rajasthan · MP" },
              ].map((row) => (
                <div
                  key={row.crop}
                  className="flex items-center justify-between rounded-xl bg-[#10251B]/80 border border-white/[0.06] px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#F4F7F2]">{row.crop}</p>
                    <p className="text-[11px] text-[#A7B9AA]">{row.region}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold text-[#F4F7F2] font-mono">{row.price}</p>
                    <p className="text-[10px] font-mono text-emerald-400">{row.delta}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl bg-[#10251B]/60 border border-white/[0.06] p-3">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#A7B9AA]">
                  Active Bulletins
                </p>
                <p className="text-lg font-bold text-[#F4F7F2] mt-0.5">{newsList.length}</p>
              </div>
              <div className="rounded-xl bg-[#10251B]/60 border border-white/[0.06] p-3">
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#A7B9AA]">
                  Gov Schemes
                </p>
                <p className="text-lg font-bold text-emerald-400 mt-0.5">{schemesList.length}</p>
              </div>
            </div>
          </div>
        </div>

        {/* SEARCH, FILTERS & ADVISORY PANEL */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 mb-10">
          
          {/* Main Controls Panel (Left Col 3) */}
          <div className="lg:col-span-3 space-y-6">
            
            {/* Search and Filters Drawer Toggle */}
            <div className="bg-[#0B1C15]/75 border border-white/5 p-4 rounded-2xl backdrop-blur-md shadow-xl flex flex-col md:flex-row gap-4 items-center">
              
              {/* Search Bar */}
              <div className="relative w-full">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder={t.searchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-[#07130F] border border-white/10 focus:border-primary/40 rounded-xl pl-11 pr-4 py-3 text-sm focus:outline-none text-white transition-all font-medium"
                />
              </div>

              {/* Dynamic manual reload / sync */}
              <div className="flex gap-2 w-full md:w-auto shrink-0 justify-end">
                <button
                  onClick={handleManualSync}
                  disabled={syncing}
                  className="p-3 bg-[#10251B] border border-white/10 hover:border-primary/40 rounded-xl transition-all text-primary cursor-pointer disabled:opacity-50"
                  title="Synchronize Live Intelligence"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                </button>

                <button
                  onClick={detectLiveLocation}
                  className="px-3.5 py-3 bg-[#07130F]/60 border border-white/10 hover:border-primary/40 text-white font-bold rounded-xl text-xs uppercase tracking-wider cursor-pointer transition-all flex items-center gap-1.5"
                  title="Customize feed using live GPS"
                >
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  Live GPS
                </button>

                {user && (
                  <button
                    onClick={enablePersonalization}
                    className="px-4 py-3 bg-[#07130F]/60 border border-primary/30 hover:bg-primary/10 text-primary font-bold rounded-xl text-xs uppercase tracking-wider cursor-pointer transition-all flex items-center gap-1.5 shadow-[0_0_10px_rgba(0,208,132,0.1)]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Personalize
                  </button>
                )}
              </div>
            </div>

            {/* Filter Hub */}
            <div className="bg-[#0B1C15]/40 border border-white/5 p-5 rounded-2xl backdrop-blur-md flex flex-wrap gap-4 items-center">
              <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase border-r border-white/10 pr-4 mr-2 shrink-0">
                <Filter className="w-3.5 h-3.5" />
                {t.filters}
              </div>

              {/* State Filter */}
              <div className="flex flex-col gap-1 shrink-0">
                <select
                  value={selectedState}
                  onChange={(e) => setSelectedState(e.target.value)}
                  className="bg-[#10251B] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-primary/40"
                >
                  <option value="">{t.stateLabel} (All)</option>
                  {STATES.map(s => (
                    <option key={s} value={s === "All India" ? "" : s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Crop Filter */}
              <div className="flex flex-col gap-1 shrink-0">
                <select
                  value={selectedCrop}
                  onChange={(e) => setSelectedCrop(e.target.value)}
                  className="bg-[#10251B] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-primary/40"
                >
                  <option value="">{t.cropLabel} (All)</option>
                  <option value="Wheat">Wheat</option>
                  <option value="Rice">Rice</option>
                  <option value="Cotton">Cotton</option>
                  <option value="Sugarcane">Sugarcane</option>
                </select>
              </div>

              {/* Category Filter */}
              <div className="flex flex-col gap-1 shrink-0">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="bg-[#10251B] border border-white/10 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-primary/40"
                >
                  <option value="">{t.categoryLabel} (All)</option>
                  {CATEGORIES.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Saved Articles Toggle */}
              {user && (
                <button
                  onClick={() => setShowSavedOnly(!showSavedOnly)}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                    showSavedOnly
                      ? "bg-primary/20 border-primary text-primary"
                      : "bg-[#10251B] border-white/10 text-muted-foreground hover:text-white"
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {t.savedOnly}
                </button>
              )}

              {/* Reset */}
              {(selectedState || selectedCrop || selectedCategory || searchQuery || showSavedOnly) && (
                <button
                  onClick={() => {
                    setSelectedState("");
                    setSelectedCrop("");
                    setSelectedCategory("");
                    setSearchQuery("");
                    setShowSavedOnly(false);
                    toast.info("Filters reset.");
                  }}
                  className="text-xs font-bold text-accent hover:underline cursor-pointer ml-auto"
                >
                  {t.resetFilters}
                </button>
              )}
            </div>
          </div>

          {/* Right Col 1: AI Advisor recommendations widget (Feature 10) */}
          <div className="bg-gradient-to-b from-[#0B1C15] to-[#07130F] border border-primary/20 p-5 rounded-3xl backdrop-blur-md shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-5 h-5 text-primary animate-pulse" />
                <h3 className="text-sm font-black tracking-wider text-white uppercase font-mono">
                  {t.recommendedTitle}
                </h3>
              </div>
              <p className="text-xs text-muted-foreground mb-4">
                {t.recommendedSubtitle}
              </p>

              {user ? (
                <div className="space-y-3.5">
                  <div className="p-3 bg-white/5 border border-white/5 rounded-xl text-xs">
                    <span className="text-[10px] text-primary uppercase font-bold tracking-widest font-mono">
                      State / Location
                    </span>
                    <p className="text-white font-bold mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-accent" />
                      {user.region || "Not Configured"}
                    </p>
                  </div>

                  <div className="p-3 bg-white/5 border border-white/5 rounded-xl text-xs">
                    <span className="text-[10px] text-primary uppercase font-bold tracking-widest font-mono">
                      Advisory Tip
                    </span>
                    <p className="text-gray-300 font-medium mt-1 leading-relaxed">
                      {user.region === "Punjab"
                        ? "Ensure light evening irrigation for cotton crops to avoid leaf wilting during heatwaves."
                        : "Track the latest crop insurance guidelines for Kharif paddy seeding."}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-4 border border-white/5 bg-[#07130F]/60 rounded-2xl text-center">
                  <HelpCircle className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Log in to unlock personalized schemes, weather advisories, and state announcements.
                  </p>
                </div>
              )}
            </div>

            {user && (
              <div className="mt-4 pt-4 border-t border-white/5">
                <Link href="/crop-recommendation" className="text-xs font-bold text-primary hover:underline flex items-center justify-between">
                  <span>Open Crop Advisor</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* WORKSPACE CONTENT TABS */}
        <div className="mb-12">
          
          {/* Tab selectors */}
          <div className="flex gap-4 border-b border-white/5 pb-4 mb-8">
            <button
              onClick={() => setActiveTab("news")}
              className={`pb-2 px-1 text-base md:text-lg font-bold tracking-wide relative transition-all cursor-pointer ${
                activeTab === "news" ? "text-primary" : "text-muted-foreground hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2">
                <Newspaper className="w-5 h-5" />
                {t.tabNews}
              </span>
              {activeTab === "news" && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary"
                />
              )}
            </button>

            <button
              onClick={() => setActiveTab("schemes")}
              className={`pb-2 px-1 text-base md:text-lg font-bold tracking-wide relative transition-all cursor-pointer ${
                activeTab === "schemes" ? "text-primary" : "text-muted-foreground hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-5 h-5" />
                {t.tabSchemes}
              </span>
              {activeTab === "schemes" && (
                <motion.div
                  layoutId="activeTabIndicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary"
                />
              )}
            </button>
          </div>

          {/* TAB VIEW 1: LIVE NEWS */}
          {activeTab === "news" && (
            <div>
              {loading ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                  <RefreshCw className="w-10 h-10 text-primary animate-spin" />
                  <p className="text-sm font-mono text-muted-foreground">LOADING LIVE INTELLIGENCE FEED...</p>
                </div>
              ) : visibleNews.length === 0 ? (
                <div className="text-center py-16 bg-[#0B1C15]/40 border border-white/5 rounded-3xl max-w-xl mx-auto">
                  <Info className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-60" />
                  <p className="text-gray-300 font-semibold">{t.noNews}</p>
                </div>
              ) : (
                <motion.div
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                  initial="hidden"
                  animate="visible"
                  variants={{
                    hidden: { opacity: 0 },
                    visible: {
                      opacity: 1,
                      transition: { staggerChildren: 0.08 }
                    }
                  }}
                >
                  {visibleNews.map((news) => (
                    <motion.div
                      key={news.id}
                      className="group bg-[#0B1C15]/60 backdrop-blur-md border border-white/10 rounded-2xl overflow-hidden hover:border-primary/50 transition-all duration-300 flex flex-col justify-between shadow-[0_4px_20px_rgba(0,0,0,0.3)] hover:shadow-[0_4px_25px_rgba(0,208,132,0.05)]"
                      variants={{
                        hidden: { y: 20, opacity: 0 },
                        visible: { y: 0, opacity: 1 }
                      }}
                    >
                      {/* News Card Head (Image & Tags) */}
                      <div className="relative h-48 overflow-hidden bg-black shrink-0">
                        <img
                          src={news.image}
                          alt={news.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                        <div className="absolute top-4 left-4 flex gap-2">
                          <span className="px-2.5 py-1 bg-black/85 backdrop-blur-md rounded-md text-[9px] font-black uppercase tracking-widest text-primary border border-primary/20">
                            {news.category}
                          </span>
                        </div>

                        <button
                          onClick={() => toggleSaveArticle(news.id)}
                          className={`absolute top-4 right-4 p-2 bg-black/85 backdrop-blur-md rounded-lg border transition-all cursor-pointer ${
                            savedArticleIds.includes(news.id)
                              ? "border-primary text-primary"
                              : "border-white/10 text-muted-foreground hover:text-white"
                          }`}
                        >
                          <Bookmark className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Card Content */}
                      <div className="p-5 flex-grow flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono mb-2">
                            <span>{news.source}</span>
                            <span>{new Date(news.published_at).toLocaleDateString()}</span>
                          </div>

                          <h3 className="text-base font-bold text-white leading-snug line-clamp-2 group-hover:text-primary transition-colors mb-2.5">
                            {news.title}
                          </h3>

                          <p className="text-xs text-gray-400 line-clamp-3 leading-relaxed mb-4">
                            {news.summary}
                          </p>
                        </div>

                        {/* Read Full & AI Advice Button */}
                        <div className="pt-4 border-t border-white/5 flex justify-between items-center">
                          <Link href={`/agri-intel/news/${news.id}?lang=${language}`} className="text-xs font-extrabold text-primary group-hover:underline flex items-center gap-1 cursor-pointer">
                            <span>{t.readMore}</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </div>
          )}

          {/* TAB VIEW 2: GOVERNMENT SCHEMES */}
          {activeTab === "schemes" && (
            <div>
              {loading ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                  <RefreshCw className="w-10 h-10 text-primary animate-spin" />
                  <p className="text-sm font-mono text-muted-foreground">LOADING GOVERNMENT SCHEMES DIRECTORY...</p>
                </div>
              ) : schemesList.length === 0 ? (
                <div className="text-center py-16 bg-[#0B1C15]/40 border border-white/5 rounded-3xl max-w-xl mx-auto">
                  <Info className="w-10 h-10 text-muted-foreground mx-auto mb-3 opacity-60" />
                  <p className="text-gray-300 font-semibold">{t.noSchemes}</p>
                </div>
              ) : (
                <motion.div
                  className="grid grid-cols-1 lg:grid-cols-2 gap-8"
                  initial="hidden"
                  animate="visible"
                  variants={{
                    hidden: { opacity: 0 },
                    visible: {
                      opacity: 1,
                      transition: { staggerChildren: 0.08 }
                    }
                  }}
                >
                  {schemesList.map((scheme) => (
                    <motion.div
                      key={scheme.id}
                      className="bg-[#0B1C15]/70 border border-white/10 rounded-3xl p-6 hover:border-primary/40 transition-all duration-300 flex flex-col justify-between shadow-2xl relative overflow-hidden group"
                      variants={{
                        hidden: { y: 20, opacity: 0 },
                        visible: { y: 0, opacity: 1 }
                      }}
                    >
                      {/* Neon Light Accent */}
                      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-primary/10 via-primary/50 to-primary/10 opacity-60 group-hover:opacity-100 transition-opacity" />

                      {/* Header */}
                      <div>
                        <div className="flex justify-between items-start gap-3 mb-3">
                          <span className="px-2.5 py-1 bg-primary/20 border border-primary/30 rounded-md text-[9px] font-black uppercase tracking-widest text-primary font-mono">
                            {scheme.category}
                          </span>
                          
                          <div className="text-[10px] text-muted-foreground font-mono flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-accent" />
                            {t.stateAvailable}: <span className="text-white font-bold">{scheme.state}</span>
                          </div>
                        </div>

                        <h3 className="text-lg font-bold text-white leading-snug group-hover:text-primary transition-colors mb-3">
                          {scheme.name}
                        </h3>

                        <p className="text-xs text-gray-400 leading-relaxed mb-5">
                          {scheme.description}
                        </p>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                          
                          {/* Eligibility block */}
                          <div className="p-3.5 bg-black/40 rounded-xl border border-white/5">
                            <span className="text-[10px] text-primary uppercase font-black tracking-widest font-mono flex items-center gap-1">
                              <CheckCircle className="w-3.5 h-3.5" />
                              {t.eligibility}
                            </span>
                            <div className="text-[11px] text-gray-300 mt-2 leading-relaxed whitespace-pre-line font-medium">
                              {scheme.eligibility}
                            </div>
                          </div>

                          {/* Benefits block */}
                          <div className="p-3.5 bg-black/40 rounded-xl border border-white/5">
                            <span className="text-[10px] text-primary uppercase font-black tracking-widest font-mono flex items-center gap-1">
                              <Sparkles className="w-3.5 h-3.5" />
                              {t.benefits}
                            </span>
                            <div className="text-[11px] text-gray-300 mt-2 leading-relaxed whitespace-pre-line font-medium">
                              {scheme.benefits}
                            </div>
                          </div>

                        </div>
                      </div>

                      {/* Footer Actions */}
                      <div className="pt-4 border-t border-white/5 flex flex-wrap gap-4 items-center justify-between">
                        
                        {/* AI Explainer Call */}
                        <button
                          onClick={() => triggerExplainScheme(scheme)}
                          className="px-4 py-2.5 bg-gradient-to-r from-[#10251B] to-[#10251B] border border-primary/30 hover:border-primary/70 text-primary font-bold rounded-xl text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 shadow-[0_0_10px_rgba(0,208,132,0.1)]"
                        >
                          <MessageSquare className="w-4 h-4" />
                          {t.aiExplainer}
                        </button>

                        {scheme.apply_link && (
                          <a
                            href={scheme.apply_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2.5 bg-primary hover:bg-primary/95 text-black font-bold rounded-xl text-xs uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1 hover:shadow-[0_0_12px_rgba(0,208,132,0.25)]"
                          >
                            <span>{t.applyNow}</span>
                            <ArrowUpRight className="w-4 h-4" />
                          </a>
                        )}

                      </div>
                    </motion.div>
                  ))}
                </motion.div>
              )}
            </div>
          )}

        </div>

      </div>

      {/* DYNAMIC DRAWERS / MODALS */}
      
      {/* 1. AI SCHEME EXPLAINER DRAWER */}
      <AnimatePresence>
        {explainerOpen && selectedScheme && (
          <>
            {/* Dark glass backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setExplainerOpen(false)}
              className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm"
            />

            {/* Explainer Sidebar Panel */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg bg-[#07130F] border-l border-primary/20 shadow-2xl p-6 flex flex-col justify-between overflow-y-auto"
            >
              <div>
                {/* Header */}
                <div className="flex justify-between items-center pb-4 border-b border-white/10 mb-6">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-primary animate-pulse" />
                    <h2 className="text-base font-black tracking-widest text-white uppercase font-mono">
                      AI Scheme Advisor
                    </h2>
                  </div>
                  
                  {/* Language switch inside explainer */}
                  <div className="flex items-center gap-1.5 bg-black/50 p-1 border border-white/5 rounded-full">
                    {["English", "Hindi", "Punjabi", "Tamil"].map((lang) => (
                      <button
                        key={lang}
                        onClick={() => changeExplainerLang(lang)}
                        className={`px-2 py-1 rounded-full text-[10px] font-extrabold transition-all cursor-pointer ${
                          explainerLanguage === lang
                            ? "bg-primary text-black"
                            : "text-muted-foreground hover:text-white"
                        }`}
                      >
                        {lang.substring(0, 2).toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-4">
                  <span className="text-[10px] text-muted-foreground uppercase font-mono tracking-wider">
                    EXPLAINING SCHEME
                  </span>
                  <h3 className="text-lg font-bold text-white mt-1 leading-snug">
                    {selectedScheme.name}
                  </h3>
                </div>

                {/* AI Explanation Text */}
                <div className="p-4 bg-white/5 rounded-2xl border border-white/5 min-h-[300px]">
                  {explainerLoading ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-4">
                      <RefreshCw className="w-8 h-8 text-primary animate-spin" />
                      <p className="text-xs font-mono text-muted-foreground">CONSULTING AI ADVISOR...</p>
                    </div>
                  ) : (
                    <div className="prose prose-invert prose-xs text-gray-300 leading-relaxed font-medium text-xs whitespace-pre-line">
                      {explanation}
                    </div>
                  )}
                </div>
              </div>

              {/* Close Panel Button */}
              <div className="pt-6 border-t border-white/10 mt-6">
                <button
                  onClick={() => setExplainerOpen(false)}
                  className="w-full py-3 bg-[#10251B] border border-white/10 hover:border-primary/40 rounded-xl text-xs font-bold uppercase tracking-wider text-white hover:text-primary transition-all cursor-pointer"
                >
                  Close Explainer
                </button>
              </div>

            </motion.div>
          </>
        )}
      </AnimatePresence>

    </div>
  );
}
