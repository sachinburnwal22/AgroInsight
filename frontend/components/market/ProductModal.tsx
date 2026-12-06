"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Sparkles, ShoppingCart, Info, Check, BrainCircuit } from "lucide-react";
import axios from "axios";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { API_BASE_URL } from "@/lib/utils";
import ClothingRailHero, { type RailGarment } from "@/components/ui/product-rail-gallery";

interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  stock: number;
  image: string;
}

interface Shop {
  id: number;
  name: string;
  category: string;
  description?: string;
}

import Link from "next/link";

interface ProductModalProps {
  shop: Shop | null;
  recommendedProductName?: string | null;
  onClose: () => void;
}

const FALLBACK_PRODUCTS_BY_SHOP: Record<number, Product[]> = {
  1: [
    {
      id: 1,
      name: "Urea Fertilizer (50kg Bag)",
      description: "High-nitrogen granular fertilizer for rapid vegetative growth and lush green foliage.",
      price: 350,
      stock: 50,
      image: "https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 2,
      name: "NPK Nutrient Complex (25kg)",
      description: "Balanced 19:19:19 nitrogen, phosphorus, and potassium blend for all crop stages.",
      price: 520,
      stock: 42,
      image: "https://images.unsplash.com/photo-1574943320219-553eb213f72d?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 3,
      name: "Organic Vermicompost (10kg)",
      description: "Microbe-rich earthworm compost to rebuild soil organic carbon and moisture retention.",
      price: 180,
      stock: 60,
      image: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 13,
      name: "Cold-Pressed Neem Bio-Pesticide (1L)",
      description: "1500 ppm azadirachtin botanical extract that deters aphids and whiteflies safely.",
      price: 380,
      stock: 45,
      image: "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 14,
      name: "Humic & Fulvic Root Booster (5kg)",
      description: "Concentrated humic acid granules that unlock bound soil phosphorus and boost roots.",
      price: 540,
      stock: 30,
      image: "https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=600&q=80",
    },
  ],
  2: [
    {
      id: 4,
      name: "Premium Basmati Rice Seeds (5kg)",
      description: "Certified extra-long-grain aromatic paddy seeds with high tillering potential.",
      price: 450,
      stock: 40,
      image: "https://images.unsplash.com/photo-1536657464919-892534f60d6e?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 5,
      name: "Hybrid Wheat Seeds (10kg)",
      description: "Rust-resistant, high-yielding rabi wheat variety suited for irrigated plains.",
      price: 380,
      stock: 55,
      image: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 6,
      name: "High-Yield Mustard Seeds (2kg)",
      description: "Oil-rich bold-seeded mustard hybrid with strong frost tolerance.",
      price: 290,
      stock: 38,
      image: "https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 15,
      name: "Alphonso Mango Grafted Sapling",
      description: "True-to-type nursery graft ready for orchard planting with high disease tolerance.",
      price: 320,
      stock: 28,
      image: "https://images.unsplash.com/photo-1598512752271-33f913a4af13?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 16,
      name: "Arka Rakshak Tomato Seedlings (50-Plug)",
      description: "Triple-disease-resistant hybrid tomato plug seedlings hardened for field beds.",
      price: 180,
      stock: 50,
      image: "https://images.unsplash.com/photo-1592841200221-a6898f307baa?auto=format&fit=crop&w=600&q=80",
    },
  ],
  3: [
    {
      id: 7,
      name: "Ergonomic Steel Spade",
      description: "Forged carbon-steel blade with shock-absorbing hardwood handle for heavy soil work.",
      price: 650,
      stock: 35,
      image: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 8,
      name: "Backpack Crop Sprayer (16L)",
      description: "High-pressure knapsack sprayer with brass nozzle for uniform foliar application.",
      price: 1850,
      stock: 20,
      image: "https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 17,
      name: "Carbon Steel Pruning Shears",
      description: "Bypass secateurs with ergonomic non-slip grip for clean orchard and nursery cuts.",
      price: 490,
      stock: 40,
      image: "https://images.unsplash.com/photo-1598512752271-33f913a4af13?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 18,
      name: "Digital Soil pH & Moisture Meter",
      description: "3-in-1 probe measuring soil pH, moisture, and sunlight intensity in seconds.",
      price: 890,
      stock: 22,
      image: "https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 19,
      name: "Heavy-Duty Sickle & Weeder Set",
      description: "Tempered high-carbon steel harvesting sickle and hand weeder duo.",
      price: 420,
      stock: 55,
      image: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=600&q=80",
    },
  ],
  4: [
    {
      id: 9,
      name: "Drip Irrigation Starter Kit (0.5 Acre)",
      description: "Complete lateral pipe, inline drippers, and valve kit saving up to 60% water.",
      price: 3200,
      stock: 18,
      image: "https://images.unsplash.com/photo-1563514227147-6d2ff665a6a0?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 10,
      name: "Submersible Water Pump (1 HP)",
      description: "Energy-efficient copper-winding borewell pump built for continuous field irrigation.",
      price: 4500,
      stock: 12,
      image: "https://images.unsplash.com/photo-1586771107445-d3ca888129ff?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 20,
      name: "Rain-Gun Sprinkler Nozzle (360°)",
      description: "High-coverage brass impact sprinkler head for uniform field irrigation.",
      price: 1250,
      stock: 30,
      image: "https://images.unsplash.com/photo-1574943320219-553eb213f72d?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 21,
      name: "Venturi Fertilizer Injector Kit",
      description: "Differential-pressure injector for mixing liquid nutrients directly into drip lines.",
      price: 980,
      stock: 25,
      image: "https://images.unsplash.com/photo-1625246333195-78d9c38ad449?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 22,
      name: "Inline Drip Screen Filter (120 Mesh)",
      description: "Corrosion-resistant polymer mesh filter preventing emitter clogging.",
      price: 760,
      stock: 38,
      image: "https://images.unsplash.com/photo-1530836369250-ef72a3f5cda8?auto=format&fit=crop&w=600&q=80",
    },
  ],
  5: [
    {
      id: 11,
      name: "High-Protein Cattle Feed (50kg)",
      description: "Bypass-protein balanced ration formulated for dairy cows and buffaloes.",
      price: 850,
      stock: 32,
      image: "https://images.unsplash.com/photo-1500595046743-cd271d694d30?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 12,
      name: "Premium Poultry Starter Feed (25kg)",
      description: "Amino-acid enriched crumble supporting early chick immunity and weight gain.",
      price: 720,
      stock: 28,
      image: "https://images.unsplash.com/photo-1516467508483-a7212febe31a?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 23,
      name: "Mineral Mixture & Calcium Tonic (5L)",
      description: "Chelated calcium, phosphorus, and vitamin D3 supplement for higher milk yield.",
      price: 640,
      stock: 35,
      image: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 24,
      name: "Floating Fish Feed Pellets (20kg)",
      description: "32% protein extruded floating pellets for carp and tilapia aquaculture.",
      price: 1120,
      stock: 26,
      image: "https://images.unsplash.com/photo-1536657464919-892534f60d6e?auto=format&fit=crop&w=600&q=80",
    },
    {
      id: 25,
      name: "Probiotic Gut Health Booster (1kg)",
      description: "Multi-strain live yeast and lactobacillus blend for cattle and poultry immunity.",
      price: 460,
      stock: 44,
      image: "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=600&q=80",
    },
  ],
};

export default function ProductModal({ shop, recommendedProductName, onClose }: ProductModalProps) {
  const { addToCart, isCheckingOut } = useCart();
  const { token, user } = useAuth();
  
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [quantities, setQuantities] = useState<{ [key: number]: number }>({});
  const [addedId, setAddedId] = useState<number | null>(null);
  
  // AI Recommendations state
  const [aiRecs, setAiRecs] = useState<string>("");
  const [loadingAI, setLoadingAI] = useState(false);

  // 1. Fetch products when shop changes
  useEffect(() => {
    if (!shop) return;

    const fetchProducts = async () => {
      setLoadingProducts(true);
      try {
        const res = await axios.get(`${API_BASE_URL}/api/shops/${shop.id}/products`);
        if (res.data.status === "success") {
          setProducts(res.data.data);
          // Initialize quantity state
          const initialQties: { [key: number]: number } = {};
          res.data.data.forEach((p: Product) => {
            initialQties[p.id] = 1;
          });
          setQuantities(initialQties);
        }
      } catch (err) {
        console.warn("Failed to load products from API. Using local fallback catalog.", err);
        const fallback = FALLBACK_PRODUCTS_BY_SHOP[shop.id] ?? FALLBACK_PRODUCTS_BY_SHOP[1];
        setProducts(fallback);
        const initialQties: { [key: number]: number } = {};
        fallback.forEach((p) => {
          initialQties[p.id] = 1;
        });
        setQuantities(initialQties);
      } finally {
        setLoadingProducts(false);
      }
    };

    fetchProducts();
  }, [shop]);

  // 2. Fetch AI suggestions based on user context
  useEffect(() => {
    if (!shop || !token) return;

    const fetchAiRecommendations = async () => {
      setLoadingAI(true);
      setAiRecs("");
      try {
        const userCrop = user?.region ? "Wheat/Rice" : "General crops";
        const userRegion = user?.region || "Central India";

        const res = await axios.post(
          `${API_BASE_URL}/api/market/recommendations`,
          {
            crop: userCrop,
            region: userRegion
          },
          { headers: { Authorization: `Bearer ${token}` } }
        );

        if (res.data.recommendations) {
          setAiRecs(res.data.recommendations);
        }
      } catch (err) {
        console.warn("Failed to fetch AI marketplace recommendations:", err);
        setAiRecs("Offline mode: start the Django backend on port 8000 for live satellite recommendations.");
      } finally {
        setLoadingAI(false);
      }
    };

    fetchAiRecommendations();
  }, [shop, token, user]);

  if (!shop) return null;

  const handleQtyChange = (productId: number, val: number) => {
    setQuantities((prev) => ({
      ...prev,
      [productId]: Math.max(1, val)
    }));
  };

  const handleAddToCart = async (product: Product) => {
    const qty = quantities[product.id] || 1;
    await addToCart(product.id, qty);
    setAddedId(product.id);
    window.setTimeout(() => {
      setAddedId((prev) => (prev === product.id ? null : prev));
    }, 1500);
  };

  const railItems: RailGarment[] = products.map((product) => {
    const isRecommended =
      Boolean(recommendedProductName) &&
      product.name.toLowerCase().includes((recommendedProductName || "").toLowerCase());
    return {
      id: String(product.id),
      name: product.name,
      description: product.description,
      tag: `₹${product.price}`,
      image: product.image,
      details: [
        `₹${product.price}`,
        `Stock: ${product.stock} units`,
        ...(isRecommended ? ["AI Pick"] : []),
      ],
    };
  });

  const renderCartControls = (product: Product) => {
    const qty = quantities[product.id] || 1;
    const isAdded = addedId === product.id;
    return (
      <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-white/10 bg-black/45 px-4 py-2.5 backdrop-blur-md shadow-inner">
        <span className="inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-sm font-black text-emerald-400">
          ₹{product.price}
        </span>
        <span className="text-[11px] font-mono text-muted-foreground">
          {product.stock} in stock
        </span>
        <div className="flex items-center bg-black/60 border border-white/15 rounded-xl p-0.5">
          <button
            type="button"
            aria-label="Decrease quantity"
            onClick={() => handleQtyChange(product.id, qty - 1)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-muted-foreground hover:bg-white/10 hover:text-white transition-colors cursor-pointer select-none"
          >
            -
          </button>
          <span className="w-8 text-center text-xs font-mono font-bold text-white">{qty}</span>
          <button
            type="button"
            aria-label="Increase quantity"
            onClick={() => handleQtyChange(product.id, qty + 1)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-muted-foreground hover:bg-white/10 hover:text-white transition-colors cursor-pointer select-none"
          >
            +
          </button>
        </div>
        <button
          type="button"
          disabled={isCheckingOut}
          onClick={() => handleAddToCart(product)}
          className={`py-2 px-4 font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 select-none cursor-pointer ${
            isAdded
              ? "bg-emerald-400 text-slate-950 shadow-[0_0_16px_rgba(52,211,153,0.45)]"
              : "bg-primary hover:bg-emerald-400 text-slate-950 shadow-[0_0_14px_rgba(16,185,129,0.28)]"
          } disabled:opacity-60`}
        >
          {isAdded ? <Check className="w-3.5 h-3.5" /> : <ShoppingCart className="w-3.5 h-3.5" />}
          <span>{isAdded ? "Added!" : "Add to Cart"}</span>
        </button>
      </div>
    );
  };

  return (
    <>
      {/* Background overlay */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md"
      />

      {/* Pop-up panel wrapper */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 24 }}
        className="fixed inset-x-4 top-1/2 -translate-y-1/2 md:inset-x-auto md:w-[980px] max-w-[95vw] md:left-1/2 md:-translate-x-1/2 z-[130] bg-[#111b16]/95 border border-emerald-500/25 rounded-3xl shadow-2xl p-6 md:p-8 backdrop-blur-2xl overflow-hidden max-h-[88vh] flex flex-col font-sans text-foreground"
      >
        {/* Subtle botanical top highlight */}
        <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-emerald-500/70 via-amber-400/40 to-transparent" />

        {/* Header Section */}
        <div className="flex justify-between items-start pb-4 border-b border-white/10 mb-5">
          <div className="text-left">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xl">🏪</span>
              <h3 className="text-2xl font-black text-white tracking-tight">{shop.name}</h3>
              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-mono font-bold text-emerald-400">
                {products.length} ITEMS
              </span>
            </div>
            <span className="text-[10px] font-mono tracking-widest text-primary uppercase leading-none mt-1.5 block">
              CATEGORY: {shop.category}
            </span>
            <p className="text-xs text-muted-foreground mt-2 max-w-xl leading-relaxed">
              {shop.description || ""}
            </p>
          </div>
          
          <button
            onClick={onClose}
            aria-label="Close shop"
            className="p-2.5 rounded-full bg-white/5 hover:bg-white/15 text-white cursor-pointer border border-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dynamic content wrapper (Split grid on larger viewports) */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-5 gap-6 overflow-hidden min-h-0">
          
          {/* Left Area: Interactive Product Rail (Takes 3/5 width) */}
          <div className="lg:col-span-3 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent rounded-2xl border border-emerald-500/20 bg-gradient-to-b from-emerald-950/30 via-black/35 to-black/50 shadow-inner relative">
            {loadingProducts ? (
              <div className="h-full flex flex-col items-center justify-center py-20">
                <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
                <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest animate-pulse">Syncing Inventory...</span>
              </div>
            ) : products.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center py-20 text-muted-foreground font-mono text-xs">
                <span>[INVENTORY_EMPTY]</span>
              </div>
            ) : (
              <ClothingRailHero
                key={shop.id}
                items={railItems}
                hanger="none"
                autoplay
                caption="Hover or slide any item on the rail to view price & add to cart, or click to inspect."
                labels={{
                  front: "Front",
                  back: "Details",
                  close: "Close",
                  show: "Show",
                }}
                className="bg-transparent rounded-2xl"
                renderCaptionAction={(_, index) => {
                  const product = products[index];
                  return product ? renderCartControls(product) : null;
                }}
                renderDetailActions={(_, index) => {
                  const product = products[index];
                  return product ? renderCartControls(product) : null;
                }}
              />
            )}
          </div>

          {/* Right Area: AI Crop Recommendations (Takes 2/5 width) */}
          <div className="lg:col-span-2 flex flex-col overflow-hidden bg-white/[0.02] border border-white/5 rounded-3xl p-5 relative">
            <div className="flex items-center gap-2 mb-3">
              <BrainCircuit className="w-5 h-5 text-accent animate-pulse" />
              <h4 className="font-extrabold text-sm text-white">AI Crop Advisor</h4>
            </div>
            
            <p className="text-[10px] text-muted-foreground leading-normal mb-4">
              Satellite recommendations tailored to crop parameters for your region (e.g. {user?.region || "Central India"}).
            </p>

            <div className="flex-1 overflow-y-auto pr-1 text-left text-xs space-y-2 custom-scrollbar font-mono leading-relaxed text-slate-300">
              {loadingAI ? (
                <div className="h-full flex flex-col items-center justify-center py-12 gap-3">
                  <div className="w-8 h-8 border-3 border-accent/20 border-t-accent rounded-full animate-spin" />
                  <span className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest animate-pulse">Consulting Gemini AI...</span>
                </div>
              ) : aiRecs ? (
                <div className="whitespace-pre-line leading-relaxed text-[11px] p-3 bg-black/40 rounded-xl border border-white/5">
                  {aiRecs}
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center py-12 text-center text-muted-foreground text-[10px] gap-1 leading-relaxed">
                  <Info className="w-5 h-5 opacity-40 mb-1" />
                  <span>[Gemini Offline]</span>
                  <span>Sign in to access AI recommendations.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </>
  );
}
