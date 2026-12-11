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
              "linear-gradient(115deg, rgba(10,10,11,0.14) 0%, rgba(10,10,11,0.02) 45%, rgba(10,10,11,0.3) 100%)",
          }}
        />
      </div>
    );
  }

  if (project.visualKind === "frameread") {
    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#EBE2D0] text-[#1D1812]">
        {/* Warm sunlit paper gradient */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(135deg, #F8F3E8 0%, #EDE3CF 52%, #DFD1B5 100%)",
          }}
        />
        {/* Full-bleed two-page editorial reader spread */}
        <div className="relative z-10 grid h-full w-full grid-cols-2 divide-x divide-[#1D1812]/12">
          <div className="flex flex-col justify-between p-4 sm:p-5">
            <div>
              <div className="font-mono text-[8px] uppercase tracking-[0.2em] text-[#8E6B32]">
                Chapter IV
              </div>
              <div className="mt-1.5 font-serif text-base font-semibold leading-tight sm:text-lg">
                The Brass Atlas
              </div>
              <div className="mt-3 space-y-2">
                <div className="h-1.5 w-full rounded-full bg-[#1D1812]/16" />
                <div className="h-1.5 w-11/12 rounded-full bg-[#1D1812]/16" />
                <div className="h-1.5 w-4/5 rounded-full bg-[#A67C37]/75" />
                <div className="h-1.5 w-full rounded-full bg-[#1D1812]/14" />
                <div className="h-1.5 w-5/6 rounded-full bg-[#1D1812]/14" />
                <div className="h-1.5 w-3/4 rounded-full bg-[#1D1812]/12" />
              </div>
            </div>
            <div className="font-mono text-[7px] uppercase tracking-[0.16em] text-[#7D6A4E]">
              EPUB · PDF · Offline
            </div>
          </div>
          <div className="flex flex-col justify-between bg-[#1B1712] p-4 text-[#F3EDE2] sm:p-5">
            <div>
              <span className="inline-flex rounded-full border border-[#D4A359]/45 bg-[#D4A359]/15 px-2 py-0.5 font-mono text-[7px] uppercase tracking-[0.16em] text-[#E6C584]">
                X-Ray · Ch 1..4
              </span>
              <div className="mt-2.5 font-serif text-sm font-medium leading-snug sm:text-base">
                Living Story Bible
              </div>
              <p className="mt-1.5 text-[9px] leading-relaxed text-[#CFC4B2] sm:text-[10px]">
                Spoiler-safe character index paired with dual-deck mood audio loops.
              </p>
            </div>
            <div className="space-y-1.5 border-t border-white/10 pt-2.5 font-mono text-[7px] uppercase tracking-[0.15em] text-[#D4A359]">
              <div className="flex items-center justify-between">
                <span>IndexedDB</span>
                <span>100% Local</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/12">
                <div className="h-full w-3/4 rounded-full bg-[#D4A359]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (project.visualKind === "crystal") {
    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#12161C] p-4 text-[#F3F5F7] sm:p-5">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 68% 35%, rgba(163,230,53,0.28) 0%, rgba(18,22,28,0.92) 68%)",
          }}
        />
        <div className="relative z-10 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em] text-[#A3E635]">
          <span>SSE · 8 Workers</span>
          <span>HTTP 206</span>
        </div>

        <svg viewBox="0 0 220 120" className="relative z-10 mx-auto my-auto w-full max-w-[240px]" aria-hidden="true">
          <path
            d="M 22 104 A 88 88 0 0 1 198 104"
            fill="none"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M 22 104 A 88 88 0 0 1 174 44"
            fill="none"
            stroke="#A3E635"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <text
            x="110"
            y="82"
            textAnchor="middle"
            fill="#F3F5F7"
            fontFamily="JetBrains Mono, monospace"
            fontSize="24"
            fontWeight="500"
          >
            42.8 MB/s
          </text>
          <text
            x="110"
            y="102"
            textAnchor="middle"
            fill="#9FA9B5"
            fontFamily="JetBrains Mono, monospace"
            fontSize="8"
            letterSpacing="2"
          >
            PIN-ISOLATED VAULT
          </text>
        </svg>

        <div className="relative z-10 grid grid-cols-3 gap-2 border-t border-white/12 pt-2.5 font-mono text-[8px] text-[#CBD5E1]">
          <div>
            <div className="text-[#8F98A3]">STREAM</div>
            <div className="mt-0.5 text-[#F3F5F7]">M3U / VLC</div>
          </div>
          <div>
            <div className="text-[#8F98A3]">BUFFER</div>
            <div className="mt-0.5 text-[#F3F5F7]">10 MB</div>
          </div>
          <div className="text-right">
            <div className="text-[#8F98A3]">TESTS</div>
            <div className="mt-0.5 text-[#A3E635]">61 PASS</div>
          </div>
        </div>
      </div>
    );
  }

  if (project.visualKind === "antigravity") {
    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#111726] p-4 text-[#F2F3F7] sm:p-5">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 48%, rgba(96,165,250,0.3) 0%, rgba(17,23,38,0.95) 70%)",
          }}
        />
        <div className="relative z-10 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em] text-[#93C5FD]">
          <span>Web Speech PWA</span>
          <span>&lt;15ms SSE</span>
        </div>

        <div className="relative z-10 my-auto flex h-24 items-end justify-between gap-1.5 px-2">
          {[32, 58, 84, 44, 96, 68, 90, 52, 78, 38, 66, 48, 82, 34].map((h, idx) => (
            <span
              key={idx}
              className="flex-1 rounded-full bg-gradient-to-t from-[#2563EB] via-[#60A5FA] to-[#DBEAFE]"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-white/12 pt-2.5 font-mono text-[8px] text-[#CBD5E1]">
          <span>HMAC SHA-256 · CF TUNNEL</span>
          <span className="text-[#93C5FD]">66 / 66 PASS</span>
        </div>
      </div>
    );
  }

  if (project.visualKind === "cisco") {
    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#0E1A2A] p-4 sm:p-5">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 28%, rgba(56,189,248,0.24) 0%, rgba(14,26,42,0.95) 72%)",
          }}
        />
        <div className="relative z-10 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em] text-[#7DD3FC]">
          <span>HSRP v2 · 802.1Q</span>
          <span>&lt;3.0s Failover</span>
        </div>

        <svg viewBox="0 0 260 165" className="relative z-10 my-auto h-full w-full" aria-hidden="true">
          <g stroke="rgba(125,211,252,0.45)" strokeWidth="1.4">
            <line x1="78" y1="38" x2="182" y2="38" strokeDasharray="5 3" />
            <line x1="78" y1="38" x2="48" y2="122" />
            <line x1="78" y1="38" x2="130" y2="122" />
            <line x1="182" y1="38" x2="130" y2="122" />
            <line x1="182" y1="38" x2="212" y2="122" />
          </g>
          {[
            { x: 78, y: 38, label: "Core-R1", sub: "HSRP 110" },
            { x: 182, y: 38, label: "Core-R2", sub: "Standby" },
          ].map((node) => (
            <g key={node.label} transform={`translate(${node.x}, ${node.y})`}>
              <rect
                x="-40"
                y="-18"
                width="80"
                height="36"
                rx="6"
                fill="#142942"
                stroke="#38BDF8"
                strokeWidth="1.4"
              />
              <text
                y="-2"
                textAnchor="middle"
                fill="#F0F8FF"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9.5"
              >
                {node.label}
              </text>
              <text
                y="11"
                textAnchor="middle"
                fill="#7DD3FC"
                fontFamily="JetBrains Mono, monospace"
                fontSize="7"
              >
                {node.sub}
              </text>
            </g>
          ))}
          {[
            { x: 48, y: 122, label: "VLAN 10", sub: "Mgmt" },
            { x: 130, y: 122, label: "VLAN 20", sub: "Eng" },
            { x: 212, y: 122, label: "VLAN 30", sub: "ACL Farm" },
          ].map((sw) => (
            <g key={sw.label} transform={`translate(${sw.x}, ${sw.y})`}>
              <rect
                x="-35"
                y="-16"
                width="70"
                height="32"
                rx="5"
                fill="#132235"
                stroke="rgba(236,243,250,0.32)"
                strokeWidth="1.1"
              />
              <text
                y="-2"
                textAnchor="middle"
                fill="#E2E8F0"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8.5"
              >
                {sw.label}
              </text>
              <text
                y="10"
                textAnchor="middle"
                fill="#94A3B8"
                fontFamily="JetBrains Mono, monospace"
                fontSize="7"
              >
                {sw.sub}
              </text>
            </g>
          ))}
        </svg>

        <div className="relative z-10 flex items-center justify-between border-t border-white/12 pt-2 font-mono text-[8px] text-[#9BB1C8]">
          <span>VIP 192.168.10.1</span>
          <span>STICKY MAC · ACL 100</span>
        </div>
      </div>
    );
  }

  // CCNA Studio full-bleed terminal & subnet plate
  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#171C26] p-4 font-mono text-[#E2E8F0] sm:p-5">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(150deg, rgba(29,78,216,0.28) 0%, rgba(23,28,38,0.96) 65%)",
        }}
      />
      <div className="relative z-10 flex items-center justify-between border-b border-white/12 pb-2 text-[8px] uppercase tracking-[0.18em] text-[#93C5FD]">
        <span>CCNA 200-301 Lab</span>
        <span>IOS CLI</span>
      </div>

      <div className="relative z-10 my-auto space-y-1.5 text-[10px] leading-relaxed sm:text-[11px]">
        <div className="text-[#94A3B8]">Core-R1(config-subif)#</div>
        <div className="text-[#F8FAFC]">encapsulation dot1Q 20</div>
        <div className="text-[#F8FAFC]">ip address 192.168.20.2 /24</div>
        <div className="text-[#60A5FA]">standby 20 ip 192.168.20.1</div>
        <div className="text-[#A5F3FC]">ip nat inside source list 10</div>
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-white/12 pt-2 text-[8px] text-[#93C5FD]">
        <span>VLSM · OSPF · NAT</span>
        <span>ZERO VM LAB</span>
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
      <div className="relative z-20 flex w-[46%] flex-col justify-between p-4 sm:p-6">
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

        <div
          className="flex items-center justify-between border-t pt-2 font-mono text-[8px] uppercase tracking-[0.14em]"
          style={{ borderColor: project.cardBorder, color: project.cardMuted }}
        >
          <span>{project.metrics[0]?.value}</span>
          <span>{project.year}</span>
        </div>
      </div>

      {/* Right full-bleed visual exhibition plate */}
      <div className="relative z-10 h-full w-[54%]">
        <BespokeVisual project={project} />
      </div>
    </div>
  );
}
