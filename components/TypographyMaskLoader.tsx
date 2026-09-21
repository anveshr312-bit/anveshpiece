"use client";

/**
 * TypographyMaskLoader - the application's loading experience.
 *
 * "anveshpiece.in" (League Spartan, small caps, ~76vw) on a #050505 stage.
 * The Marine Ford video is visible only inside the letters; an organic
 * ocean-tide mask reveals it as real loading progresses. On completion the
 * camera zooms through the letters, the typography mask dissolves so the
 * video expands beyond the glyphs, and the loader fades over the homepage.
 *
 * Contract with AppLayout:
 *   - onDone()     fired when the zoom-through begins -> mount the app
 *                  beneath the still-covering loader (seamless hand-off).
 *   - onFinished() fired after the final fade -> unmount this component.
 *
 * Completion gates (parity with the previous loader):
 *   - minimum 3s elapsed, AND
 *   - assetsReady: video canplaythrough, or the app-wide "asset_loaded"
 *     event (type "model"), with a hard fallback so startup never hangs.
 */

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
// @ts-ignore
import { League_Spartan } from "next/font/google";
import { motion } from "framer-motion";

const leagueSpartan = League_Spartan({
  subsets: ["latin"],
  weight: ["700", "800"],
  display: "swap",
});

const BG = "#050505";
const WORDMARK = "anveshpiece";
const VIDEO_SRC =
  "/Marine_Ford_Reanimated__One_Piece_Fan_letter__-_AniMangaCentral__1080p__h264__youtube_.mp4";
const LUFFY_SRC = "/images/luffy_through_the_ages.gif";

const MIN_DURATION_MS = 3000; // hard minimum loader duration
const ASSET_FALLBACK_MS = 9000; // never hang if media/asset events misfire
const PAUSE_BEFORE_ZOOM_MS = 300; // brief beat at 100% before the camera moves
const TEXT_WIDTH_RATIO = 0.76; // wordmark occupies ~70-80% of viewport width

type Phase = "loading" | "pause" | "zoom" | "exit";

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

function useViewport() {
  const [dims, setDims] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const update = () => setDims({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return dims;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

/* ------------------------------------------------------------------ */
/* Tide geometry                                                       */
/* ------------------------------------------------------------------ */

/**
 * Path of the dark occluder ABOVE the waterline.
 * fill: 0 = waterline below the viewport (letters dark),
 *       1 = waterline above the viewport (letters fully revealed).
 * Three superimposed travelling sines = organic, non-mechanical tide.
 */
function buildTidePath(
  w: number,
  h: number,
  fill: number,
  t: number,
  layer: number
): string {
  const base = h * (1.08 - fill * 1.26) + layer * h * 0.022;
  const segments = 48;
  const a1 = h * 0.02;
  const a2 = h * 0.012;
  const a3 = h * 0.027;
  let d = `M 0 0 L ${w} 0`;
  for (let i = segments; i >= 0; i--) {
    const x = (i / segments) * w;
    const p = x / w;
    const y =
      base +
      Math.sin(p * Math.PI * 3.2 + t * 0.9 + layer) * a1 +
      Math.sin(p * Math.PI * 6.6 - t * 1.6 + layer * 2.4) * a2 +
      Math.sin(p * Math.PI * 1.4 + t * 0.45 - layer) * a3;
    d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d + " Z";
}

/* ------------------------------------------------------------------ */
/* Loader                                                              */
/* ------------------------------------------------------------------ */

export default function TypographyMaskLoader({
  onDone,
  onFinished,
}: {
  onDone: () => void;
  onFinished: () => void;
}) {
  const { w, h } = useViewport();
  const reduced = usePrefersReducedMotion();

  const [phase, setPhase] = useState<Phase>("loading");
  const [fontSize, setFontSize] = useState(0);

  const pathARef = useRef<SVGPathElement>(null);
  const pathBRef = useRef<SVGPathElement>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const measureRef = useRef<SVGTextElement>(null);
  const displayRef = useRef(0);
  const assetsReadyRef = useRef(false);
  const startRef = useRef(0);
  const phaseRef = useRef<Phase>("loading");
  phaseRef.current = phase;

  // Keep latest callbacks without re-running effects
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  /* --- fit the wordmark to ~76% of viewport width ------------------
   * Measured on a hidden probe rendered at a fixed 100px font-size, so
   * the computed size never feeds back into another measurement (no
   * update loops). Re-measured once the webfont finishes loading.
   * ------------------------------------------------------------------ */
  const fitText = useCallback(() => {
    const el = measureRef.current;
    if (!el || !w) return;
    const len = el.getComputedTextLength();
    if (len > 0) setFontSize((100 * w * TEXT_WIDTH_RATIO) / len);
  }, [w]);

  useLayoutEffect(() => {
    fitText();
    let cancelled = false;
    document.fonts?.ready?.then(() => {
      if (!cancelled) fitText();
    });
    return () => {
      cancelled = true;
    };
  }, [fitText]);

  /* --- real asset signals ------------------------------------------ */
  useEffect(() => {
    if (!startRef.current) startRef.current = performance.now();
    const v = videoRef.current;
    const ready = () => {
      assetsReadyRef.current = true;
    };
    if (v) {
      if (v.readyState >= 3) ready();
      v.addEventListener("canplaythrough", ready);
      v.addEventListener("error", ready); // missing media must not strand the user
    }
    // Same convention used across the app (preserved from the old loader).
    const onAsset = (e: Event) => {
      if ((e as CustomEvent)?.detail?.type === "model") ready();
    };
    window.addEventListener("asset_loaded", onAsset);
    const fallback = setTimeout(ready, ASSET_FALLBACK_MS);
    return () => {
      v?.removeEventListener("canplaythrough", ready);
      v?.removeEventListener("error", ready);
      window.removeEventListener("asset_loaded", onAsset);
      clearTimeout(fallback);
    };
  }, []);

  /* --- tide engine --------------------------------------------------
   * Target progress = time floor (55%) + real video buffering (45%),
   * capped at 96% until BOTH gates (min duration + assetsReady) pass.
   * Displayed value lags the target and carries a breathing swell.
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (!w || !h) return;
    let raf = 0;
    let pauseTimer: ReturnType<typeof setTimeout> | undefined;

    const tick = (now: number) => {
      if (!startRef.current) startRef.current = now;
      const elapsed = now - startRef.current;
      const minDone = elapsed >= MIN_DURATION_MS;
      const v = videoRef.current;
      const buffered = v ? Math.min(1, v.readyState / 4) : 0;

      let target =
        Math.min(elapsed / MIN_DURATION_MS, 1) * 0.55 + buffered * 0.45;
      if (!(minDone && assetsReadyRef.current)) target = Math.min(target, 0.96);

      const d = displayRef.current;
      const next = reduced
        ? target
        : d + (target - d) * 0.045 + Math.sin(now / 900) * 0.0009 * (1 - d);
      displayRef.current = Math.min(Math.max(next, 0), 1);

      const complete =
        phaseRef.current === "loading" &&
        minDone &&
        assetsReadyRef.current &&
        displayRef.current > 0.985;
      if (complete) displayRef.current = 1;

      const t = now / 1000;
      const pathA = buildTidePath(w, h, displayRef.current, t, 0);
      const pathB = buildTidePath(w, h, displayRef.current * 0.97, t * 1.18, 1);
      
      if (pathARef.current) pathARef.current.setAttribute("d", pathA);
      if (pathBRef.current) pathBRef.current.setAttribute("d", pathB);

      if (complete) {
        setPhase("pause");
        pauseTimer = setTimeout(() => {
          setPhase("zoom");
          // Mount the homepage beneath the loader while the camera
          // passes through the letters - this is the seamless hand-off.
          onDoneRef.current();
        }, PAUSE_BEFORE_ZOOM_MS);
        return; // tide fully above the viewport; freeze the last frame
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (pauseTimer) clearTimeout(pauseTimer);
    };
  }, [w, h, reduced]);

  /* --- render -------------------------------------------------------- */
  const masked = w > 0 && h > 0 && fontSize > 0;
  const revealed = phase === "zoom" || phase === "exit";
  const sharedText = {
    x: w / 2,
    y: h * 0.47,
    textAnchor: "middle" as const,
    dominantBaseline: "central" as const,
    fontSize,
    fontWeight: 800,
    letterSpacing: "-0.045em",
    style: { fontVariant: "small-caps" as const },
  };

  return (
    <motion.div
      className={`fixed inset-0 z-[9999] overflow-hidden ${leagueSpartan.className}`}
      style={{
        background: BG,
        pointerEvents: phase === "exit" ? "none" : "auto",
      }}
      initial={false}
      animate={{ opacity: phase === "exit" ? 0 : 1 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      onAnimationComplete={() => {
        if (phaseRef.current === "exit") onFinishedRef.current();
      }}
    >
      {/* Hidden probe used only to measure the wordmark width */}
      <svg
        className="pointer-events-none absolute"
        width={1}
        height={1}
        style={{ visibility: "hidden", overflow: "visible" }}
        aria-hidden
      >
        <text
          ref={measureRef}
          fontSize={100}
          fontWeight={800}
          letterSpacing="-0.045em"
          style={{ fontVariant: "small-caps" }}
        >
          {WORDMARK}
        </text>
      </svg>

      {/* Camera rig - everything inside scales during the final zoom */}
      <motion.div
        className="absolute inset-0"
        style={{ transformOrigin: "50% 47%", willChange: "transform" }}
        initial={false}
        animate={revealed ? { scale: reduced ? 1 : 45 } : { scale: 1 }}
        transition={{ duration: 1.6, ease: [0.7, 0, 0.9, 0.4] }}
        onAnimationComplete={() => {
          if (phaseRef.current === "zoom") setPhase("exit");
        }}
      >
        {/* 1 - the world behind the letters */}
        <video
          ref={videoRef}
          src={VIDEO_SRC}
          muted
          loop
          autoPlay
          playsInline
          preload="auto"
          className="absolute inset-0 h-full w-full object-cover"
        />

        {/* 2 - ocean tide occluder (above the waterline stays near-black) */}
        {masked && (
          <svg
            className="absolute inset-0 h-full w-full"
            width={w}
            height={h}
            aria-hidden
          >
            <path ref={pathBRef} fill="rgba(5,5,5,0.55)" />
            <path ref={pathARef} fill="rgba(5,5,5,0.94)" />
          </svg>
        )}

        {/* 3 - typography knockout: #050505 everywhere except inside letters */}
        {masked && (
          <motion.svg
            className="absolute inset-0 h-full w-full"
            width={w}
            height={h}
            aria-hidden
            initial={false}
            animate={revealed ? { opacity: 0 } : { opacity: 1 }}
            transition={{
              duration: 0.55,
              delay: revealed ? 0.6 : 0,
              ease: "easeIn",
            }}
          >
            <defs>
              <mask
                id="tml-knockout"
                maskUnits="userSpaceOnUse"
                x={0}
                y={0}
                width={w}
                height={h}
              >
                <rect width={w} height={h} fill="#fff" />
                <text {...sharedText} fill="#000">
                  {WORDMARK}
                </text>
              </mask>
            </defs>
            <rect width={w} height={h} fill={BG} mask="url(#tml-knockout)" />
            {/* permanent faint silhouette so the wordmark reads at 0% */}
            <text
              {...sharedText}
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth={Math.max(1, fontSize * 0.008)}
            >
              {WORDMARK}
            </text>
          </motion.svg>
        )}
      </motion.div>

      {/* 4 - Luffy, small, running beneath the typography */}
      <motion.img
        src={LUFFY_SRC}
        alt=""
        draggable={false}
        className="absolute select-none"
        style={{ height: "clamp(80px, 12vw, 120px)", bottom: "16%", left: 0 }}
        initial={{ x: "-15vw", opacity: 0.9 }}
        animate={
          revealed
            ? { opacity: 0 }
            : { x: ["-15vw", "115vw"], opacity: 0.9 }
        }
        transition={
          revealed
            ? { duration: 0.3 }
            : { duration: 9.5, repeat: Infinity, ease: "linear" }
        }
      />
    </motion.div>
  );
}
