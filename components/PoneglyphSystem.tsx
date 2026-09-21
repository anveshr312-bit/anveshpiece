"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useRef,
} from "react";
import { motion, AnimatePresence } from "framer-motion";
import dynamic from "next/dynamic";
import { GLTFLoader, DRACOLoader } from "three-stdlib";
import * as THREE from "three";

const SinglePoneglyph = dynamic(() => import("./3d/SinglePoneglyph"), { ssr: false });

const STORAGE_KEY = "poneglyphs_discovered";

// ─────────────────────────────────────────────────────────────────────────────
// Context
// ─────────────────────────────────────────────────────────────────────────────
interface PoneglyphCtx {
  discovered: string[];
  discover: (id: string) => void;
  total: number;
  isComplete: boolean;
  archiveUnlocked: boolean;
  unlockArchive: () => void;
}

const PoneglyphContext = createContext<PoneglyphCtx>({
  discovered: [],
  discover: () => {},
  total: 4,
  isComplete: false,
  archiveUnlocked: false,
  unlockArchive: () => {},
});

export const usePoneglyphs = () => useContext(PoneglyphContext);

// ─────────────────────────────────────────────────────────────────────────────
// Provider
// ─────────────────────────────────────────────────────────────────────────────
export function PoneglyphProvider({
  children,
  onComplete,
  total = 4,
}: {
  children: React.ReactNode;
  onComplete: () => void;
  total?: number;
}) {
  const [discovered, setDiscovered] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    const saved = sessionStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  });

  const discover = useCallback(
    (id: string) => {
      setDiscovered((prev) => {
        if (prev.includes(id)) return prev; // prevent duplicates
        const next = [...prev, id];
        // Persist
        try {
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    []
  );

  const [archiveUnlocked, setArchiveUnlocked] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const saved = sessionStorage.getItem(STORAGE_KEY + "_archive");
    return saved === "true";
  });

  const unlockArchive = useCallback(() => {
    setArchiveUnlocked(true);
    try {
      sessionStorage.setItem(STORAGE_KEY + "_archive", "true");
    } catch {}
  }, []);

  // Auto-unlock when all are found
  useEffect(() => {
    if (discovered.length >= total && !archiveUnlocked) {
      unlockArchive();
    }
  }, [discovered, total, archiveUnlocked, unlockArchive]);

  return (
    <PoneglyphContext.Provider
      value={{
        discovered,
        discover,
        total,
        isComplete: discovered.length >= total,
        archiveUnlocked,
        unlockArchive,
      }}
    >
      {children}
    </PoneglyphContext.Provider>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Individual Poneglyph Stone — embedded in each zone's bottom-right corner
// ─────────────────────────────────────────────────────────────────────────────
interface StoneProps {
  zoneId: string; // unique ID like "zone-1-poneglyph"
  className?: string; // custom positioning
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared Loader & Model Singleton (Optimization)
// ─────────────────────────────────────────────────────────────────────────────
let cachedModel: THREE.Group | null = null;
const loaderPromise = new Promise<THREE.Group>((resolve) => {
  if (typeof window === 'undefined') return;
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
  loader.setDRACOLoader(dracoLoader);

  loader.load('/models/red-poneglyph.glb', (gltf) => {
    cachedModel = gltf.scene;
    window.dispatchEvent(new CustomEvent('asset_loaded', { detail: { type: 'model', name: 'poneglyph' } }));
    resolve(gltf.scene);
  });
});

export function PoneglyphStone({ zoneId, className }: StoneProps) {
  const { discover, discovered } = usePoneglyphs();
  const isDiscovered = discovered.includes(zoneId);
  const [spinning, setSpinning] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isInView, setIsInView] = useState(false);
  
  // States for user adjustment
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [showScale, setShowScale] = useState(false);

  const ref = useRef<HTMLDivElement>(null);

  // Locked positions provided by user
  useEffect(() => {
    const locked: Record<string, {x: number, y: number, s: number}> = {
      "zone-0-poneglyph": { x: 490, y: 442, s: 0.60 },
      "zone-1-poneglyph": { x: 1277, y: -36, s: 0.20 },
      "zone-2-poneglyph": { x: 530, y: 381, s: 0.90 },
      "zone-3-poneglyph": { x: 1167, y: 38, s: 0.90 },
    };
    if (locked[zoneId]) {
      setPosition({ x: locked[zoneId].x, y: locked[zoneId].y });
      setScale(locked[zoneId].s);
    }
  }, [zoneId]);

  // Position Config Exporter
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'p') {
        console.log(`%c PONEGLYPH_LOCKED [${zoneId}] `, "background: #129612; color: #fff; font-weight: bold; padding: 4px;", 
          `\nPosition: x:${Math.round(position.x)}, y:${Math.round(position.y)} \nScale: ${scale.toFixed(2)}`);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [zoneId, position, scale]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) setIsInView(true); },
      { threshold: 0.1 }
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const zoneIndices: Record<string, number> = {
    "zone-0-poneglyph": 0,
    "zone-1-poneglyph": 1,
    "zone-2-poneglyph": 2,
    "zone-3-poneglyph": 3,
  };
  const idx = zoneIndices[zoneId] ?? 0;

  const handleClick = () => {
    if (isDiscovered || spinning) return;
    setSpinning(true);
    discover(zoneId);
    setTimeout(() => setSpinning(false), 1500);
  };

  const currentStyle: React.CSSProperties = isDiscovered ? {
    position: "absolute",
    top: "2.5rem",
    left: "2rem",
    zIndex: 100,
    transform: `scale(${isHovered ? 1.05 : 0.90})`,
    transition: "all 1.2s cubic-bezier(0.34, 1.56, 0.64, 1)",
    pointerEvents: "auto",
    filter: isHovered ? "drop-shadow(0 0 15px rgba(255,51,51,0.3))" : "none",
  } : {
    position: "absolute",
    left: position.x || undefined,
    top: position.y || undefined,
    transform: `scale(${scale})`,
    zIndex: zoneId === "zone-2-poneglyph" ? 5 : 15,
    cursor: "pointer",
    touchAction: "none",
    pointerEvents: "auto",
    opacity: 1,
  };

  const isZone3 = zoneId === "zone-3-poneglyph";

  return (
    <div
      ref={ref}
      className={`${isDiscovered ? "" : className} flex flex-col items-center justify-center`}
      onClick={handleClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        ...currentStyle,
        width: 200,
        height: 200,
      }}
    >
      {(isInView || isDiscovered) ? (
        <>
          {isZone3 && (
            <div className={`absolute inset-0 pointer-events-none z-[30] transition-all duration-1000 ${isDiscovered ? "opacity-0 -translate-y-40 scale-150 blur-xl" : "opacity-100"}`}>
               <img src="/images/cloud.png" className="w-48 h-auto absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-80" alt="Cloud" />
            </div>
          )}

          {showScale && !isDiscovered && (
            <div className="absolute -top-12 bg-black/90 text-white text-[10px] px-2 py-1 rounded z-[100] flex gap-2 items-center border border-white/20">
              Scale: <input type="range" min="0.2" max="3" step="0.1" value={scale} onChange={(e) => setScale(parseFloat(e.target.value))} onPointerDown={e => e.stopPropagation()} />
            </div>
          )}

          <div
            className="relative group flex items-center justify-center"
            style={{ cursor: "pointer", pointerEvents: "auto" }}
          >
            <SinglePoneglyph isDiscovered={isDiscovered} spinning={spinning} isHovered={isHovered} />
            
            {isDiscovered && isHovered && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute -bottom-10 bg-amber-50/80 backdrop-blur-sm px-3 py-1 rounded border border-amber-300/30 text-[9px] text-amber-700/70 uppercase tracking-tighter"
                style={{ fontFamily: "var(--font-serif)" }}
              >
                Sky Record // {zoneId.replace('zone-','').replace('-poneglyph','').toUpperCase()}
              </motion.div>
            )}
          </div>
        </>
      ) : (
        <div className="w-[160px] h-[160px]" />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sky Archive Counter — Fixed global indicator
// ─────────────────────────────────────────────────────────────────────────────
export function PoneglyphProgress() {
  const { discovered } = usePoneglyphs();
  const count = discovered.length;

  return (
    <div className="fixed bottom-[2rem] left-[2rem] md:left-[3rem] z-[10000] pointer-events-none flex items-center gap-3 opacity-60 mix-blend-overlay">
       {/* Small Stone Icon SVG */}
       <svg width="18" height="24" viewBox="0 0 24 32" fill="none" xmlns="http://www.w3.org/2000/svg">
         <path d="M4 0h16l4 8v20c0 2.2-1.8 4-4 4H4c-2.2 0-4-1.8-4-4V8l4-8z" fill="#333" />
         <path d="M4 2v6l-2 2v2l2-2v18h16V10l2 2V10l-2-2V2H4z" fill="#555" />
         {/* Glyphs */}
         <rect x="8" y="10" width="8" height="2" fill="#8b1e1e" />
         <rect x="10" y="14" width="4" height="2" fill="#8b1e1e" />
         <rect x="6" y="18" width="12" height="2" fill="#8b1e1e" />
         <rect x="8" y="22" width="6" height="2" fill="#8b1e1e" />
       </svg>
       
       <span className="text-[11px] text-[#0a192f] font-bold tracking-[0.2em] uppercase font-sans">
          Ancient Records: {count === 0 ? "???" : count}/4
       </span>
    </div>
  );
}
