import { ArrowUpRight } from "lucide-react";
import type { TunnelProject } from "../data/portfolio";

interface EditorialCardFaceProps {
  project: TunnelProject;
  variant: "wall" | "spotlight";
  onStepInside?: () => void;
}

function BespokeVisual({ project }: { project: TunnelProject }) {
  if (project.visualKind === "image" && project.imageSrc) {
    return (
      <div className="relative h-full w-full overflow-hidden">
        <img
          src={project.imageSrc}
          alt={project.imageAlt ?? project.title}
          decoding="sync"
          fetchPriority="high"
          className="h-full w-full object-cover object-center transition-transform duration-700"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(115deg, rgba(10,10,11,0.18) 0%, rgba(10,10,11,0.02) 45%, rgba(10,10,11,0.34) 100%)",
          }}
        />
      </div>
    );
  }

  if (project.visualKind === "frameread") {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#171410] p-5">
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(circle at 72% 28%, rgba(212,163,89,0.36), transparent 62%)",
          }}
        />
        <div className="relative grid w-full max-w-[260px] grid-cols-2 overflow-hidden rounded-sm border border-[#D4A359]/30 bg-[#F6EFE2] text-[#1D1812] shadow-2xl">
          <div className="border-r border-[#1D1812]/10 p-3.5">
            <div className="font-mono text-[8px] uppercase tracking-[0.18em] text-[#8E6B32]">
              Chapter IV
            </div>
            <div className="mt-1.5 font-serif text-sm font-semibold leading-tight">
              The Brass Atlas
            </div>
            <div className="mt-2 space-y-1.5">
              <div className="h-1 w-full rounded-full bg-[#1D1812]/18" />
              <div className="h-1 w-5/6 rounded-full bg-[#1D1812]/18" />
              <div className="h-1 w-4/5 rounded-full bg-[#A67C37]/65" />
              <div className="h-1 w-full rounded-full bg-[#1D1812]/14" />
              <div className="h-1 w-3/4 rounded-full bg-[#1D1812]/14" />
            </div>
          </div>
          <div className="bg-[#EFE6D5] p-3.5">
            <div className="inline-flex items-center gap-1 rounded-full bg-[#1D1812] px-2 py-0.5 font-mono text-[7px] uppercase tracking-wider text-[#E6C584]">
              X-Ray · Ch 1..4
            </div>
            <div className="mt-2 font-serif text-xs font-medium text-[#1D1812]">
              Living Story Bible
            </div>
            <p className="mt-1 text-[8px] leading-relaxed text-[#5C5040]">
              Spoiler-safe entity index &amp; dual-deck audio loop synced locally.
            </p>
            <div className="mt-2.5 flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#A67C37]" />
              <span className="font-mono text-[7px] uppercase tracking-wider text-[#6D5B42]">
                IndexedDB · Offline
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (project.visualKind === "crystal") {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0E1013] p-5">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 60% 45%, rgba(163,230,53,0.2), transparent 62%)",
          }}
        />
        <div className="relative w-full max-w-[250px] rounded-xl border border-white/12 bg-white/[0.04] p-4 backdrop-blur-md">
          <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em] text-[#A3E635]">
            <span>SSE · 8 Workers</span>
            <span>HTTP 206</span>
          </div>
          <svg viewBox="0 0 180 96" className="mx-auto mt-2 w-full max-w-[170px]" aria-hidden="true">
            <path
              d="M 20 84 A 70 70 0 0 1 160 84"
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <path
              d="M 20 84 A 70 70 0 0 1 142 38"
              fill="none"
              stroke="#A3E635"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <text
              x="90"
              y="68"
              textAnchor="middle"
              fill="#F3F5F7"
              fontFamily="JetBrains Mono, monospace"
              fontSize="18"
              fontWeight="500"
            >
              42.8 MB/s
            </text>
            <text
              x="90"
              y="84"
              textAnchor="middle"
              fill="#8F98A3"
              fontFamily="JetBrains Mono, monospace"
              fontSize="7"
              letterSpacing="1.6"
            >
              VAULT PIN ISOLATED
            </text>
          </svg>
        </div>
      </div>
    );
  }

  if (project.visualKind === "antigravity") {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0D1017] p-5">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 50%, rgba(96,165,250,0.22), transparent 64%)",
          }}
        />
        <div className="relative w-full max-w-[248px] rounded-xl border border-[#60A5FA]/25 bg-[#121622]/90 p-4">
          <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em] text-[#93C5FD]">
            <span>Web Speech PWA</span>
            <span>&lt;15ms SSE</span>
          </div>
          <div className="mt-5 flex h-12 items-end justify-center gap-1.5">
            {[28, 52, 76, 40, 92, 64, 84, 46, 70, 34, 58, 26].map((h, idx) => (
              <span
                key={idx}
                className="w-1.5 rounded-full bg-gradient-to-t from-[#3B82F6] to-[#BFDBFE]"
                style={{ height: `${h}%` }}
              />
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-2.5 font-mono text-[8px] text-[#94A3B8]">
            <span>HMAC SHA-256</span>
            <span>66 / 66 PASS</span>
          </div>
        </div>
      </div>
    );
  }

  if (project.visualKind === "cisco") {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#091019] p-5">
        <svg viewBox="0 0 260 175" className="h-full w-full max-w-[260px]" aria-hidden="true">
          <g stroke="rgba(56,189,248,0.35)" strokeWidth="1.2">
            <line x1="78" y1="42" x2="182" y2="42" strokeDasharray="4 3" />
            <line x1="78" y1="42" x2="54" y2="122" />
            <line x1="78" y1="42" x2="130" y2="122" />
            <line x1="182" y1="42" x2="130" y2="122" />
            <line x1="182" y1="42" x2="206" y2="122" />
          </g>
          {[
            { x: 78, y: 42, label: "Core-R1", sub: "HSRP 110" },
            { x: 182, y: 42, label: "Core-R2", sub: "Standby" },
          ].map((node) => (
            <g key={node.label} transform={`translate(${node.x}, ${node.y})`}>
              <rect
                x="-36"
                y="-16"
                width="72"
                height="32"
                rx="6"
                fill="#0F1E30"
                stroke="#38BDF8"
                strokeWidth="1.2"
              />
              <text
                y="-1"
                textAnchor="middle"
                fill="#ECF3FA"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8.5"
              >
                {node.label}
              </text>
              <text
                y="10"
                textAnchor="middle"
                fill="#7DD3FC"
                fontFamily="JetBrains Mono, monospace"
                fontSize="6.5"
              >
                {node.sub}
              </text>
            </g>
          ))}
          {[
            { x: 54, y: 122, label: "VLAN 10", sub: "Mgmt" },
            { x: 130, y: 122, label: "VLAN 20", sub: "Eng" },
            { x: 206, y: 122, label: "VLAN 30", sub: "ACL Farm" },
          ].map((sw) => (
            <g key={sw.label} transform={`translate(${sw.x}, ${sw.y})`}>
              <rect
                x="-32"
                y="-15"
                width="64"
                height="30"
                rx="5"
                fill="#101B29"
                stroke="rgba(236,243,250,0.22)"
                strokeWidth="1"
              />
              <text
                y="-1"
                textAnchor="middle"
                fill="#E2E8F0"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8"
              >
                {sw.label}
              </text>
              <text
                y="10"
                textAnchor="middle"
                fill="#94A3B8"
                fontFamily="JetBrains Mono, monospace"
                fontSize="6.5"
              >
                {sw.sub}
              </text>
            </g>
          ))}
        </svg>
      </div>
    );
  }

  // CCNA Studio
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#161920] p-5">
      <div className="w-full max-w-[250px] rounded-lg border border-white/12 bg-[#0E1117] p-3.5 font-mono text-[9px] leading-relaxed text-[#CBD5E1] shadow-xl">
        <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5 text-[8px] uppercase tracking-widest text-[#60A5FA]">
          <span>CCNA 200-301 Lab</span>
          <span>IOS CLI</span>
        </div>
        <div className="text-[#94A3B8]">Core-R1(config-subif)#</div>
        <div className="text-[#F8FAFC]">encapsulation dot1Q 20</div>
        <div className="text-[#F8FAFC]">ip address 192.168.20.2 /24</div>
        <div className="mt-1.5 text-[#38BDF8]">standby 20 ip 192.168.20.1</div>
        <div className="mt-2 inline-flex rounded bg-[#1D4ED8]/30 px-2 py-0.5 text-[8px] text-[#93C5FD]">
          VLSM · OSPF · NAT Verified
        </div>
      </div>
    </div>
  );
}

export function EditorialCardFace({
  project,
  variant,
  onStepInside,
}: EditorialCardFaceProps) {
  const isSpotlight = variant === "spotlight";

  return (
    <div
      className="relative flex h-full w-full overflow-hidden rounded-[6px]"
      style={{
        backgroundColor: project.cardBg,
        color: project.cardInk,
        border: `1px solid ${project.cardBorder}`,
        boxShadow: isSpotlight
          ? "0 36px 90px rgba(0, 0, 0, 0.72), 0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255,255,255,0.22)"
          : "0 14px 36px rgba(0, 0, 0, 0.52)",
      }}
    >
      {/* Subtle architectural diagonal light sheen */}
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            "linear-gradient(125deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.03) 34%, rgba(0,0,0,0.04) 68%, rgba(0,0,0,0.14) 100%)",
        }}
      />

      {/* Left editorial poster column */}
      <div className="relative z-20 flex w-[48%] flex-col justify-between p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <span
            className="font-serif text-[10px] tracking-[0.04em] sm:text-xs"
            style={{ color: project.cardMuted }}
          >
            Isaac Gbodimowo
          </span>
          <span
            className="font-mono text-[9px] uppercase tracking-[0.16em]"
            style={{ color: project.cardMuted }}
          >
            {project.slot}
          </span>
        </div>

        <div className="my-auto py-2">
          <div
            className="font-mono text-[8px] uppercase tracking-[0.2em] sm:text-[9px]"
            style={{ color: project.cardAccent }}
          >
            {project.category}
          </div>
          <h3
            className={`mt-1.5 font-serif font-normal leading-[1.02] tracking-[-0.015em] ${
              isSpotlight ? "text-2xl sm:text-4xl lg:text-[42px]" : "text-lg sm:text-2xl"
            }`}
          >
            {project.title}
          </h3>
          <p
            className={`mt-2 leading-snug ${
              isSpotlight ? "text-[11px] sm:text-xs" : "line-clamp-2 text-[9px]"
            }`}
            style={{ color: project.cardMuted }}
          >
            {project.tagline}
          </p>

          {isSpotlight && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onStepInside?.();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[3px] border px-3 py-1.5 font-sans text-[10px] font-medium tracking-[0.06em] transition-opacity hover:opacity-80 sm:text-[11px]"
                style={{
                  borderColor: project.cardBorder,
                  color: project.cardInk,
                  backgroundColor: "rgba(127,127,127,0.08)",
                }}
              >
                <span>Inspect Dossier</span>
                <ArrowUpRight className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t pt-2 font-mono text-[8px] uppercase tracking-[0.14em]" style={{ borderColor: project.cardBorder, color: project.cardMuted }}>
          <span>{project.metrics[0]?.value}</span>
          <span>{project.year}</span>
        </div>
      </div>

      {/* Right visual exhibition plate */}
      <div className="relative z-10 h-full w-[52%]">
        <BespokeVisual project={project} />
      </div>
    </div>
  );
}
