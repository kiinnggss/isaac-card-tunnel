import { useEffect } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Code2, X } from "lucide-react";
import type { TunnelProject } from "../data/portfolio";
import { EditorialCardFace } from "./EditorialCardFace";

interface ProjectDossierModalProps {
  project: TunnelProject | null;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function ProjectDossierModal({
  project,
  onClose,
  onPrev,
  onNext,
}: ProjectDossierModalProps) {
  useEffect(() => {
    if (!project) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onPrev();
      if (e.key === "ArrowRight") onNext();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [project, onClose, onPrev, onNext]);

  if (!project) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dossier-title"
      onClick={onClose}
    >
      <div
        className="editorial-scroll relative flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-white/12 bg-[#0D0D0F] text-[#F5F2EB] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky top bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[#0D0D0F]/92 px-6 py-4 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.18em] text-[#A8A29A]">
            <span className="text-[#D4A359]">{project.slot} / 09</span>
            <span>·</span>
            <span>{project.category}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous project"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/12 text-[#F5F2EB]/80 transition hover:border-white/30 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next project"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/12 text-[#F5F2EB]/80 transition hover:border-white/30 hover:text-white"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close project dossier"
              className="ml-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#F5F2EB] transition hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-8 px-6 py-7 sm:px-8 sm:py-9">
          {/* Editorial header */}
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#A8A29A]">
              {project.role} · {project.year}
            </div>
            <h2
              id="dossier-title"
              className="mt-2 font-serif text-4xl font-normal leading-[1.04] tracking-[-0.015em] text-[#F5F2EB] sm:text-5xl"
            >
              {project.title}
            </h2>
            <p className="mt-3 font-serif text-xl italic text-[#D8D1C4]">
              &ldquo;{project.tagline}&rdquo;
            </p>
          </div>

          {/* Framed exhibition plate */}
          <div className="aspect-[16/10] w-full overflow-hidden rounded-md">
            <EditorialCardFace project={project} variant="wall" />
          </div>

          {/* Primary actions */}
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={project.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-sm bg-[#D4A359] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#0A0A0B] transition hover:bg-[#E1B56E]"
            >
              <span>{project.liveLabel}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <a
              href={project.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-sm border border-white/18 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-[#F5F2EB] transition hover:border-white/40 hover:bg-white/5"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Source Repository</span>
            </a>
          </div>

          {/* Metrics strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {project.metrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-sm border border-white/10 bg-white/[0.025] p-4"
              >
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#A8A29A]">
                  {metric.label}
                </div>
                <div className="mt-1.5 font-mono text-lg font-medium text-[#D4A359]">
                  {metric.value}
                </div>
                <div className="mt-1 text-xs leading-relaxed text-[#C2BCB2]">
                  {metric.detail}
                </div>
              </div>
            ))}
          </div>

          {/* Overview */}
          <section>
            <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A8A29A]">
              Overview
            </h3>
            <p className="mt-3 max-w-[64ch] text-sm leading-7 text-[#DDD7CC]">
              {project.summary}
            </p>
          </section>

          {/* Engineering highlights */}
          <section>
            <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A8A29A]">
              Key Engineering Decisions
            </h3>
            <ul className="mt-3 space-y-3">
              {project.highlights.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-sm leading-relaxed text-[#DDD7CC]"
                >
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4A359]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* System topology */}
          <section>
            <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A8A29A]">
              Architecture &amp; Layers
            </h3>
            <div className="mt-3 space-y-2.5">
              {project.topology.map((layer) => (
                <div
                  key={layer}
                  className="rounded-sm border border-white/10 bg-white/[0.02] px-4 py-3 text-xs leading-relaxed text-[#CFC9BE]"
                >
                  {layer}
                </div>
              ))}
            </div>
          </section>

          {/* Stack */}
          <section className="pb-4">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#A8A29A]">
              Stack &amp; Protocols
            </h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {project.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/12 bg-white/[0.03] px-3 py-1 font-mono text-[11px] text-[#E5DFD5]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
