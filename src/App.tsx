import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Volume2, VolumeX } from "lucide-react";
import { ThreeTunnelCanvas } from "./components/ThreeTunnelCanvas";
import { IndexOverlay } from "./components/IndexOverlay";
import { ProjectDossierModal } from "./components/ProjectDossierModal";
import { CRANE_BEATS, PROFILE, TUNNEL_PROJECTS, type TunnelProject } from "./data/portfolio";
import { gallerySound } from "./lib/sound";

// Virtual scroll ranges:
// 0 .. CRANE_END = overhead crane descent into the circular gallery (3 narrative beats)
// CRANE_END .. MAX_PROGRESS = gallery floor spanning the 9 works (1 unit per project)
const CRANE_END = 2.6;
const MAX_PROGRESS = CRANE_END + (TUNNEL_PROJECTS.length - 1);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export default function App() {
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Start at overhead crane (0) unless reduced motion is preferred (land directly on floor)
  const initialProgress = prefersReducedMotion ? CRANE_END : 0;

  const targetProgressRef = useRef<number>(initialProgress);
  const currentProgressRef = useRef<number>(initialProgress);
  const lastActiveIndexRef = useRef<number>(0);

  const [renderProgress, setRenderProgress] = useState<number>(initialProgress);
  const [pointer, setPointer] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [soundOn, setSoundOn] = useState<boolean>(false);
  const [indexOpen, setIndexOpen] = useState<boolean>(false);
  const [dossierProject, setDossierProject] = useState<TunnelProject | null>(null);

  const dragStartRef = useRef<{ x: number; y: number; progress: number } | null>(null);

  const modalOpen = indexOpen || dossierProject !== null;

  // Smooth spring animation loop
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const target = targetProgressRef.current;
      const current = currentProgressRef.current;
      const diff = target - current;

      if (Math.abs(diff) > 0.0006) {
        const next = prefersReducedMotion ? target : current + diff * 0.11;
        currentProgressRef.current = next;
        setRenderProgress(next);

        if (next >= CRANE_END - 0.15) {
          const idx = clamp(
            Math.round(next - CRANE_END),
            0,
            TUNNEL_PROJECTS.length - 1
          );
          if (idx !== lastActiveIndexRef.current) {
            lastActiveIndexRef.current = idx;
            gallerySound.playTick(360 + idx * 18);
          }
        }
      } else if (current !== target) {
        currentProgressRef.current = target;
        setRenderProgress(target);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [prefersReducedMotion]);

  const jumpToFloor = useCallback((projectIndex = 0) => {
    const clamped = clamp(projectIndex, 0, TUNNEL_PROJECTS.length - 1);
    targetProgressRef.current = CRANE_END + clamped;
    gallerySound.playTick(420);
  }, []);

  const stepProject = useCallback((delta: number) => {
    const current = targetProgressRef.current;
    if (current < CRANE_END) {
      targetProgressRef.current = CRANE_END;
      return;
    }
    const currentIdx = Math.round(current - CRANE_END);
    const nextIdx =
      (currentIdx + delta + TUNNEL_PROJECTS.length) % TUNNEL_PROJECTS.length;
    targetProgressRef.current = CRANE_END + nextIdx;
  }, []);

  // Wheel navigation
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (modalOpen) return;
      e.preventDefault();
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      const sensitivity = 0.0022;
      targetProgressRef.current = clamp(
        targetProgressRef.current + delta * sensitivity,
        0,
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
          targetProgressRef.current = clamp(
            targetProgressRef.current + 0.9,
            0,
            CRANE_END
          );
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
          gallerySound.playStepInside();
          setDossierProject(TUNNEL_PROJECTS[idx]);
        } else {
          jumpToFloor(0);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, renderProgress, stepProject, jumpToFloor]);

  // Pointer parallax & drag/touch scrubbing
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      setPointer({ x: nx, y: ny });
    }

    if (dragStartRef.current && !modalOpen) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const primaryDelta = Math.abs(dy) > Math.abs(dx) ? -dy : -dx;
      targetProgressRef.current = clamp(
        dragStartRef.current.progress + primaryDelta * 0.0055,
        0,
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
    // Snap gently to the nearest card once on the gallery floor
    if (targetProgressRef.current >= CRANE_END - 0.1) {
      const snapped = clamp(
        Math.round(targetProgressRef.current - CRANE_END),
        0,
        TUNNEL_PROJECTS.length - 1
      );
      targetProgressRef.current = CRANE_END + snapped;
    }
  };

  const handleToggleSound = () => {
    const next = gallerySound.toggle();
    setSoundOn(next);
  };

  const handleOpenDossier = (project: TunnelProject) => {
    gallerySound.playStepInside();
    setDossierProject(project);
  };

  // Derived stage values
  const descent = clamp(renderProgress / CRANE_END, 0, 1);
  const continuousIndex = clamp(
    renderProgress - CRANE_END,
    0,
    TUNNEL_PROJECTS.length - 1
  );
  const activeIndex = clamp(
    Math.round(continuousIndex),
    0,
    TUNNEL_PROJECTS.length - 1
  );
  const activeProject = TUNNEL_PROJECTS[activeIndex];
  const onFloor = descent >= 0.82;

  const craneBeatIndex = clamp(
    Math.floor(descent * CRANE_BEATS.length),
    0,
    CRANE_BEATS.length - 1
  );
  const craneBeat = CRANE_BEATS[craneBeatIndex];

  const handleDossierStep = (delta: number) => {
    if (!dossierProject) return;
    const idx = TUNNEL_PROJECTS.findIndex((p) => p.id === dossierProject.id);
    const nextIdx = (idx + delta + TUNNEL_PROJECTS.length) % TUNNEL_PROJECTS.length;
    jumpToFloor(nextIdx);
    setDossierProject(TUNNEL_PROJECTS[nextIdx]);
  };

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-[#0A0A0B] text-[#F5F2EB] touch-none"
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* 3D WebGL Curved Card Tunnel Stage */}
      <ThreeTunnelCanvas
        projects={TUNNEL_PROJECTS}
        descent={descent}
        continuousIndex={continuousIndex}
        activeIndex={activeIndex}
        pointer={pointer}
        onSelectProject={(idx) => jumpToFloor(idx)}
        onStepInside={handleOpenDossier}
      />

      {/* Film grain atmosphere */}
      <div className="gallery-grain fixed inset-0 z-10" aria-hidden="true" />

      {/* Top Editorial Navigation Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between px-5 py-5 sm:px-8 sm:py-6">
        <button
          type="button"
          onClick={() => {
            targetProgressRef.current = 0;
            gallerySound.playTick(320);
          }}
          className="pointer-events-auto cursor-pointer font-serif text-lg tracking-[0.02em] text-[#F5F2EB]/92 transition hover:text-white sm:text-xl"
        >
          {PROFILE.brand}
        </button>

        <div className="pointer-events-auto flex items-center gap-5 sm:gap-7">
          <button
            type="button"
            onClick={() => setIndexOpen(true)}
            className="cursor-pointer font-sans text-xs tracking-[0.06em] text-[#F5F2EB]/85 transition hover:text-white"
          >
            Index
          </button>

          <button
            type="button"
            onClick={handleToggleSound}
            aria-pressed={soundOn}
            className="inline-flex cursor-pointer items-center gap-1.5 font-sans text-xs tracking-[0.06em] text-[#F5F2EB]/85 transition hover:text-white"
          >
            {soundOn ? (
              <Volume2 className="h-3.5 w-3.5 text-[#D4A359]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#A8A29A]" />
            )}
            <span>{soundOn ? "Sound on" : "Sound off"}</span>
          </button>
        </div>
      </header>

      {/* Right-Edge Architectural Scrim for Index Rail & Bottom Caption Legibility */}
      <div
        className={`pointer-events-none fixed inset-y-0 right-0 z-[26] hidden w-[24rem] transition-opacity duration-500 md:block ${
          onFloor ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "linear-gradient(270deg, rgba(8,8,10,0.96) 0%, rgba(8,8,10,0.9) 42%, rgba(8,8,10,0.55) 72%, transparent 100%)",
        }}
        aria-hidden="true"
      />

      {/* Top header scrim so the brand and nav stay legible over the card wall */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 z-[26] h-36"
        style={{
          background:
            "linear-gradient(180deg, rgba(8,8,10,0.88) 0%, rgba(8,8,10,0.55) 55%, transparent 100%)",
        }}
        aria-hidden="true"
      />

      {/* Right-Hand Vertical Index Rail (visible at gallery floor on desktop) */}
      <nav
        aria-label="Portfolio works index"
        className={`fixed right-6 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-end gap-2 transition-all duration-500 md:flex lg:right-8 ${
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
              className="group flex cursor-pointer items-center gap-2.5 py-0.5 text-right"
            >
              <span
                className={`font-sans text-[11px] tracking-[0.03em] transition ${
                  isActive
                    ? "font-medium text-[#F5F2EB]"
                    : "text-[#F5F2EB]/45 group-hover:text-[#F5F2EB]/85"
                }`}
              >
                {project.shortName}
              </span>
              <span
                className={`block h-px transition-all ${
                  isActive
                    ? "w-6 bg-[#D4A359]"
                    : "w-2 bg-white/25 group-hover:w-4 group-hover:bg-white/55"
                }`}
              />
            </button>
          );
        })}
      </nav>

      {/* Bottom-Right Narrative Overlay: Crane Descent Beats vs Floor Active Project */}
      <section
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col justify-end px-5 pb-6 sm:px-8 sm:pb-8 md:inset-x-auto md:right-8 md:max-w-md md:items-end md:px-0 md:text-right"
      >
        {/* Subtle readability scrim behind bottom editorial text */}
        <div
          className="pointer-events-none absolute -inset-x-8 -bottom-8 -top-16 -z-10 rounded-tl-3xl"
          style={{
            background:
              "radial-gradient(ellipse at 70% 80%, rgba(10,10,11,0.88) 0%, rgba(10,10,11,0.52) 56%, transparent 82%)",
          }}
        />

        {!onFloor ? (
          <div className="pointer-events-auto flex flex-col items-start md:items-end">
            <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] text-[#D8D2C7]">
              <span>{craneBeat.counter}</span>
              <span className="h-px w-8 bg-white/35" />
            </div>

            <h1 className="mt-2 font-serif text-4xl font-normal leading-[1.02] tracking-[-0.015em] text-[#F5F2EB] sm:text-5xl">
              {craneBeat.title}
            </h1>

            <p className="mt-2.5 max-w-[36ch] text-xs leading-relaxed text-[#CFC9BE] sm:text-sm">
              {craneBeat.caption}
            </p>

            <div className="mt-4 flex items-center gap-4">
              <button
                type="button"
                onClick={() => jumpToFloor(0)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#D4A359]/60 bg-[#D4A359]/15 px-4 py-1.5 font-sans text-xs font-medium tracking-[0.04em] text-[#F5F2EB] transition hover:bg-[#D4A359] hover:text-[#0A0A0B]"
              >
                <span>Enter gallery floor</span>
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-[#A8A29A] sm:inline">
                Scroll or drag
              </span>
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex flex-col items-start md:items-end">
            <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] text-[#D8D2C7]">
              <span>
                {activeProject.slot} / 0{TUNNEL_PROJECTS.length}
              </span>
              <span className="h-px w-8 bg-[#D4A359]/70" />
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
                className="inline-flex cursor-pointer items-center gap-1.5 font-sans text-xs font-medium tracking-[0.04em] text-[#F5F2EB] underline decoration-[#D4A359]/70 underline-offset-4 transition hover:text-[#D4A359]"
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

      {/* Bottom-Left Subtle Navigation Controls (helpful on touch & keyboard discovery) */}
      <div className="pointer-events-none fixed bottom-6 left-5 z-30 hidden items-center gap-2 sm:left-8 md:flex">
        <button
          type="button"
          onClick={() => stepProject(-1)}
          aria-label="Previous work"
          className="pointer-events-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/40 text-[#F5F2EB]/80 backdrop-blur-md transition hover:border-[#D4A359]/60 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => stepProject(1)}
          aria-label="Next work"
          className="pointer-events-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/40 text-[#F5F2EB]/80 backdrop-blur-md transition hover:border-[#D4A359]/60 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#A8A29A]">
          Scroll · Drag · Arrows
        </span>
      </div>

      {/* Mobile Prev/Next Floating Pills */}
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
        onClose={() => setDossierProject(null)}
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
