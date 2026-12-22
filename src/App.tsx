import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { ThreeTunnelCanvas } from "./components/ThreeTunnelCanvas";
import { IndexOverlay } from "./components/IndexOverlay";
import { ProjectDossierModal } from "./components/ProjectDossierModal";
import { CRANE_BEATS, PROFILE, TUNNEL_PROJECTS, type TunnelProject } from "./data/portfolio";
import { gallerySound } from "./lib/sound";

// Virtual scroll ranges:
// 0 .. CRANE_END = 4-beat flight into the curved amphitheater (Beat 0 ribbon -> Beat 1 01/03 -> Beat 2 03/03 -> Beat 3 floor)
// CRANE_END .. MAX_PROGRESS = gallery floor spanning the 9 works (1 unit per project)
const CRANE_END = 3.0;
const MAX_PROGRESS = CRANE_END + (TUNNEL_PROJECTS.length - 1);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readInitialProgress(prefersReducedMotion: boolean): number {
  if (typeof window !== "undefined") {
    const raw = new URLSearchParams(window.location.search).get("progress");
    if (raw !== null && raw.trim() !== "") {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        return clamp(parsed, 0, MAX_PROGRESS);
      }
    }
  }
  return prefersReducedMotion ? CRANE_END : 0;
}

declare global {
  interface Window {
    __setTunnelProgress?: (progress: number) => void;
  }
}

export default function App() {
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const initialProgress = readInitialProgress(prefersReducedMotion);
  const hasExplicitProgressParam =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("progress") !== null;

  const targetProgressRef = useRef<number>(initialProgress);
  const currentProgressRef = useRef<number>(initialProgress);
  const autoWalkActiveRef = useRef<boolean>(
    !prefersReducedMotion && !hasExplicitProgressParam && initialProgress < CRANE_END
  );
  const autoWalkStartMsRef = useRef<number | null>(null);
  const lastActiveIndexRef = useRef<number>(
    clamp(Math.round(Math.max(0, initialProgress - CRANE_END)), 0, TUNNEL_PROJECTS.length - 1)
  );

  const [renderProgress, setRenderProgress] = useState<number>(initialProgress);
  const [pointer, setPointer] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [indexOpen, setIndexOpen] = useState<boolean>(false);
  const [dossierProject, setDossierProject] = useState<TunnelProject | null>(null);
  const [steppingInto, setSteppingInto] = useState<boolean>(false);
  const stepTimerRef = useRef<number | null>(null);

  const dragStartRef = useRef<{ x: number; y: number; progress: number } | null>(null);

  const modalOpen = indexOpen || dossierProject !== null;

  useEffect(() => {
    // Attempt default-on audio immediately on load; if the browser suspends autoplay,
    // any touch, click, scroll, or keypress resumes AudioContext cleanly.
    gallerySound.enable(false);

    const unlock = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-sound-toggle]")) return;
      if (gallerySound.unlockOnGesture()) {
        setSoundOn(true);
      }
    };
    window.addEventListener("touchstart", unlock, { passive: true });
    window.addEventListener("touchend", unlock, { passive: true });
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("click", unlock, { passive: true });
    window.addEventListener("wheel", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("touchstart", unlock);
      window.removeEventListener("touchend", unlock);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("click", unlock);
      window.removeEventListener("wheel", unlock);
      window.removeEventListener("keydown", unlock);
      if (stepTimerRef.current !== null) window.clearTimeout(stepTimerRef.current);
    };
  }, []);

  // Deterministic inspection hook for automated beat verification
  useEffect(() => {
    window.__setTunnelProgress = (nextProgress: number) => {
      if (!Number.isFinite(nextProgress)) return;
      autoWalkActiveRef.current = false;
      const clamped = clamp(nextProgress, 0, MAX_PROGRESS);
      targetProgressRef.current = clamped;
      currentProgressRef.current = clamped;
      setRenderProgress(clamped);
    };
    return () => {
      delete window.__setTunnelProgress;
    };
  }, []);

  // Automatic cinematic walk-in (0.35s hold -> 2.35s steady stride walk -> 0.70s Arrival Ring turn -> project floor)
  // plus smooth spring animation loop once the user browses projects.
  useEffect(() => {
    let rafId = 0;

    const tick = (nowMs: number) => {
      if (autoWalkActiveRef.current) {
        if (autoWalkStartMsRef.current === null) {
          autoWalkStartMsRef.current = nowMs;
        }
        const elapsedSec = (nowMs - autoWalkStartMsRef.current) / 1000;
        const HOLD_SEC = 0.75;
        const WALK_SEC = 7.4;
        const TURN_SEC = 1.45;
        let nextProgress = 0;

        if (elapsedSec <= HOLD_SEC) {
          nextProgress = 0;
        } else if (elapsedSec <= HOLD_SEC + WALK_SEC) {
          const wt = (elapsedSec - HOLD_SEC) / WALK_SEC;
          nextProgress = wt * (CRANE_END * 0.8);
        } else if (elapsedSec <= HOLD_SEC + WALK_SEC + TURN_SEC) {
          const tt = (elapsedSec - HOLD_SEC - WALK_SEC) / TURN_SEC;
          nextProgress = CRANE_END * (0.8 + tt * 0.2);
        } else {
          nextProgress = CRANE_END;
          autoWalkActiveRef.current = false;
        }

        targetProgressRef.current = nextProgress;
        currentProgressRef.current = nextProgress;
        setRenderProgress(nextProgress);
        gallerySound.updateMotion(
          elapsedSec > HOLD_SEC && elapsedSec < HOLD_SEC + WALK_SEC ? 0.55 : 0.15,
          clamp(nextProgress / CRANE_END, 0, 1)
        );
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const target = targetProgressRef.current;
      const current = currentProgressRef.current;
      const diff = target - current;

      if (Math.abs(diff) > 0.0006) {
        const next = prefersReducedMotion ? target : current + diff * 0.11;
        currentProgressRef.current = next;
        setRenderProgress(next);
        gallerySound.updateMotion(Math.min(1, Math.abs(diff) * 1.4), clamp(next / CRANE_END, 0, 1));

        if (next >= CRANE_END - 0.15) {
          const idx = clamp(Math.round(next - CRANE_END), 0, TUNNEL_PROJECTS.length - 1);
          if (idx !== lastActiveIndexRef.current) {
            lastActiveIndexRef.current = idx;
            gallerySound.playTick(360 + idx * 18);
          }
        }
      } else if (current !== target) {
        currentProgressRef.current = target;
        setRenderProgress(target);
        gallerySound.updateMotion(0, clamp(target / CRANE_END, 0, 1));
      } else {
        gallerySound.updateMotion(0, clamp(current / CRANE_END, 0, 1));
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [prefersReducedMotion]);

  const jumpToFloor = useCallback((projectIndex = 0) => {
    autoWalkActiveRef.current = false;
    const clamped = clamp(projectIndex, 0, TUNNEL_PROJECTS.length - 1);
    targetProgressRef.current = CRANE_END + clamped;
    gallerySound.playTick(420);
  }, []);

  const stepProject = useCallback((delta: number) => {
    autoWalkActiveRef.current = false;
    const current = targetProgressRef.current;
    if (current < CRANE_END) {
      targetProgressRef.current = CRANE_END;
      return;
    }
    const currentIdx = Math.round(current - CRANE_END);
    const nextIdx = (currentIdx + delta + TUNNEL_PROJECTS.length) % TUNNEL_PROJECTS.length;
    targetProgressRef.current = CRANE_END + nextIdx;
  }, []);

  const handleOpenDossier = useCallback(
    (project: TunnelProject) => {
      gallerySound.playStepInside();
      if (stepTimerRef.current !== null) {
        window.clearTimeout(stepTimerRef.current);
        stepTimerRef.current = null;
      }
      if (prefersReducedMotion) {
        setDossierProject(project);
        return;
      }
      // Snappy 180ms camera push-in so dossier opens well within the 400ms Doherty Threshold
      setSteppingInto(true);
      stepTimerRef.current = window.setTimeout(() => {
        stepTimerRef.current = null;
        setDossierProject(project);
      }, 180);
    },
    [prefersReducedMotion]
  );

  const handleCloseDossier = useCallback(() => {
    if (stepTimerRef.current !== null) {
      window.clearTimeout(stepTimerRef.current);
      stepTimerRef.current = null;
    }
    setDossierProject(null);
    setSteppingInto(false);
  }, []);

  // Wheel navigation (keeps user on the project floor once arrived so casual upward flicks never leave the projects)
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (modalOpen) return;
      e.preventDefault();
      if (autoWalkActiveRef.current) {
        autoWalkActiveRef.current = false;
        targetProgressRef.current = CRANE_END;
        return;
      }
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const sensitivity = 0.0018;
      const minFloor = currentProgressRef.current >= CRANE_END - 0.1 ? CRANE_END : 0;
      targetProgressRef.current = clamp(
        targetProgressRef.current + delta * sensitivity,
        minFloor,
        MAX_PROGRESS
      );
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    return () => window.removeEventListener("wheel", onWheel);
  }, [modalOpen]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        if (targetProgressRef.current < CRANE_END - 0.1) {
          targetProgressRef.current = clamp(targetProgressRef.current + 0.9, 0, CRANE_END);
        } else {
          stepProject(1);
        }
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        if (targetProgressRef.current <= CRANE_END + 0.05) {
          targetProgressRef.current = clamp(targetProgressRef.current - 0.9, 0, CRANE_END);
        } else {
          stepProject(-1);
        }
      } else if (e.key === "Enter") {
        if (renderProgress >= CRANE_END - 0.2) {
          const idx = clamp(
            Math.round(renderProgress - CRANE_END),
            0,
            TUNNEL_PROJECTS.length - 1
          );
          handleOpenDossier(TUNNEL_PROJECTS[idx]);
        } else {
          jumpToFloor(0);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, renderProgress, stepProject, jumpToFloor, handleOpenDossier]);

  // Pointer parallax & drag/touch scrubbing
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      setPointer({ x: nx, y: ny });
    }

    if (dragStartRef.current && !modalOpen) {
      autoWalkActiveRef.current = false;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const primaryDelta = Math.abs(dy) > Math.abs(dx) ? -dy : -dx;
      const minFloor = dragStartRef.current.progress >= CRANE_END - 0.1 ? CRANE_END : 0;
      targetProgressRef.current = clamp(
        dragStartRef.current.progress + primaryDelta * 0.0055,
        minFloor,
        MAX_PROGRESS
      );
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (modalOpen) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, a")) return;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      progress: targetProgressRef.current,
    };
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (targetProgressRef.current >= CRANE_END - 0.1) {
      const snapped = clamp(
        Math.round(targetProgressRef.current - CRANE_END),
        0,
        TUNNEL_PROJECTS.length - 1
      );
      targetProgressRef.current = CRANE_END + snapped;
    }
  };

  const handleReplayWalk = useCallback(() => {
    setIndexOpen(false);
    setDossierProject(null);
    setSteppingInto(false);
    if (!gallerySound.isUserMuted()) {
      gallerySound.enable(false);
      setSoundOn(true);
    }
    targetProgressRef.current = 0;
    currentProgressRef.current = 0;
    setRenderProgress(0);
    if (!prefersReducedMotion) {
      autoWalkStartMsRef.current = null;
      autoWalkActiveRef.current = true;
    }
  }, [prefersReducedMotion]);

  const handleToggleSound = () => {
    const next = gallerySound.toggle();
    setSoundOn(next);
  };

  // Derived stage values
  const descent = clamp(renderProgress / CRANE_END, 0, 1);
  const continuousIndex = clamp(renderProgress - CRANE_END, 0, TUNNEL_PROJECTS.length - 1);
  const activeIndex = clamp(Math.round(continuousIndex), 0, TUNNEL_PROJECTS.length - 1);
  const activeProject = TUNNEL_PROJECTS[activeIndex];
  const onFloor = descent >= 0.9;

  // Beat caption selection:
  // Beat 0 (u < 0.14): uncluttered opening ribbon shot (no bottom-right overlay)
  // Beat 1 (0.14 <= u < 0.56): 01 / 03 "Every card is a system."
  // Beat 2 (0.56 <= u < 0.92): 03 / 03 "Pull one off the wall."
  const showIntroCaption = !onFloor && descent >= 0.14;
  const craneBeat = descent < 0.56 ? CRANE_BEATS[0] : CRANE_BEATS[1];

  const handleDossierStep = (delta: number) => {
    if (!dossierProject) return;
    const idx = TUNNEL_PROJECTS.findIndex((p) => p.id === dossierProject.id);
    const nextIdx = (idx + delta + TUNNEL_PROJECTS.length) % TUNNEL_PROJECTS.length;
    jumpToFloor(nextIdx);
    setDossierProject(TUNNEL_PROJECTS[nextIdx]);
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-black text-[#F5F2EB] touch-none"
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* 3D WebGL Wide 4-Row Concave Card Tunnel */}
      <ThreeTunnelCanvas
        projects={TUNNEL_PROJECTS}
        descent={descent}
        continuousIndex={continuousIndex}
        activeIndex={activeIndex}
        pointer={pointer}
        steppingInto={steppingInto}
        onSelectProject={(idx) => jumpToFloor(idx)}
        onStepInside={handleOpenDossier}
      />

      {/* Subtle architectural film grain */}
      <div className="gallery-grain fixed inset-0 z-10" aria-hidden="true" />

      {/* Minimal Top Editorial Navigation Bar (matching Maison Ardent / Index — Sound on) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-5 py-5 sm:px-8 sm:py-6">
        <button
          type="button"
          onClick={handleReplayWalk}
          className="pointer-events-auto cursor-pointer font-serif text-lg tracking-[0.02em] text-[#F5F2EB]/92 drop-shadow-[0_1px_8px_rgba(0,0,0,0.85)] transition hover:text-white sm:text-xl"
        >
          {PROFILE.brand}
        </button>

        <div className="pointer-events-auto flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={handleReplayWalk}
            aria-label="Replay entrance walk"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-black/45 px-3 py-1 font-sans text-xs tracking-[0.04em] text-[#F5F2EB]/92 backdrop-blur-sm drop-shadow-[0_1px_8px_rgba(0,0,0,0.85)] transition hover:border-white/45 hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Replay</span>
          </button>

          <button
            type="button"
            onClick={() => setIndexOpen(true)}
            className="cursor-pointer font-sans text-xs tracking-[0.05em] text-[#F5F2EB]/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.85)] transition hover:text-white"
          >
            Index
          </button>

          <span className="hidden h-px w-6 bg-white/30 sm:block sm:w-8" aria-hidden="true" />

          <button
            type="button"
            data-sound-toggle="true"
            onClick={handleToggleSound}
            aria-pressed={soundOn}
            className="cursor-pointer font-sans text-xs tracking-[0.05em] text-[#F5F2EB]/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.85)] transition hover:text-white"
          >
            {soundOn ? "Sound on" : "Sound off"}
          </button>
        </div>
      </header>

      {/* Right-Hand Vertical Index Rail (visible ONLY on the floor view, pinned cleanly in upper-right clear of bottom title) */}
      <nav
        aria-label="Portfolio works index"
        className={`fixed right-6 top-20 z-30 hidden flex-col items-end gap-1.5 transition-all duration-500 md:flex lg:right-8 ${
          onFloor
            ? "pointer-events-auto translate-x-0 opacity-100"
            : "pointer-events-none translate-x-4 opacity-0"
        }`}
      >
        {TUNNEL_PROJECTS.map((project, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={project.id}
              type="button"
              onClick={() => jumpToFloor(idx)}
              className="group flex cursor-pointer items-center gap-2.5 py-0.5 text-right drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)]"
            >
              <span
                className={`font-sans text-[11px] tracking-[0.03em] transition ${
                  isActive
                    ? "font-medium text-[#F5F2EB]"
                    : "text-[#F5F2EB]/60 group-hover:text-[#F5F2EB]"
                }`}
              >
                {project.shortName}
              </span>
              <span
                className={`block h-px transition-all ${
                  isActive
                    ? "w-6 bg-[#F5F2EB]"
                    : "w-2 bg-white/35 group-hover:w-4 group-hover:bg-white/75"
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* Bottom-Right Narrative Overlay (hidden on pure Beat 0 ribbon shot; shown on Beat 1, Beat 2, and Floor) */}
      {(showIntroCaption || onFloor) && (
        <section
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col justify-end px-5 pb-6 sm:px-8 sm:pb-8 md:inset-x-auto md:right-8 md:max-w-md md:items-end md:px-0 md:text-right"
        >
          {/* Soft dark oval scrim behind bottom-right caption text */}
          <div
            className="pointer-events-none absolute -inset-x-10 -bottom-10 -top-12 -z-10 rounded-full"
            style={{
              background:
                "radial-gradient(ellipse at 65% 60%, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.52) 48%, rgba(0,0,0,0) 76%)",
            }}
          />

          {!onFloor ? (
            <div className="pointer-events-auto flex flex-col items-start md:items-end">
              <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] text-[#D8D2C7]">
                <span>{craneBeat.counter}</span>
                <span className="h-px w-8 bg-white/40" />
              </div>

              <h1 className="mt-2 font-serif text-4xl font-normal leading-[1.02] tracking-[-0.015em] text-[#F5F2EB] sm:text-5xl">
                {craneBeat.title}
              </h1>

              <p className="mt-2.5 max-w-[34ch] text-xs leading-relaxed text-[#CFC9BE] sm:text-sm">
                {craneBeat.caption}
              </p>
            </div>
          ) : (
            <div className="pointer-events-auto flex flex-col items-start md:items-end">
              <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] text-[#D8D2C7]">
                <span>
                  {activeProject.slot} / {String(TUNNEL_PROJECTS.length).padStart(2, "0")}
                </span>
                <span className="h-px w-8 bg-white/45" />
              </div>

              <h1 className="mt-1.5 font-serif text-4xl font-normal leading-[1.02] tracking-[-0.015em] text-[#F5F2EB] sm:text-5xl lg:text-[54px]">
                {activeProject.title}
              </h1>

              <div className="mt-1.5 font-sans text-xs tracking-[0.05em] text-[#C8C2B7]">
                {activeProject.subtitle}
              </div>

              <p className="mt-1.5 max-w-[34ch] font-serif text-base italic text-[#E2DCD0] sm:text-lg">
                &ldquo;{activeProject.tagline}&rdquo;
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => handleOpenDossier(activeProject)}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-sans text-xs font-medium tracking-[0.04em] text-[#F5F2EB] transition hover:text-[#D4A359]"
                >
                  <span>Step inside</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                <a
                  href={activeProject.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-sans text-xs tracking-[0.04em] text-[#C8C2B7] transition hover:text-white"
                >
                  <span>Open in a new tab</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Subtle Mobile-Only Prev/Next Controls on Floor */}
      {onFloor && (
        <div className="pointer-events-none fixed inset-x-5 top-16 z-30 flex items-center justify-between md:hidden">
          <button
            type="button"
            onClick={() => stepProject(-1)}
            aria-label="Previous work"
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#F5F2EB] backdrop-blur-md"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            onClick={() => stepProject(1)}
            aria-label="Next work"
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#F5F2EB] backdrop-blur-md"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Project Dossier Modal */}
      <ProjectDossierModal
        project={dossierProject}
        onClose={handleCloseDossier}
        onPrev={() => handleDossierStep(-1)}
        onNext={() => handleDossierStep(1)}
      />

      {/* Full-Screen Index & Biography Overlay */}
      <IndexOverlay
        open={indexOpen}
        projects={TUNNEL_PROJECTS}
        activeIndex={activeIndex}
        onClose={() => setIndexOpen(false)}
        onJumpToProject={(idx) => jumpToFloor(idx)}
      />
    </div>
  );
}
