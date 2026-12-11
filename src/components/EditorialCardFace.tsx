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
              "linear-gradient(115deg, rgba(244,239,230,0.12) 0%, rgba(244,239,230,0.02) 45%, rgba(20,18,16,0.18) 100%)",
          }}
        />
      </div>
    );
  }

  if (project.visualKind === "frameread") {
    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#EBE2D0] text-[#1D1812]">
        <div className="relative z-10 grid h-full w-full grid-cols-2 divide-x divide-[#1D1812]/12">
          <div className="flex flex-col justify-between bg-gradient-to-br from-[#FAF6EE] to-[#EAE0CC] p-4 sm:p-5">
            <div>
              <div className="font-mono text-[8px] uppercase tracking-[0.2em] text-[#8C6429]">
                Chapter IV
              </div>
              <div className="mt-1.5 font-serif text-base font-semibold leading-tight sm:text-lg">
                The Brass Atlas
              </div>
              <div className="mt-3 space-y-2">
                <div className="h-1.5 w-full rounded-full bg-[#1D1812]/16" />
                <div className="h-1.5 w-11/12 rounded-full bg-[#1D1812]/16" />
                <div className="h-1.5 w-4/5 rounded-full bg-[#9A6F2E]/80" />
                <div className="h-1.5 w-full rounded-full bg-[#1D1812]/14" />
                <div className="h-1.5 w-5/6 rounded-full bg-[#1D1812]/14" />
              </div>
            </div>
            <div className="font-mono text-[7px] uppercase tracking-[0.16em] text-[#6F5D44]">
              EPUB · PDF · Offline
            </div>
          </div>
          <div className="flex flex-col justify-between bg-gradient-to-br from-[#E4D7BE] to-[#D2C0A0] p-4 text-[#1D1812] sm:p-5">
            <div>
              <span className="inline-flex rounded-full bg-[#1D1812] px-2 py-0.5 font-mono text-[7px] uppercase tracking-[0.16em] text-[#F4E4C1]">
                X-Ray · Ch 1..4
              </span>
              <div className="mt-2.5 font-serif text-sm font-semibold leading-snug sm:text-base">
                Living Story Bible
              </div>
              <p className="mt-1.5 text-[9px] leading-relaxed text-[#4A3F31] sm:text-[10px]">
                Spoiler-safe character index paired with dual-deck mood audio loops.
              </p>
            </div>
            <div className="space-y-1.5 border-t border-[#1D1812]/14 pt-2.5 font-mono text-[7px] uppercase tracking-[0.15em] text-[#6E5225]">
              <div className="flex items-center justify-between">
                <span>IndexedDB</span>
                <span>100% Local</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-[#1D1812]/15">
                <div className="h-full w-3/4 rounded-full bg-[#8E6527]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (project.visualKind === "crystal") {
    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#E7E4DC] to-[#CECBC0] p-4 text-[#181A1D] sm:p-5">
        <div className="relative z-10 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em] text-[#3F6212]">
          <span>SSE · 8 Workers</span>
          <span>HTTP 206</span>
        </div>

        <svg viewBox="0 0 220 120" className="relative z-10 mx-auto my-auto w-full max-w-[240px]" aria-hidden="true">
          <path
            d="M 22 104 A 88 88 0 0 1 198 104"
            fill="none"
            stroke="rgba(24,26,29,0.14)"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M 22 104 A 88 88 0 0 1 174 44"
            fill="none"
            stroke="#4D7C0F"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <text
            x="110"
            y="82"
            textAnchor="middle"
            fill="#181A1D"
            fontFamily="JetBrains Mono, monospace"
            fontSize="24"
            fontWeight="600"
          >
            42.8 MB/s
          </text>
          <text
            x="110"
            y="102"
            textAnchor="middle"
            fill="#525860"
            fontFamily="JetBrains Mono, monospace"
            fontSize="8"
            letterSpacing="2"
          >
            PIN-ISOLATED VAULT
          </text>
        </svg>

        <div className="relative z-10 flex items-center justify-between border-t border-[#181A1D]/14 pt-2.5 font-mono text-[8px] text-[#2E333A]">
          <span>M3U / VLC STREAM</span>
          <span className="font-semibold text-[#3F6212]">61 PASS</span>
        </div>
      </div>
    );
  }

  if (project.visualKind === "antigravity") {
    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#E6E8EE] to-[#CCD2DF] p-4 text-[#171921] sm:p-5">
        <div className="relative z-10 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em] text-[#1D4ED8]">
          <span>Web Speech PWA</span>
          <span>&lt;15ms SSE</span>
        </div>

        <div className="relative z-10 my-auto flex h-24 items-end justify-between gap-1.5 px-2">
          {[32, 58, 84, 44, 96, 68, 90, 52, 78, 38, 66, 48, 82, 34].map((h, idx) => (
            <span
              key={idx}
              className="flex-1 rounded-full bg-gradient-to-t from-[#93C5FD] via-[#3B82F6] to-[#1E40AF]"
              style={{ height: `${h}%` }}
            />
          ))}
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-[#171921]/14 pt-2.5 font-mono text-[8px] text-[#2E3545]">
          <span>HMAC SHA-256 · CF TUNNEL</span>
          <span className="font-semibold text-[#1D4ED8]">66 / 66 PASS</span>
        </div>
      </div>
    );
  }

  if (project.visualKind === "cisco") {
    return (
      <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#E9E5DC] to-[#D8D2C5] p-4 sm:p-5">
        <div className="relative z-10 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.18em] text-[#0369A1]">
          <span>HSRP v2 · 802.1Q</span>
          <span>&lt;3.0s Failover</span>
        </div>

        <svg viewBox="0 0 260 165" className="relative z-10 my-auto h-full w-full" aria-hidden="true">
          <g stroke="rgba(3,105,161,0.55)" strokeWidth="1.5">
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
                fill="#152538"
                stroke="#0369A1"
                strokeWidth="1.4"
              />
              <text
                y="-2"
                textAnchor="middle"
                fill="#F8FAFC"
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
                fill="#F6F3EC"
                stroke="rgba(21,29,39,0.28)"
                strokeWidth="1.1"
              />
              <text
                y="-2"
                textAnchor="middle"
                fill="#151D27"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8.5"
              >
                {sw.label}
              </text>
              <text
                y="10"
                textAnchor="middle"
                fill="#566372"
                fontFamily="JetBrains Mono, monospace"
                fontSize="7"
              >
                {sw.sub}
              </text>
            </g>
          ))}
        </svg>

        <div className="relative z-10 flex items-center justify-between border-t border-[#151D27]/14 pt-2 font-mono text-[8px] text-[#3E4D5E]">
          <span>VIP 192.168.10.1</span>
          <span>STICKY MAC · ACL 100</span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#E7E4DC] to-[#D5D2C8] p-4 font-mono text-[#171A1E] sm:p-5">
      <div className="relative z-10 flex items-center justify-between border-b border-[#171A1E]/14 pb-2 text-[8px] uppercase tracking-[0.18em] text-[#1D4ED8]">
        <span>CCNA 200-301 Lab</span>
        <span>IOS CLI</span>
      </div>

      <div className="relative z-10 my-auto space-y-1.5 rounded-md border border-[#171A1E]/14 bg-[#FAF8F3] p-3 text-[10px] leading-relaxed sm:text-[11px]">
        <div className="text-[#64748B]">Core-R1(config-subif)#</div>
        <div className="text-[#171A1E]">encapsulation dot1Q 20</div>
        <div className="text-[#171A1E]">ip address 192.168.20.2 /24</div>
        <div className="text-[#1D4ED8]">standby 20 ip 192.168.20.1</div>
        <div className="text-[#0369A1]">ip nat inside source list 10</div>
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-[#171A1E]/14 pt-2 text-[8px] text-[#3B4A60]">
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
      className="relative flex h-full w-full overflow-hidden rounded-[10px]"
      style={{
        backgroundColor: project.cardBg,
        color: project.cardInk,
        border: `1px solid ${project.cardBorder}`,
        boxShadow: isSpotlight
          ? "0 36px 90px rgba(0, 0, 0, 0.72), 0 8px 24px rgba(0, 0, 0, 0.45)"
          : "0 14px 36px rgba(0, 0, 0, 0.52)",
      }}
    >
      <div
        className="pointer-events-none absolute inset-0 z-10"
        style={{
          background:
            "linear-gradient(125deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.02) 38%, rgba(20,18,15,0.08) 100%)",
        }}
      />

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
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[4px] border px-3 py-1.5 font-sans text-[10px] font-medium tracking-[0.06em] transition-opacity hover:opacity-80 sm:text-[11px]"
                style={{
                  borderColor: project.cardBorder,
                  color: project.cardInk,
                  backgroundColor: "rgba(24,22,20,0.05)",
                }}
              >
                <span>Step Inside</span>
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

      <div className="relative z-10 h-full w-[54%]">
        <BespokeVisual project={project} />
      </div>
    </div>
  );
}
