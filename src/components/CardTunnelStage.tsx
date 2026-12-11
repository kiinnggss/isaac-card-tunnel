import { useMemo } from "react";
import type { TunnelProject } from "../data/portfolio";
import { EditorialCardFace } from "./EditorialCardFace";

interface CardTunnelStageProps {
  projects: TunnelProject[];
  /** 0..1 crane descent: 0 = overhead crane view, 1 = gallery floor */
  descent: number;
  /** Continuous active index on the floor (0 .. projects.length - 1) */
  continuousIndex: number;
  activeIndex: number;
  pointer: { x: number; y: number };
  onSelectProject: (index: number) => void;
  onStepInside: (project: TunnelProject) => void;
}

const COLUMNS = 14;
const ROWS = 4;
const CYLINDER_RADIUS = 820;
const CARD_WIDTH = 306;
const CARD_HEIGHT = 182;
const ROW_SPACING = 196;

export function CardTunnelStage({
  projects,
  descent,
  continuousIndex,
  activeIndex,
  pointer,
  onSelectProject,
  onStepInside,
}: CardTunnelStageProps) {
  const count = projects.length;
  const stepAngle = 360 / COLUMNS;

  // Build 56 curved panels (4 dense rows x 14 columns) mapped across the 9 portfolio works
  const wallPanels = useMemo(() => {
    const panels: {
      key: string;
      row: number;
      col: number;
      angle: number;
      y: number;
      projectIndex: number;
      project: TunnelProject;
    }[] = [];

    for (let row = 0; row < ROWS; row++) {
      const yOffset = (row - 1.5) * ROW_SPACING;
      const rowPhase = row % 2 === 0 ? 0 : stepAngle * 0.45;

      for (let col = 0; col < COLUMNS; col++) {
        const projectIndex = (col + row * 4) % count;
        const angle = col * stepAngle + rowPhase;
        panels.push({
          key: `r${row}-c${col}`,
          row,
          col,
          angle,
          y: yOffset,
          projectIndex,
          project: projects[projectIndex],
        });
      }
    }
    return panels;
  }, [projects, count, stepAngle]);

  // Smooth cubic ease for camera descent
  const easedDescent = 1 - Math.pow(1 - Math.min(Math.max(descent, 0), 1), 3);

  // Corrected camera rig interpolation:
  // Negative rotateX tilts the far curved wall UP toward the top-left arch and reveals
  // the bright illuminated circular gallery floor below, matching the reference crane shot.
  const cranePitch = -(1 - easedDescent) * 44;
  const craneY = (1 - easedDescent) * 195;
  const craneZ = (1 - easedDescent) * -170 + easedDescent * 145;

  // Cylinder rotation driven by active project index + gentle crane orbit
  const cylinderYaw = continuousIndex * stepAngle + (1 - easedDescent) * -22;

  // Subtle pointer parallax once near floor
  const parallaxYaw = pointer.x * 4.5 * easedDescent;
  const parallaxPitch = -pointer.y * 2.6 * easedDescent;

  // Lifted spotlight card appears cleanly as the camera arrives on the gallery floor
  const liftAlpha = Math.max(0, Math.min(1, (easedDescent - 0.66) / 0.34));
  const activeProject = projects[activeIndex] ?? projects[0];

  // Subtle transition offset when switching between cards on the floor
  const fractional = continuousIndex - Math.round(continuousIndex);
  const spotlightShiftX = -fractional * 70;
  const spotlightTiltY = 9 + pointer.x * 5 - fractional * 8;
  const spotlightTiltX = -pointer.y * 3.5;

  // 3D standing Isaac figure interpolation from overhead crane center -> grounded gallery floor
  // In crane view: smaller, centered on the illuminated alabaster floor disc with a long soft cast shadow.
  // On floor view: grounded full-height figure beside the lifted spotlight card.
  const figureBottomPct = (1 - easedDescent) * 32 + easedDescent * 2.5;
  const figureLeftPct = (1 - easedDescent) * 42 + easedDescent * 55;
  const figureHeightPx = (1 - easedDescent) * 170 + easedDescent * 355;
  const figureRotateX = (1 - easedDescent) * 26;
  const figureParallaxX = pointer.x * -10 * easedDescent;

  return (
    <div
      className="tunnel-viewport relative h-full w-full overflow-hidden select-none"
      aria-label="3D curved portfolio card tunnel"
    >
      {/* Architectural gallery floor glow (strong lit alabaster floor in crane shot, soft bounce on floor) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 64% 58% at ${44 + easedDescent * 4}% ${
            64 + (1 - easedDescent) * 4
          }%, rgba(242, 236, 224, ${0.62 - easedDescent * 0.44}) 0%, rgba(136, 128, 118, ${
            0.34 - easedDescent * 0.24
          }) 38%, rgba(10, 10, 11, 0.96) 76%)`,
        }}
      />

      {/* 3D Cylindrical Gallery World */}
      <div
        className="tunnel-world absolute left-1/2 top-1/2 h-0 w-0"
        style={{
          transform: `translate3d(0px, ${craneY.toFixed(1)}px, ${craneZ.toFixed(
            1
          )}px) rotateX(${(cranePitch + parallaxPitch).toFixed(2)}deg) rotateY(${(
            parallaxYaw - cylinderYaw
          ).toFixed(2)}deg)`,
        }}
      >
        {/* Illuminated circular gallery floor plane inside the cylinder */}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 rounded-full"
          style={{
            width: `${CYLINDER_RADIUS * 2.25}px`,
            height: `${CYLINDER_RADIUS * 2.25}px`,
            marginLeft: `${-CYLINDER_RADIUS * 1.125}px`,
            marginTop: `${-CYLINDER_RADIUS * 1.125}px`,
            transform: `translateY(${ROW_SPACING * 2.05}px) rotateX(90deg)`,
            background:
              "radial-gradient(circle at 50% 50%, rgba(246,241,232,0.92) 0%, rgba(188,180,168,0.58) 44%, rgba(34,31,28,0.88) 76%, rgba(10,10,11,0.98) 100%)",
            opacity: 0.95 - easedDescent * 0.62,
          }}
        />

        {/* Curved 4-tier wall of portfolio cards */}
        {wallPanels.map((panel) => {
          const isActiveOnMiddleRow = panel.row === 1 && panel.projectIndex === activeIndex;
          const dimmed = easedDescent > 0.72 && !isActiveOnMiddleRow;

          return (
            <button
              key={panel.key}
              type="button"
              onClick={() => onSelectProject(panel.projectIndex)}
              aria-label={`Focus ${panel.project.title}`}
              className="tunnel-card-face absolute left-1/2 top-1/2 cursor-pointer text-left transition-opacity duration-500 focus-visible:outline-2 focus-visible:outline-[#D4A359]"
              style={{
                width: `${CARD_WIDTH}px`,
                height: `${CARD_HEIGHT}px`,
                marginLeft: `${-CARD_WIDTH / 2}px`,
                marginTop: `${-CARD_HEIGHT / 2}px`,
                transform: `rotateY(${panel.angle}deg) translate3d(0px, ${panel.y}px, ${-CYLINDER_RADIUS}px)`,
                opacity: isActiveOnMiddleRow && liftAlpha > 0.7 ? 0.14 : dimmed ? 0.72 : 0.98,
              }}
            >
              <EditorialCardFace project={panel.project} variant="wall" />
            </button>
          );
        })}
      </div>

      {/* Depth vignette framing the gallery */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 44% 50%, transparent 34%, rgba(8, 8, 10, 0.44) 72%, rgba(5, 5, 6, 0.86) 100%)",
        }}
      />

      {/* Lifted Foreground Spotlight Card (pulls off the wall at floor level) */}
      {liftAlpha > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-4 sm:px-8 md:justify-start md:pl-[5vw] lg:pl-[7vw]"
          style={{
            opacity: liftAlpha,
          }}
        >
          <div
            onClick={() => onStepInside(activeProject)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onStepInside(activeProject);
              }
            }}
            aria-label={`Step inside ${activeProject.title}`}
            className="pointer-events-auto relative aspect-[16/10] w-full max-w-[520px] cursor-pointer md:w-[50vw] md:max-w-[630px] lg:w-[46vw] lg:max-w-[660px]"
            style={{
              transform: `perspective(1200px) translate3d(${spotlightShiftX.toFixed(
                1
              )}px, ${(1 - liftAlpha) * 44 - 22}px, ${(liftAlpha - 1) * 120}px) rotateY(${spotlightTiltY.toFixed(
                2
              )}deg) rotateX(${spotlightTiltX.toFixed(2)}deg) scale(${(
                0.92 +
                liftAlpha * 0.08
              ).toFixed(3)})`,
              transition: "transform 160ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            <EditorialCardFace
              project={activeProject}
              variant="spotlight"
              onStepInside={() => onStepInside(activeProject)}
            />
          </div>
        </div>
      )}

      {/* 3D Standing Isaac Figure in the Center of the Gallery */}
      <div
        className="pointer-events-none absolute z-[25] hidden -translate-x-1/2 md:block"
        style={{
          left: `${figureLeftPct.toFixed(2)}%`,
          bottom: `${figureBottomPct.toFixed(2)}%`,
          transform: `translate3d(${figureParallaxX.toFixed(1)}px, 0px, 0px)`,
        }}
        aria-hidden="true"
      >
        {/* Long directional floor shadow in crane view + grounded elliptical contact shadow on floor */}
        <div
          className="absolute left-1/2 bottom-2 -z-10 -translate-x-1/2 rounded-full"
          style={{
            width: `${(figureHeightPx * (0.48 + (1 - easedDescent) * 0.25)).toFixed(0)}px`,
            height: `${(figureHeightPx * 0.14).toFixed(0)}px`,
            background:
              "radial-gradient(ellipse at center, rgba(10,10,12,0.72) 0%, rgba(10,10,12,0.34) 52%, transparent 78%)",
            transform: `translate(${((1 - easedDescent) * -28).toFixed(0)}px, ${
              (1 - easedDescent) * -10
            }px) rotate(${((1 - easedDescent) * 28).toFixed(1)}deg)`,
            filter: "blur(6px)",
          }}
        />

        <img
          src="./images/isaac-3d-avatar.webp"
          alt="3D standing figure of Isaac Gbodimowo"
          decoding="sync"
          fetchPriority="high"
          style={{
            height: `${figureHeightPx.toFixed(0)}px`,
            width: "auto",
            transform: `perspective(900px) rotateX(${figureRotateX.toFixed(1)}deg) rotateY(${(
              -8 +
              pointer.x * 4
            ).toFixed(1)}deg)`,
            filter: `brightness(${(0.84 + (1 - easedDescent) * 0.1).toFixed(
              2
            )}) contrast(1.06) drop-shadow(0 20px 28px rgba(0, 0, 0, 0.72))`,
          }}
          className="select-none object-contain"
        />
      </div>
    </div>
  );
}
