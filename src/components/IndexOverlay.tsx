import { useEffect, useState } from "react";
import { ArrowUpRight, Check, Copy, FileText, Mail, MapPin, X } from "lucide-react";
import { EXPERIENCE, PROFILE, type TunnelProject } from "../data/portfolio";

interface IndexOverlayProps {
  open: boolean;
  projects: TunnelProject[];
  activeIndex: number;
  onClose: () => void;
  onJumpToProject: (index: number) => void;
}

export function IndexOverlay({
  open,
  projects,
  activeIndex,
  onClose,
  onJumpToProject,
}: IndexOverlayProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopyEmail = () => {
    void navigator.clipboard.writeText(PROFILE.email);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="editorial-scroll fixed inset-0 z-50 overflow-y-auto bg-[#09090B]/96 text-[#F5F2EB] backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-label="Portfolio index and biography"
    >
      <div className="mx-auto flex min-h-full max-w-6xl flex-col px-6 py-6 sm:px-10 sm:py-8">
        {/* Top bar */}
        <div className="flex items-center justify-between border-b border-white/12 pb-5">
          <div>
            <span className="font-serif text-xl tracking-[0.02em] text-[#F5F2EB]">
              {PROFILE.brand}
            </span>
            <span className="ml-3 hidden font-mono text-[10px] uppercase tracking-[0.18em] text-[#A8A29A] sm:inline">
              Catalogue &amp; Biography
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/15 px-4 py-1.5 font-sans text-xs tracking-[0.06em] text-[#F5F2EB] transition hover:border-white/40 hover:bg-white/5"
          >
            <span>Close</span>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Two-column exhibition catalogue */}
        <div className="mt-8 grid flex-1 grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Left: Works index */}
          <div className="lg:col-span-7">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A8A29A]">
              Exhibition Index (01 - {String(projects.length).padStart(2, "0")})
            </div>
            <div className="mt-4 divide-y divide-white/10 border-y border-white/10">
              {projects.map((project, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => {
                      onJumpToProject(idx);
                      onClose();
                    }}
                    className="group flex w-full cursor-pointer items-baseline justify-between gap-4 py-3.5 text-left transition-colors"
                  >
                    <div className="flex items-baseline gap-4 transition-transform duration-200 ease-out group-hover:translate-x-1.5">
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          isActive ? "text-[#D4A359]" : "text-[#A8A29A]"
                        }`}
                      >
                        {project.slot}
                      </span>
                      <span
                        className={`font-serif text-2xl transition sm:text-3xl ${
                          isActive
                            ? "text-[#F5F2EB]"
                            : "text-[#D5CFC4] group-hover:text-[#F5F2EB]"
                        }`}
                      >
                        {project.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-[#A8A29A] sm:inline">
                        {project.category}
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-[#A8A29A] transition group-hover:text-[#D4A359]" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Bio, Experience & Contact */}
          <div className="space-y-8 lg:col-span-5">
            <div className="flex items-start gap-4">
              <img
                src={PROFILE.portrait}
                alt="Portrait of Gbodimowo Isaac"
                className="h-20 w-20 shrink-0 rounded-sm border border-white/15 object-cover"
              />
              <div>
                <h2 className="font-serif text-2xl text-[#F5F2EB]">{PROFILE.brand}</h2>
                <p className="mt-0.5 text-xs text-[#D4A359]">{PROFILE.role}</p>
                <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[11px] text-[#A8A29A]">
                  <MapPin className="h-3 w-3" />
                  <span>{PROFILE.location}</span>
                </div>
              </div>
            </div>

            <p className="max-w-[60ch] text-sm leading-7 text-[#D4CEC3]">
              {PROFILE.bio}
            </p>

            {/* Quick contact & resume */}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleCopyEmail}
                className="inline-flex cursor-pointer items-center gap-2 rounded-sm bg-[#D4A359] px-4 py-2 text-xs font-semibold tracking-[0.06em] text-[#0A0A0B] transition hover:bg-[#E1B56E]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? "Email Copied" : PROFILE.email}</span>
              </button>
              <a
                href={PROFILE.resumePdf}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-sm border border-white/18 px-3.5 py-2 text-xs text-[#F5F2EB] transition hover:border-white/40"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Resume PDF</span>
              </a>
              <a
                href={`mailto:${PROFILE.email}`}
                className="inline-flex items-center gap-1.5 rounded-sm border border-white/18 px-3.5 py-2 text-xs text-[#F5F2EB] transition hover:border-white/40"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Email</span>
              </a>
            </div>

            {/* Experience timeline */}
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A8A29A]">
                Experience &amp; Education
              </div>
              <div className="mt-3 space-y-4">
                {EXPERIENCE.map((item) => (
                  <div
                    key={item.role + item.organization}
                    className="border-l border-white/15 pl-4"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A8A29A]">
                      <span>{item.organization}</span>
                      <span className="text-[#D4A359]">{item.dates}</span>
                    </div>
                    <div className="mt-1 text-sm font-medium text-[#F5F2EB]">
                      {item.role}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#B9B3A8]">
                      {item.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Companion portfolios */}
            <div className="flex flex-wrap gap-4 border-t border-white/10 pt-5 font-mono text-[11px] text-[#A8A29A]">
              <a
                href={PROFILE.github}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 transition hover:text-[#F5F2EB]"
              >
                <span>GitHub</span>
                <ArrowUpRight className="h-3 w-3" />
              </a>
              <a
                href={PROFILE.softwarePortfolio}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 transition hover:text-[#F5F2EB]"
              >
                <span>Software Portfolio</span>
                <ArrowUpRight className="h-3 w-3" />
              </a>
              <a
                href={PROFILE.netopsPortfolio}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 transition hover:text-[#F5F2EB]"
              >
                <span>NetOps Portfolio</span>
                <ArrowUpRight className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
