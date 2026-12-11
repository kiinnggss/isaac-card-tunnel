import * as THREE from "three";
import type { TunnelProject } from "../data/portfolio";

const TEX_W = 1024;
const TEX_H = 640;
const CANVAS_SCALE = 0.75;

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawBespokeRightPlate(
  ctx: CanvasRenderingContext2D,
  project: TunnelProject,
  rx: number,
  rw: number,
  img?: HTMLImageElement
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, 0, rw, TEX_H);
  ctx.clip();

  if (project.visualKind === "image" && img && img.complete && img.naturalWidth > 0) {
    const scale = Math.max(rw / img.naturalWidth, TEX_H / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = rx + (rw - dw) / 2;
    const dy = (TEX_H - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);

    const scrim = ctx.createLinearGradient(rx, 0, rx + rw, TEX_H);
    scrim.addColorStop(0, "rgba(10,10,11,0.16)");
    scrim.addColorStop(0.5, "rgba(10,10,11,0.03)");
    scrim.addColorStop(1, "rgba(10,10,11,0.28)");
    ctx.fillStyle = scrim;
    ctx.fillRect(rx, 0, rw, TEX_H);
    ctx.restore();
    return;
  }

  if (project.visualKind === "frameread") {
    const half = rw / 2;
    const paperGrad = ctx.createLinearGradient(rx, 0, rx + half, TEX_H);
    paperGrad.addColorStop(0, "#F8F3E8");
    paperGrad.addColorStop(1, "#E5D8BF");
    ctx.fillStyle = paperGrad;
    ctx.fillRect(rx, 0, half, TEX_H);

    ctx.fillStyle = "#1B1712";
    ctx.fillRect(rx + half, 0, half, TEX_H);

    // Left book page
    ctx.fillStyle = "#8E6B32";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("CHAPTER IV", rx + 34, 68);

    ctx.fillStyle = "#1B1712";
    ctx.font = '600 34px "Cormorant Garamond", Georgia, serif';
    ctx.fillText("The Brass Atlas", rx + 34, 118);

    const barWidths = [196, 178, 152, 190, 166, 138];
    barWidths.forEach((bw, idx) => {
      ctx.fillStyle = idx === 2 ? "rgba(166, 124, 55, 0.85)" : "rgba(27, 23, 18, 0.16)";
      drawRoundedRect(ctx, rx + 34, 158 + idx * 28, bw, 10, 5);
      ctx.fill();
    });

    ctx.fillStyle = "#7D6A4E";
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText("EPUB · PDF · OFFLINE", rx + 34, TEX_H - 42);

    // Right Story Bible dark page
    ctx.strokeStyle = "rgba(212, 163, 89, 0.55)";
    ctx.fillStyle = "rgba(212, 163, 89, 0.16)";
    drawRoundedRect(ctx, rx + half + 32, 46, 148, 30, 15);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#E6C584";
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText("X-RAY · CH 1..4", rx + half + 46, 66);

    ctx.fillStyle = "#F3EDE2";
    ctx.font = '500 30px "Cormorant Garamond", Georgia, serif';
    ctx.fillText("Living Story Bible", rx + half + 32, 130);

    ctx.fillStyle = "#CFC4B2";
    ctx.font = '400 17px "Plus Jakarta Sans", sans-serif';
    const bioLines = wrapLines(
      ctx,
      "Spoiler-safe character index paired with dual-deck mood audio loops.",
      half - 64,
      4
    );
    bioLines.forEach((line, i) => {
      ctx.fillText(line, rx + half + 32, 174 + i * 26);
    });

    ctx.fillStyle = "#D4A359";
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText("INDEXEDDB · 100% LOCAL", rx + half + 32, TEX_H - 72);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    drawRoundedRect(ctx, rx + half + 32, TEX_H - 52, half - 64, 8, 4);
    ctx.fill();
    ctx.fillStyle = "#D4A359";
    drawRoundedRect(ctx, rx + half + 32, TEX_H - 52, (half - 64) * 0.78, 8, 4);
    ctx.fill();

    ctx.restore();
    return;
  }

  if (project.visualKind === "crystal") {
    const bg = ctx.createRadialGradient(rx + rw * 0.6, TEX_H * 0.38, 30, rx + rw * 0.5, TEX_H * 0.5, rw);
    bg.addColorStop(0, "rgba(163, 230, 53, 0.28)");
    bg.addColorStop(0.6, "#141820");
    bg.addColorStop(1, "#0E1117");
    ctx.fillStyle = bg;
    ctx.fillRect(rx, 0, rw, TEX_H);

    ctx.fillStyle = "#A3E635";
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillText("SSE · 8 WORKERS", rx + 36, 62);
    ctx.fillText("HTTP 206", rx + rw - 122, 62);

    const cx = rx + rw / 2;
    const cy = TEX_H * 0.56;
    const rad = 148;
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath();
    ctx.arc(cx, cy, rad, Math.PI, 0, false);
    ctx.stroke();

    ctx.strokeStyle = "#A3E635";
    ctx.beginPath();
    ctx.arc(cx, cy, rad, Math.PI, Math.PI * 1.82, false);
    ctx.stroke();

    ctx.fillStyle = "#F3F5F7";
    ctx.textAlign = "center";
    ctx.font = '600 44px "JetBrains Mono", monospace';
    ctx.fillText("42.8 MB/s", cx, cy - 18);
    ctx.fillStyle = "#9FA9B5";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("PIN-ISOLATED VAULT", cx, cy + 20);
    ctx.textAlign = "left";

    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rx + 36, TEX_H - 94);
    ctx.lineTo(rx + rw - 36, TEX_H - 94);
    ctx.stroke();

    ctx.fillStyle = "#CBD5E1";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("STREAM: M3U / VLC", rx + 36, TEX_H - 52);
    ctx.fillStyle = "#A3E635";
    ctx.fillText("61 / 61 PASS", rx + rw - 154, TEX_H - 52);

    ctx.restore();
    return;
  }

  if (project.visualKind === "antigravity") {
    const bg = ctx.createRadialGradient(rx + rw * 0.5, TEX_H * 0.5, 20, rx + rw * 0.5, TEX_H * 0.5, rw);
    bg.addColorStop(0, "rgba(96, 165, 250, 0.34)");
    bg.addColorStop(0.7, "#111726");
    bg.addColorStop(1, "#0B101B");
    ctx.fillStyle = bg;
    ctx.fillRect(rx, 0, rw, TEX_H);

    ctx.fillStyle = "#93C5FD";
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillText("WEB SPEECH PWA", rx + 36, 62);
    ctx.fillText("<15MS SSE", rx + rw - 134, 62);

    const bars = [32, 58, 84, 44, 96, 68, 90, 52, 78, 38, 66, 48, 82, 34];
    const gap = 14;
    const barW = (rw - 72 - gap * (bars.length - 1)) / bars.length;
    const maxBarH = 260;
    const baseY = TEX_H * 0.68;

    bars.forEach((pct, i) => {
      const h = (pct / 100) * maxBarH;
      const bx = rx + 36 + i * (barW + gap);
      const grad = ctx.createLinearGradient(0, baseY - h, 0, baseY);
      grad.addColorStop(0, "#DBEAFE");
      grad.addColorStop(0.5, "#60A5FA");
      grad.addColorStop(1, "#2563EB");
      ctx.fillStyle = grad;
      drawRoundedRect(ctx, bx, baseY - h, barW, h, barW / 2);
      ctx.fill();
    });

    ctx.fillStyle = "#CBD5E1";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("HMAC SHA-256 · CF TUNNEL", rx + 36, TEX_H - 52);
    ctx.fillStyle = "#93C5FD";
    ctx.fillText("66 PASS", rx + rw - 110, TEX_H - 52);

    ctx.restore();
    return;
  }

  if (project.visualKind === "cisco") {
    const bg = ctx.createRadialGradient(rx + rw * 0.5, TEX_H * 0.3, 20, rx + rw * 0.5, TEX_H * 0.5, rw);
    bg.addColorStop(0, "rgba(56, 189, 248, 0.25)");
    bg.addColorStop(0.75, "#0E1A2A");
    bg.addColorStop(1, "#09111D");
    ctx.fillStyle = bg;
    ctx.fillRect(rx, 0, rw, TEX_H);

    ctx.fillStyle = "#7DD3FC";
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillText("HSRP V2 · 802.1Q", rx + 36, 62);
    ctx.fillText("<3.0S FAILOVER", rx + rw - 180, 62);

    const r1 = { x: rx + rw * 0.32, y: 210 };
    const r2 = { x: rx + rw * 0.68, y: 210 };
    const sws = [
      { x: rx + rw * 0.2, y: 420, label: "VLAN 10", sub: "Mgmt" },
      { x: rx + rw * 0.5, y: 420, label: "VLAN 20", sub: "Eng" },
      { x: rx + rw * 0.8, y: 420, label: "VLAN 30", sub: "ACL Farm" },
    ];

    ctx.strokeStyle = "rgba(125, 211, 252, 0.45)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(r1.x, r1.y);
    ctx.lineTo(r2.x, r2.y);
    ctx.moveTo(r1.x, r1.y);
    ctx.lineTo(sws[0].x, sws[0].y);
    ctx.moveTo(r1.x, r1.y);
    ctx.lineTo(sws[1].x, sws[1].y);
    ctx.moveTo(r2.x, r2.y);
    ctx.lineTo(sws[1].x, sws[1].y);
    ctx.moveTo(r2.x, r2.y);
    ctx.lineTo(sws[2].x, sws[2].y);
    ctx.stroke();

    const drawNode = (x: number, y: number, w: number, h: number, title: string, sub: string, highlight: boolean) => {
      ctx.fillStyle = highlight ? "#142942" : "#132235";
      ctx.strokeStyle = highlight ? "#38BDF8" : "rgba(236,243,250,0.34)";
      ctx.lineWidth = highlight ? 2.5 : 1.5;
      drawRoundedRect(ctx, x - w / 2, y - h / 2, w, h, 10);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "#F0F8FF";
      ctx.font = '500 18px "JetBrains Mono", monospace';
      ctx.fillText(title, x, y - 4);
      ctx.fillStyle = highlight ? "#7DD3FC" : "#94A3B8";
      ctx.font = '400 14px "JetBrains Mono", monospace';
      ctx.fillText(sub, x, y + 18);
      ctx.textAlign = "left";
    };

    drawNode(r1.x, r1.y, 146, 68, "Core-R1", "HSRP 110", true);
    drawNode(r2.x, r2.y, 146, 68, "Core-R2", "Standby", true);
    sws.forEach((s) => drawNode(s.x, s.y, 128, 62, s.label, s.sub, false));

    ctx.fillStyle = "#9BB1C8";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("VIP 192.168.10.1 · STICKY MAC · ACL 100", rx + 36, TEX_H - 52);

    ctx.restore();
    return;
  }

  // CCNA Studio
  const bg = ctx.createLinearGradient(rx, 0, rx + rw, TEX_H);
  bg.addColorStop(0, "#1E2B48");
  bg.addColorStop(0.65, "#171C26");
  bg.addColorStop(1, "#11151E");
  ctx.fillStyle = bg;
  ctx.fillRect(rx, 0, rw, TEX_H);

  ctx.fillStyle = "#93C5FD";
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText("CCNA 200-301 LAB", rx + 36, 62);
  ctx.fillText("IOS CLI", rx + rw - 110, 62);

  const lines = [
    { text: "Core-R1(config-subif)#", color: "#94A3B8" },
    { text: "encapsulation dot1Q 20", color: "#F8FAFC" },
    { text: "ip address 192.168.20.2 /24", color: "#F8FAFC" },
    { text: "standby 20 ip 192.168.20.1", color: "#60A5FA" },
    { text: "ip nat inside source list 10", color: "#A5F3FC" },
  ];
  ctx.font = '400 22px "JetBrains Mono", monospace';
  lines.forEach((l, i) => {
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, rx + 36, 178 + i * 52);
  });

  ctx.fillStyle = "#93C5FD";
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText("VLSM · OSPF · NAT · ZERO VM LAB", rx + 36, TEX_H - 52);

  ctx.restore();
}

function renderCardToCanvas(
  canvas: HTMLCanvasElement,
  project: TunnelProject,
  img?: HTMLImageElement
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);

  const leftW = Math.round(TEX_W * 0.46);
  const rightW = TEX_W - leftW;

  // Base background
  ctx.fillStyle = project.cardBg;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Right visual plate
  drawBespokeRightPlate(ctx, project, leftW, rightW, img);

  // Left editorial column
  ctx.fillStyle = project.cardMuted;
  ctx.font = '400 22px "Cormorant Garamond", Georgia, serif';
  ctx.fillText("Isaac Gbodimowo", 42, 62);
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText(project.slot, leftW - 36, 62);
  ctx.textAlign = "left";

  // Category
  ctx.fillStyle = project.cardAccent;
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(project.category.toUpperCase(), 42, 186);

  // Display Serif Title
  ctx.fillStyle = project.cardInk;
  ctx.font = '400 64px "Cormorant Garamond", Georgia, serif';
  const titleLines = wrapLines(ctx, project.title, leftW - 76, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 42, 256 + idx * 66);
  });

  // Tagline
  ctx.fillStyle = project.cardMuted;
  ctx.font = '400 21px "Plus Jakarta Sans", sans-serif';
  const tagLines = wrapLines(ctx, project.tagline, leftW - 76, 3);
  const tagStartY = 256 + titleLines.length * 66 + 18;
  tagLines.forEach((line, idx) => {
    ctx.fillText(line, 42, tagStartY + idx * 31);
  });

  // Pill CTA cue
  const pillY = Math.min(TEX_H - 134, tagStartY + tagLines.length * 31 + 26);
  ctx.strokeStyle = project.cardBorder;
  ctx.fillStyle = "rgba(127, 127, 127, 0.1)";
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 42, pillY, 196, 44, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = project.cardInk;
  ctx.font = '500 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText("Inspect Dossier  ↗", 62, pillY + 28);

  // Bottom metric strip
  ctx.strokeStyle = project.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(42, TEX_H - 72);
  ctx.lineTo(leftW - 36, TEX_H - 72);
  ctx.stroke();

  ctx.fillStyle = project.cardMuted;
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText((project.metrics[0]?.value ?? "").toUpperCase(), 42, TEX_H - 38);
  ctx.textAlign = "right";
  ctx.fillText(project.year, leftW - 36, TEX_H - 38);
  ctx.textAlign = "left";

  // Subtle architectural sheen across whole card
  const sheen = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  sheen.addColorStop(0, "rgba(255,255,255,0.14)");
  sheen.addColorStop(0.35, "rgba(255,255,255,0.02)");
  sheen.addColorStop(1, "rgba(0,0,0,0.12)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Hairline border
  ctx.strokeStyle = project.cardBorder;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, TEX_W - 3, TEX_H - 3);
}

export function createProjectCardTextures(
  projects: TunnelProject[],
  maxAnisotropy: number
): THREE.CanvasTexture[] {
  return projects.map((project) => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(TEX_W * CANVAS_SCALE);
    canvas.height = Math.round(TEX_H * CANVAS_SCALE);

    renderCardToCanvas(canvas, project);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, maxAnisotropy);
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;

    if (project.visualKind === "image" && project.imageSrc) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        renderCardToCanvas(canvas, project, img);
        texture.needsUpdate = true;
      };
      img.src = project.imageSrc;
    }

    // Re-render once Google Fonts finish loading so Cormorant Garamond is crisp
    if (typeof document !== "undefined" && document.fonts) {
      void document.fonts.ready.then(() => {
        if (project.visualKind === "image" && project.imageSrc) {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            renderCardToCanvas(canvas, project, img);
            texture.needsUpdate = true;
          };
          img.src = project.imageSrc;
        } else {
          renderCardToCanvas(canvas, project);
          texture.needsUpdate = true;
        }
      });
    }

    return texture;
  });
}
