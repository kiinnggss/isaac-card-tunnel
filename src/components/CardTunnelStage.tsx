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

const COLUMNS = 12;
const ROWS = 3;
const CYLINDER_RADIUS = 760;
const CARD_WIDTH = 340;
const CARD_HEIGHT = 212;
const ROW_SPACING = 236;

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

  // Build 36 curved panels (3 rows x 12 columns) mapped across the 9 portfolio works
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
      const yOffset = (row - 1) * ROW_SPACING;
      const rowPhase = row === 1 ? 0 : row === 0 ? stepAngle * 0.35 : -stepAngle * 0.35;

      for (let col = 0; col < COLUMNS; col++) {
        const projectIndex = (col + row * 3) % count;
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

  // Smooth ease for camera descent
  const easedDescent = 1 - Math.pow(1 - Math.min(Math.max(descent, 0), 1), 3);

  // Camera rig interpolation:
  // Overhead crane (descent=0): pitched down 56deg, pulled back and high above the illuminated circular floor
  // Floor gallery (descent=1): level inside the curved cylinder wall (pitch 0deg)
  const cranePitch = (1 - easedDescent) * 56;
  const craneY = (1 - easedDescent) * -210;
  const craneZ = (1 - easedDescent) * -320 + easedDescent * 145;

  // Cylinder rotation driven by active project index + gentle crane orbit
  const cylinderYaw = continuousIndex * stepAngle + (1 - easedDescent) * -28;

  // Subtle pointer parallax once near floor
  const parallaxYaw = pointer.x * 4.5 * easedDescent;
  const parallaxPitch = -pointer.y * 2.8 * easedDescent;

  // Lifted spotlight card appears cleanly as the camera arrives on the gallery floor
  const liftAlpha = Math.max(0, Math.min(1, (easedDescent - 0.68) / 0.32));
  const activeProject = projects[activeIndex] ?? projects[0];

  // Subtle transition offset when switching between cards on the floor
  const fractional = continuousIndex - Math.round(continuousIndex);
  const spotlightShiftX = -fractional * 70;
  const spotlightTiltY = 9 + pointer.x * 5 - fractional * 8;
  const spotlightTiltX = -pointer.y * 3.5;

  return (
    <div
      className="tunnel-viewport relative h-full w-full overflow-hidden select-none"
      aria-label="3D curved portfolio card tunnel"
    >
      {/* Architectural gallery floor glow (strong in crane shot, soft ambient bounce on floor) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 68% 54% at 50% ${
            58 + (1 - easedDescent) * 14
          }%, rgba(235, 228, 214, ${0.42 - easedDescent * 0.28}) 0%, rgba(110, 102, 92, ${
            0.22 - easedDescent * 0.14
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
            width: `${CYLINDER_RADIUS * 2.15}px`,
            height: `${CYLINDER_RADIUS * 2.15}px`,
            marginLeft: `${-CYLINDER_RADIUS * 1.075}px`,
            marginTop: `${-CYLINDER_RADIUS * 1.075}px`,
            transform: `translateY(${ROW_SPACING * 1.55}px) rotateX(90deg)`,
            background:
              "radial-gradient(circle at 50% 50%, rgba(242,236,225,0.82) 0%, rgba(176,168,156,0.44) 42%, rgba(26,24,22,0.85) 75%, rgba(10,10,11,0.98) 100%)",
            opacity: 0.92 - easedDescent * 0.58,
          }}
        />

        {/* Curved 3-tier wall of portfolio cards */}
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
                opacity: isActiveOnMiddleRow && liftAlpha > 0.7 ? 0.16 : dimmed ? 0.56 : 0.94,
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
            "radial-gradient(circle at 44% 48%, transparent 32%, rgba(8, 8, 10, 0.52) 72%, rgba(5, 5, 6, 0.9) 100%)",
        }}
      />

      {/* Lifted Foreground Spotlight Card (pulls off the wall at floor level) */}
      {liftAlpha > 0.02 && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-4 sm:px-8 md:justify-start md:pl-[6vw] lg:pl-[8vw]"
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
            className="pointer-events-auto relative aspect-[16/10] w-full max-w-[540px] cursor-pointer md:w-[54vw] md:max-w-[660px] lg:w-[50vw] lg:max-w-[700px]"
            style={{
              transform: `perspective(1200px) translate3d(${spotlightShiftX.toFixed(
                1
              )}px, ${(1 - liftAlpha) * 44 - 18}px, ${(liftAlpha - 1) * 120}px) rotateY(${spotlightTiltY.toFixed(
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
    </div>
  );
}
