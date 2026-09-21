"use client";

/**
 * /loader-lab - Standalone loading-screen prototype environment.
 *
 * Direction: premium cinematic journey, NOT a game loading screen.
 * - #050505 base, noise grain, faint atmospheric particles
 * - no visible ocean until the final transition
 * - no percentages or loading indicators inside the loader visual
 * - milestones are environmental (silhouettes, temporary appearances)
 *
 * Self-contained: does NOT touch the production loaders.
 * No asset-loading dependency: all progress is mocked via the panel.
 */

import { useEffect, useRef, useState } from "react";

type Phase = "loading" | "transition" | "done";
type ViewMode = "desktop" | "mobile";

/* Voyager sprite:
   1. Drop a clean, single, consistent run-cycle at public/images/loader-lab/luffy-run.gif
   2. Falls back to the straw hat sprite (consistent silhouette, no aging sequence)
   3. Last resort: a faint ember dot */
const VOYAGER_PRIMARY = "/images/loader-lab/luffy-run.gif";
const VOYAGER_FALLBACK = "/images/straw-hat.webp";

const MILESTONES = [
  { pct: 0,   key: "dark",   caption: "somewhere in the dark" },
  { pct: 25,  key: "gulls",  caption: "wings overhead" },
  { pct: 50,  key: "fog",    caption: "through the fog" },
  { pct: 75,  key: "storm",  caption: "the sky growls" },
  { pct: 100, key: "island", caption: "something on the horizon" },
] as const;

/* Route: one long elegant arc, low visibility */
const VB_W = 1000;
const VB_H = 560;
const ROUTE_D = "M 40 440 C 300 385, 620 330, 960 180";

/* Deterministic particle field (no Math.random -> hydration-safe) */
const PARTICLES = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37.3) % 100,
  delay: -((i * 1.9) % 18),
  dur: 18 + (i % 9) * 2.5,
  size: 1 + (i % 3) * 0.7,
  opacity: 0.05 + (i % 5) * 0.03,
}));

export default function LoaderLabPage() {
  const [target, setTarget] = useState(0);
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<Phase>("loading");
  const [mode, setMode] = useState<ViewMode>("desktop");
  const [autoPlay, setAutoPlay] = useState(false);
  const [sprite, setSprite] = useState<string | null>(VOYAGER_PRIMARY);
  const [replayKey, setReplayKey] = useState(0);

  const pathRef = useRef<SVGPathElement | null>(null);
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [waypoints, setWaypoints] = useState<{ x: number; y: number; pct: number }[]>([]);
  const [pos, setPos] = useState({ x: 40, y: 440 });

  useEffect(() => {
    const path = pathRef.current;
    if (!path) return;
    const len = path.getTotalLength();
    setWaypoints(
      MILESTONES.map((m) => {
        const p = path.getPointAtLength((m.pct / 100) * len);
        return { x: p.x, y: p.y, pct: m.pct };
      })
    );
  }, [replayKey]);

  /* Eased progress toward target (slow, deliberate pacing) */
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      setProgress((prev) => {
        if (prev === target) return prev;
        const next = prev + (target - prev) * 0.03;
        return Math.abs(target - next) < 0.05 ? target : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  /* Voyager follows the route */
  useEffect(() => {
    const path = pathRef.current;
    if (!path) return;
    const len = path.getTotalLength();
    const p = path.getPointAtLength((Math.min(progress, 100) / 100) * len);
    setPos({ x: p.x, y: p.y });
  }, [progress, replayKey]);

  /* Simulated auto-progression */
  useEffect(() => {
    if (!autoPlay || phase !== "loading") return;
    const id = setInterval(() => {
      setTarget((t) => (t >= 100 ? 100 : Math.min(100, t + 1.5 + Math.random() * 3)));
    }, 450);
    return () => clearInterval(id);
  }, [autoPlay, phase]);

  useEffect(() => () => { if (transitionTimer.current) clearTimeout(transitionTimer.current); }, []);

  const jumpTo = (pct: number) => {
    if (phase !== "loading") replay(false);
    setAutoPlay(false);
    setTarget(pct);
  };

  const replay = (startAuto = true) => {
    if (transitionTimer.current) clearTimeout(transitionTimer.current);
    setPhase("loading");
    setProgress(0);
    setTarget(0);
    setAutoPlay(startAuto);
    setReplayKey((k) => k + 1);
  };

  const triggerFinal = () => {
    setAutoPlay(false);
    setTarget(100);
    setProgress(100);
    setPhase("transition");
    transitionTimer.current = setTimeout(() => setPhase("done"), 2800);
  };

  const onSpriteError = () =>
    setSprite((s) => (s === VOYAGER_PRIMARY ? VOYAGER_FALLBACK : null));

  const active =
    [...MILESTONES].reverse().find((m) => progress + 0.5 >= m.pct) ?? MILESTONES[0];

  return (
    <main className="lab">
      <header className="lab-header">
        <h1>Loader Lab</h1>
        <p>cinematic journey prototype \u00B7 mocked progress \u00B7 production loader untouched</p>
      </header>

      {/* ---------- PREVIEW ---------- */}
      <section className="preview-area">
        <div key={replayKey} className={`frame ${mode}`}>
          {/* atmosphere */}
          <div className="fog f1" />
          <div className="fog f2" />
          <div className="fog f3" />
          {PARTICLES.map((p, i) => (
            <span
              key={i}
              className="particle"
              style={{
                left: `${p.left}%`,
                width: p.size,
                height: p.size,
                opacity: p.opacity,
                animationDuration: `${p.dur}s`,
                animationDelay: `${p.delay}s`,
              }}
            />
          ))}

          {/* route - barely-there constellation line */}
          <svg className="route" viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="none" aria-hidden>
            <path d={ROUTE_D} className="route-base" />
            <path
              ref={pathRef}
              d={ROUTE_D}
              className="route-fill"
              pathLength={100}
              style={{ strokeDasharray: 100, strokeDashoffset: 100 - Math.min(progress, 100) }}
            />
          </svg>

          {waypoints.map((w) => (
            <div
              key={w.pct}
              className={`waypoint ${progress + 0.5 >= w.pct ? "reached" : ""}`}
              style={{ left: `${(w.x / VB_W) * 100}%`, top: `${(w.y / VB_H) * 100}%` }}
            />
          ))}

          {/* voyager - single consistent sprite */}
          <div
            className="voyager"
            style={{ left: `${(pos.x / VB_W) * 100}%`, top: `${(pos.y / VB_H) * 100}%` }}
          >
            {sprite ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={sprite} alt="" onError={onSpriteError} />
            ) : (
              <span className="voyager-ember" />
            )}
          </div>

          {/* environmental milestone moments (not UI) */}
          <div className="env" key={`env-${active.key}-${replayKey}`}>
            {active.key === "gulls" && (
              <svg className="gulls" viewBox="0 0 120 40" aria-hidden>
                <path d="M10 22 Q 18 14 26 22 Q 34 14 42 22" />
                <path d="M62 12 Q 69 6 76 12 Q 83 6 90 12" />
              </svg>
            )}
            {active.key === "fog" && <div className="fogbank" />}
            {active.key === "storm" && <div className="flash" />}
            {active.key === "island" && (
              <>
                <div className="island" />
                <div className="island-haze" />
              </>
            )}
          </div>

          {/* whisper caption - the only text, intentionally faint */}
          {phase === "loading" && (
            <div className="caption" key={`cap-${active.key}`}>
              {active.caption}
            </div>
          )}

          {/* grain + vignette on top */}
          <div className="noise" />
          <div className="vignette" />

          {/* finale - the emotional peak: dawn breaks, the sea appears */}
          {phase !== "loading" && (
            <div className="exit">
              <div className="dawnsky" />
              <div className="sunbloom" />
              <div className="sea">
                <div className="sea-shimmer" />
              </div>
              {phase === "done" && (
                <div className="finale">
                  <h2>SET SAIL</h2>
                  <p>the horizon is only the beginning</p>
                  <button onClick={() => replay(true)}>replay</button>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ---------- CONTROL PANEL (lab tooling, not part of the loader) ---------- */}
      <section className="panel">
        <div className="group">
          <label>Mock progress</label>
          <div className="row">
            {[0, 25, 50, 75, 100].map((p) => (
              <button key={p} className={target === p ? "on" : ""} onClick={() => jumpTo(p)}>
                {p}%
              </button>
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(target)}
            onChange={(e) => jumpTo(Number(e.target.value))}
            aria-label="Scrub progress"
          />
        </div>

        <div className="group">
          <label>Playback</label>
          <div className="row">
            <button className={autoPlay ? "on" : ""} onClick={() => setAutoPlay((a) => !a)}>
              {autoPlay ? "pause auto-play" : "auto-play"}
            </button>
            <button onClick={() => replay(true)}>replay</button>
            <button className="danger" onClick={triggerFinal} disabled={phase !== "loading"}>
              trigger final transition
            </button>
          </div>
        </div>

        <div className="group">
          <label>Preview mode</label>
          <div className="row">
            <button className={mode === "desktop" ? "on" : ""} onClick={() => setMode("desktop")}>
              desktop
            </button>
            <button className={mode === "mobile" ? "on" : ""} onClick={() => setMode("mobile")}>
              mobile
            </button>
          </div>
        </div>

        <div className="group status">
          <label>Status</label>
          <p>
            phase <code>{phase}</code> \u00B7 moment <code>{active.key}</code> \u00B7 sprite{" "}
            <code>{sprite === VOYAGER_PRIMARY ? "custom" : sprite ? "straw-hat" : "ember"}</code>
          </p>
        </div>
      </section>

      <style dangerouslySetInnerHTML={{ __html: css }} />
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Lab-local styles                                                     */
/* ------------------------------------------------------------------ */
const css = `
.lab { min-height: 100vh; background: #050505; color: #d7d4cc; font-family: ui-sans-serif, system-ui, sans-serif; padding: 24px 16px 64px; display: flex; flex-direction: column; align-items: center; gap: 20px; }
.lab-header { text-align: center; }
.lab-header h1 { font-size: 18px; font-weight: 500; letter-spacing: 0.35em; text-transform: uppercase; margin: 0; opacity: .85; }
.lab-header p { margin: 8px 0 0; font-size: 11px; letter-spacing: .08em; opacity: 0.4; }

/* ---- preview frames ---- */
.preview-area { display: flex; justify-content: center; width: 100%; }
.frame { position: relative; overflow: hidden; border-radius: 10px; background: #050505; border: 1px solid rgba(255,255,255,0.07); box-shadow: 0 30px 80px rgba(0,0,0,0.8); transition: width .45s ease, height .45s ease; }
.frame.desktop { width: min(960px, 94vw); height: min(540px, 56vw); }
.frame.mobile  { width: 320px; height: 600px; }

/* ---- atmosphere ---- */
.fog { position: absolute; border-radius: 50%; filter: blur(70px); background: #8fa3b8; pointer-events: none; }
.fog.f1 { width: 60%; height: 42%; top: 8%; left: -12%; opacity: .045; animation: fogDrift 70s ease-in-out infinite alternate; }
.fog.f2 { width: 75%; height: 48%; bottom: -14%; right: -18%; opacity: .035; animation: fogDrift 90s ease-in-out infinite alternate-reverse; }
.fog.f3 { width: 38%; height: 30%; top: 42%; left: 32%; opacity: .028; animation: fogDrift 80s ease-in-out infinite alternate; }
@keyframes fogDrift { from { transform: translate(-5%, 0) } to { transform: translate(7%, -4%) } }
.particle { position: absolute; top: 104%; border-radius: 50%; background: #cdd6e0; pointer-events: none; animation-name: rise; animation-timing-function: linear; animation-iteration-count: infinite; }
@keyframes rise { from { top: 104%; } to { top: -4%; } }
.noise { position: absolute; inset: 0; background-image: url('/images/noise.svg'); opacity: .055; pointer-events: none; z-index: 7; }
.vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 44%, transparent 50%, rgba(0,0,0,.6) 100%); pointer-events: none; z-index: 7; }

/* ---- route: quiet constellation line ---- */
.route { position: absolute; inset: 0; width: 100%; height: 100%; }
.route-base { fill: none; stroke: rgba(255,255,255,0.07); stroke-width: 1.1; stroke-dasharray: 1 9; vector-effect: non-scaling-stroke; }
.route-fill { fill: none; stroke: rgba(255,209,140,0.38); stroke-width: 1.4; stroke-linecap: round; vector-effect: non-scaling-stroke; filter: drop-shadow(0 0 3px rgba(255,209,140,0.18)); transition: stroke-dashoffset .2s linear; }
.waypoint { position: absolute; width: 4px; height: 4px; border-radius: 50%; transform: translate(-50%, -50%); background: rgba(255,255,255,.1); transition: all 1.2s ease; }
.waypoint.reached { background: rgba(255,209,140,.5); box-shadow: 0 0 8px rgba(255,209,140,.25); }

/* ---- voyager ---- */
.voyager { position: absolute; transform: translate(-50%, -85%); transition: left .2s linear, top .2s linear; z-index: 3; }
.voyager img { width: 44px; height: auto; opacity: .92; filter: drop-shadow(0 4px 10px rgba(0,0,0,.7)); animation: bob 3.6s ease-in-out infinite; }
.voyager-ember { display: block; width: 6px; height: 6px; border-radius: 50%; background: #ffd9a0; box-shadow: 0 0 12px 3px rgba(255,200,130,.4); animation: bob 3.6s ease-in-out infinite; }
@keyframes bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-5px) } }

/* ---- environmental milestone moments ---- */
.env { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
.gulls { position: absolute; top: 18%; left: 52%; width: 120px; animation: envPass 9s ease-in-out both; }
.gulls path { fill: none; stroke: rgba(220,228,238,.5); stroke-width: 1.4; stroke-linecap: round; }
@keyframes envPass { 0% { opacity: 0; transform: translateX(20px) } 15% { opacity: .55 } 70% { opacity: .4 } 100% { opacity: 0; transform: translateX(-70px) } }
.fogbank { position: absolute; top: 34%; left: -25%; width: 85%; height: 20%; background: linear-gradient(90deg, transparent, rgba(175,190,205,.10), transparent); filter: blur(16px); animation: bankCross 11s ease-in-out both; }
@keyframes bankCross { 0% { transform: translateX(0); opacity: 0 } 20% { opacity: 1 } 80% { opacity: 1 } 100% { transform: translateX(75%); opacity: 0 } }
.flash { position: absolute; inset: 0; background: radial-gradient(ellipse at 72% 16%, rgba(185,200,228,.55), transparent 52%); opacity: 0; animation: flicker 6s ease-out both; }
@keyframes flicker { 0%,100% { opacity: 0 } 5% { opacity: .5 } 8% { opacity: .04 } 11% { opacity: .32 } 15% { opacity: 0 } 42% { opacity: 0 } 45% { opacity: .22 } 49% { opacity: 0 } }
.island { position: absolute; right: 5%; top: 23%; width: 170px; height: 50px; background: #0a0c0f; border-radius: 55% 75% 0 0 / 100% 100% 0 0; filter: blur(2px); opacity: 0; animation: emerge 4s ease forwards; }
.island-haze { position: absolute; right: 2%; top: 20%; width: 220px; height: 80px; background: radial-gradient(ellipse, rgba(150,170,195,.07), transparent 65%); filter: blur(10px); opacity: 0; animation: emerge 4s ease forwards; }
@keyframes emerge { to { opacity: 1 } }

/* ---- whisper caption ---- */
.caption { position: absolute; bottom: 28px; left: 0; right: 0; text-align: center; font-size: 10px; letter-spacing: .45em; text-transform: lowercase; color: rgba(225,220,210,.34); z-index: 4; animation: whisper 8s ease both; padding: 0 16px; }
@keyframes whisper { 0% { opacity: 0; transform: translateY(6px) } 12% { opacity: 1; transform: none } 85% { opacity: 1 } 100% { opacity: .25 } }

/* ---- finale: dawn breaks ---- */
.exit { position: absolute; inset: 0; z-index: 6; overflow: hidden; }
.dawnsky { position: absolute; inset: 0; background: linear-gradient(180deg, #0a0f1e 0%, #232c4a 42%, #7c5238 74%, #d99c58 100%); opacity: 0; animation: dawnIn 2.6s ease forwards; }
@keyframes dawnIn { to { opacity: 1 } }
.sea { position: absolute; left: 0; right: 0; bottom: 0; height: 32%; background: linear-gradient(180deg, rgba(24,40,66,.95), #0a1424); transform: translateY(102%); animation: seaRise 2.4s cubic-bezier(.2,.7,.15,1) .5s forwards; }
@keyframes seaRise { to { transform: translateY(0) } }
.sea-shimmer { position: absolute; left: 50%; top: 0; width: 30%; height: 100%; transform: translateX(-50%); background: linear-gradient(180deg, rgba(255,200,130,.22), transparent 70%); filter: blur(6px); animation: shimmer 4s ease-in-out 1.2s infinite alternate; opacity: 0; animation-fill-mode: forwards; }
@keyframes shimmer { from { opacity: .5; width: 26% } to { opacity: .9; width: 34% } }
.sunbloom { position: absolute; left: 50%; bottom: 28%; width: 46px; height: 46px; border-radius: 50%; background: radial-gradient(circle, rgba(255,224,160,.95), rgba(255,180,95,.3) 50%, transparent 70%); transform: translate(-50%, 50%) scale(.15); opacity: 0; filter: blur(2px); animation: bloom 3s ease .9s forwards; }
@keyframes bloom { to { transform: translate(-50%, 50%) scale(7); opacity: .95 } }
.finale { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; text-align: center; padding: 0 20px; }
.finale h2 { margin: 0; font-size: 26px; font-weight: 500; color: #f4ead8; text-shadow: 0 2px 24px rgba(0,0,0,.5); animation: trackIn 1.8s ease both; }
@keyframes trackIn { from { letter-spacing: 1em; opacity: 0 } to { letter-spacing: .34em; opacity: 1 } }
.finale p { margin: 0; font-size: 11px; letter-spacing: .3em; color: rgba(244,234,216,.55); animation: fadeUp 1.4s ease .8s both; }
.finale button { margin-top: 18px; background: transparent; color: rgba(244,234,216,.75); border: 1px solid rgba(244,234,216,.3); border-radius: 999px; padding: 8px 26px; font-size: 11px; letter-spacing: .25em; text-transform: uppercase; cursor: pointer; animation: fadeUp 1.4s ease 1.4s both; transition: all .25s ease; }
.finale button:hover { background: rgba(244,234,216,.12); border-color: rgba(244,234,216,.55); }
@keyframes fadeUp { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }

/* ---- control panel ---- */
.panel { width: min(960px, 94vw); display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; background: rgba(255,255,255,.025); border: 1px solid rgba(255,255,255,.07); border-radius: 12px; padding: 16px; }
.group label { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: .18em; opacity: .4; margin-bottom: 8px; }
.row { display: flex; flex-wrap: wrap; gap: 8px; }
.panel button { background: rgba(255,255,255,.05); color: #d7d4cc; border: 1px solid rgba(255,255,255,.12); border-radius: 8px; padding: 7px 14px; font-size: 12px; cursor: pointer; transition: all .15s ease; }
.panel button:hover:not(:disabled) { background: rgba(255,255,255,.1); }
.panel button.on { background: rgba(255,209,140,.9); border-color: rgba(255,209,140,.9); color: #181106; font-weight: 600; }
.panel button.danger { border-color: rgba(217,156,88,.5); color: #d9b88f; }
.panel button.danger:hover:not(:disabled) { background: rgba(217,156,88,.15); }
.panel button:disabled { opacity: .3; cursor: not-allowed; }
.panel input[type=range] { width: 100%; margin-top: 12px; accent-color: #d9a55c; }
.status p { font-size: 11px; opacity: .7; margin: 0; line-height: 1.8; }
.status code { background: rgba(255,255,255,.08); padding: 1px 7px; border-radius: 5px; }
`;
