import * as THREE from "three";
import type { TunnelProject } from "../data/portfolio";

const TEX_W = 1024;
const TEX_H = 640;
const CANVAS_SCALE =
  typeof window !== "undefined" && window.innerWidth < 768 ? 0.75 : 1.15;
const CORNER_RADIUS = 24;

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

    // Subtle warm sunlit gallery wash so even dark screenshots feel cohesive on paper
    const scrim = ctx.createLinearGradient(rx, 0, rx + rw, TEX_H);
    scrim.addColorStop(0, "rgba(244,239,230,0.14)");
    scrim.addColorStop(0.5, "rgba(244,239,230,0.02)");
    scrim.addColorStop(1, "rgba(20,18,16,0.18)");
    ctx.fillStyle = scrim;
    ctx.fillRect(rx, 0, rw, TEX_H);
    ctx.restore();
    return;
  }

  if (project.visualKind === "frameread") {
    const half = rw / 2;
    const paperGrad = ctx.createLinearGradient(rx, 0, rx + half, TEX_H);
    paperGrad.addColorStop(0, "#FAF6EE");
    paperGrad.addColorStop(1, "#EAE0CC");
    ctx.fillStyle = paperGrad;
    ctx.fillRect(rx, 0, half, TEX_H);

    const rightGrad = ctx.createLinearGradient(rx + half, 0, rx + rw, TEX_H);
    rightGrad.addColorStop(0, "#E4D7BE");
    rightGrad.addColorStop(1, "#D2C0A0");
    ctx.fillStyle = rightGrad;
    ctx.fillRect(rx + half, 0, half, TEX_H);

    // Center book spine shadow
    const spine = ctx.createLinearGradient(rx + half - 14, 0, rx + half + 14, 0);
    spine.addColorStop(0, "rgba(24,20,14,0)");
    spine.addColorStop(0.5, "rgba(24,20,14,0.16)");
    spine.addColorStop(1, "rgba(24,20,14,0)");
    ctx.fillStyle = spine;
    ctx.fillRect(rx + half - 14, 0, 28, TEX_H);

    // Left book page
    ctx.fillStyle = "#8C6429";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("CHAPTER IV", rx + 34, 72);

    ctx.fillStyle = "#1B1712";
    ctx.font = '600 34px "Cormorant Garamond", Georgia, serif';
    ctx.fillText("The Brass Atlas", rx + 34, 122);

    const barWidths = [196, 178, 152, 190, 166, 138];
    barWidths.forEach((bw, idx) => {
      ctx.fillStyle = idx === 2 ? "rgba(154, 111, 46, 0.85)" : "rgba(27, 23, 18, 0.16)";
      drawRoundedRect(ctx, rx + 34, 164 + idx * 28, bw, 10, 5);
      ctx.fill();
    });

    ctx.fillStyle = "#6F5D44";
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText("EPUB · PDF · OFFLINE", rx + 34, TEX_H - 44);

    // Right Story Bible plate (warm archival brass card)
    ctx.fillStyle = "#1D1812";
    drawRoundedRect(ctx, rx + half + 30, 48, 152, 30, 15);
    ctx.fill();

    ctx.fillStyle = "#F4E4C1";
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText("X-RAY · CH 1..4", rx + half + 44, 68);

    ctx.fillStyle = "#1D1812";
    ctx.font = '600 30px "Cormorant Garamond", Georgia, serif';
    ctx.fillText("Living Story Bible", rx + half + 30, 134);

    ctx.fillStyle = "#4A3F31";
    ctx.font = '400 17px "Plus Jakarta Sans", sans-serif';
    const bioLines = wrapLines(
      ctx,
      "Spoiler-safe character index paired with dual-deck mood audio loops.",
      half - 58,
      4
    );
    bioLines.forEach((line, i) => {
      ctx.fillText(line, rx + half + 30, 178 + i * 26);
    });

    ctx.fillStyle = "#6E5225";
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText("INDEXEDDB · 100% LOCAL", rx + half + 30, TEX_H - 72);
    ctx.fillStyle = "rgba(29,24,18,0.16)";
    drawRoundedRect(ctx, rx + half + 30, TEX_H - 52, half - 60, 8, 4);
    ctx.fill();
    ctx.fillStyle = "#8E6527";
    drawRoundedRect(ctx, rx + half + 30, TEX_H - 52, (half - 60) * 0.78, 8, 4);
    ctx.fill();

    ctx.restore();
    return;
  }

  if (project.visualKind === "crystal") {
    const bg = ctx.createLinearGradient(rx, 0, rx + rw, TEX_H);
    bg.addColorStop(0, "#E7E4DC");
    bg.addColorStop(0.55, "#DCD9CF");
    bg.addColorStop(1, "#CECBC0");
    ctx.fillStyle = bg;
    ctx.fillRect(rx, 0, rw, TEX_H);

    // Soft daylight spotlight sheen
    const glow = ctx.createRadialGradient(rx + rw * 0.55, TEX_H * 0.4, 20, rx + rw * 0.55, TEX_H * 0.45, rw * 0.75);
    glow.addColorStop(0, "rgba(132, 204, 22, 0.2)");
    glow.addColorStop(1, "rgba(132, 204, 22, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(rx, 0, rw, TEX_H);

    ctx.fillStyle = "#3F6212";
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText("SSE · 8 WORKERS", rx + 36, 64);
    ctx.fillText("HTTP 206", rx + rw - 122, 64);

    const cx = rx + rw / 2;
    const cy = TEX_H * 0.57;
    const rad = 148;
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(24,26,29,0.14)";
    ctx.beginPath();
    ctx.arc(cx, cy, rad, Math.PI, 0, false);
    ctx.stroke();

    ctx.strokeStyle = "#4D7C0F";
    ctx.beginPath();
    ctx.arc(cx, cy, rad, Math.PI, Math.PI * 1.82, false);
    ctx.stroke();

    ctx.fillStyle = "#181A1D";
    ctx.textAlign = "center";
    ctx.font = '600 44px "JetBrains Mono", monospace';
    ctx.fillText("42.8 MB/s", cx, cy - 18);
    ctx.fillStyle = "#525860";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("PIN-ISOLATED VAULT", cx, cy + 20);
    ctx.textAlign = "left";

    ctx.strokeStyle = "rgba(24,26,29,0.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx + 36, TEX_H - 94);
    ctx.lineTo(rx + rw - 36, TEX_H - 94);
    ctx.stroke();

    ctx.fillStyle = "#2E333A";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("STREAM: M3U / VLC", rx + 36, TEX_H - 52);
    ctx.fillStyle = "#3F6212";
    ctx.fillText("61 / 61 PASS", rx + rw - 154, TEX_H - 52);

    ctx.restore();
    return;
  }

  if (project.visualKind === "antigravity") {
    const bg = ctx.createLinearGradient(rx, 0, rx + rw, TEX_H);
    bg.addColorStop(0, "#E6E8EE");
    bg.addColorStop(0.6, "#D9DDE6");
    bg.addColorStop(1, "#CCD2DF");
    ctx.fillStyle = bg;
    ctx.fillRect(rx, 0, rw, TEX_H);

    ctx.fillStyle = "#1D4ED8";
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText("WEB SPEECH PWA", rx + 36, 64);
    ctx.fillText("<15MS SSE", rx + rw - 134, 64);

    const bars = [32, 58, 84, 44, 96, 68, 90, 52, 78, 38, 66, 48, 82, 34];
    const gap = 14;
    const barW = (rw - 72 - gap * (bars.length - 1)) / bars.length;
    const maxBarH = 260;
    const baseY = TEX_H * 0.69;

    bars.forEach((pct, i) => {
      const h = (pct / 100) * maxBarH;
      const bx = rx + 36 + i * (barW + gap);
      const grad = ctx.createLinearGradient(0, baseY - h, 0, baseY);
      grad.addColorStop(0, "#1E40AF");
      grad.addColorStop(0.55, "#3B82F6");
      grad.addColorStop(1, "#93C5FD");
      ctx.fillStyle = grad;
      drawRoundedRect(ctx, bx, baseY - h, barW, h, barW / 2);
      ctx.fill();
    });

    ctx.strokeStyle = "rgba(23,25,33,0.14)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx + 36, TEX_H - 94);
    ctx.lineTo(rx + rw - 36, TEX_H - 94);
    ctx.stroke();

    ctx.fillStyle = "#2E3545";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("HMAC SHA-256 · CF TUNNEL", rx + 36, TEX_H - 52);
    ctx.fillStyle = "#1D4ED8";
    ctx.fillText("66 PASS", rx + rw - 110, TEX_H - 52);

    ctx.restore();
    return;
  }

  if (project.visualKind === "cisco") {
    // Warm architectural drafting vellum with crisp blueprint network lines
    const bg = ctx.createLinearGradient(rx, 0, rx + rw, TEX_H);
    bg.addColorStop(0, "#E9E5DC");
    bg.addColorStop(1, "#D8D2C5");
    ctx.fillStyle = bg;
    ctx.fillRect(rx, 0, rw, TEX_H);

    // Subtle architectural grid lines
    ctx.strokeStyle = "rgba(3, 105, 161, 0.08)";
    ctx.lineWidth = 1;
    for (let gx = rx; gx < rx + rw; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, TEX_H);
      ctx.stroke();
    }
    for (let gy = 0; gy < TEX_H; gy += 32) {
      ctx.beginPath();
      ctx.moveTo(rx, gy);
      ctx.lineTo(rx + rw, gy);
      ctx.stroke();
    }

    ctx.fillStyle = "#0369A1";
    ctx.font = '600 16px "JetBrains Mono", monospace';
    ctx.fillText("HSRP V2 · 802.1Q", rx + 36, 64);
    ctx.fillText("<3.0S FAILOVER", rx + rw - 180, 64);

    const r1 = { x: rx + rw * 0.32, y: 215 };
    const r2 = { x: rx + rw * 0.68, y: 215 };
    const sws = [
      { x: rx + rw * 0.2, y: 425, label: "VLAN 10", sub: "Mgmt" },
      { x: rx + rw * 0.5, y: 425, label: "VLAN 20", sub: "Eng" },
      { x: rx + rw * 0.8, y: 425, label: "VLAN 30", sub: "ACL Farm" },
    ];

    ctx.strokeStyle = "rgba(3, 105, 161, 0.55)";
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

    const drawNode = (
      x: number,
      y: number,
      w: number,
      h: number,
      title: string,
      sub: string,
      highlight: boolean
    ) => {
      ctx.fillStyle = highlight ? "#152538" : "#F6F3EC";
      ctx.strokeStyle = highlight ? "#0369A1" : "rgba(21, 29, 39, 0.28)";
      ctx.lineWidth = highlight ? 2.5 : 1.5;
      drawRoundedRect(ctx, x - w / 2, y - h / 2, w, h, 10);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = highlight ? "#F8FAFC" : "#151D27";
      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillText(title, x, y - 4);
      ctx.fillStyle = highlight ? "#7DD3FC" : "#566372";
      ctx.font = '500 14px "JetBrains Mono", monospace';
      ctx.fillText(sub, x, y + 18);
      ctx.textAlign = "left";
    };

    drawNode(r1.x, r1.y, 146, 68, "Core-R1", "HSRP 110", true);
    drawNode(r2.x, r2.y, 146, 68, "Core-R2", "Standby", true);
    sws.forEach((s) => drawNode(s.x, s.y, 128, 62, s.label, s.sub, false));

    ctx.fillStyle = "#3E4D5E";
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText("VIP 192.168.10.1 · STICKY MAC · ACL 100", rx + 36, TEX_H - 52);

    ctx.restore();
    return;
  }

  // CCNA Studio bright archival lab sheet
  const bg = ctx.createLinearGradient(rx, 0, rx + rw, TEX_H);
  bg.addColorStop(0, "#E7E4DC");
  bg.addColorStop(1, "#D5D2C8");
  ctx.fillStyle = bg;
  ctx.fillRect(rx, 0, rw, TEX_H);

  ctx.fillStyle = "#1D4ED8";
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText("CCNA 200-301 LAB", rx + 36, 64);
  ctx.fillText("IOS CLI", rx + rw - 110, 64);

  // Crisp inlaid editorial terminal sheet
  ctx.fillStyle = "#FAF8F3";
  ctx.strokeStyle = "rgba(23,26,30,0.16)";
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, rx + 32, 110, rw - 64, 380, 12);
  ctx.fill();
  ctx.stroke();

  const lines = [
    { text: "Core-R1(config-subif)#", color: "#64748B" },
    { text: "encapsulation dot1Q 20", color: "#171A1E" },
    { text: "ip address 192.168.20.2 /24", color: "#171A1E" },
    { text: "standby 20 ip 192.168.20.1", color: "#1D4ED8" },
    { text: "ip nat inside source list 10", color: "#0369A1" },
  ];
  ctx.font = '500 20px "JetBrains Mono", monospace';
  lines.forEach((l, i) => {
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, rx + 58, 184 + i * 54);
  });

  ctx.fillStyle = "#3B4A60";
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

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);

  // Clip entire card to crisp rounded corners so cards sit as luminous rounded plates in the black void
  ctx.save();
  drawRoundedRect(ctx, 2, 2, TEX_W - 4, TEX_H - 4, CORNER_RADIUS);
  ctx.clip();

  const leftW = Math.round(TEX_W * 0.46);
  const rightW = TEX_W - leftW;

  // Base bright editorial paper background
  ctx.fillStyle = project.cardBg;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // Right full-bleed plate
  drawBespokeRightPlate(ctx, project, leftW, rightW, img);

  // Left editorial column
  ctx.fillStyle = project.cardMuted;
  ctx.font = '400 22px "Cormorant Garamond", Georgia, serif';
  ctx.fillText("Isaac Gbodimowo", 42, 62);
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText(project.slot, leftW - 34, 62);
  ctx.textAlign = "left";

  // Category
  ctx.fillStyle = project.cardAccent;
  ctx.font = '600 15px "JetBrains Mono", monospace';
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
  ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
  const tagLines = wrapLines(ctx, project.tagline, leftW - 76, 3);
  const tagStartY = 256 + titleLines.length * 66 + 18;
  tagLines.forEach((line, idx) => {
    ctx.fillText(line, 42, tagStartY + idx * 30);
  });

  // Minimal hairline CTA cue (matching MotionSites "Learn More" editorial button)
  const pillY = Math.min(TEX_H - 134, tagStartY + tagLines.length * 30 + 26);
  ctx.strokeStyle = project.cardBorder;
  ctx.fillStyle = "rgba(24, 22, 20, 0.04)";
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, 42, pillY, 176, 42, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = project.cardInk;
  ctx.font = '500 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText("Step Inside  →", 64, pillY + 27);

  // Bottom metric strip
  ctx.strokeStyle = project.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(42, TEX_H - 72);
  ctx.lineTo(leftW - 34, TEX_H - 72);
  ctx.stroke();

  ctx.fillStyle = project.cardMuted;
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText((project.metrics[0]?.value ?? "").toUpperCase(), 42, TEX_H - 38);
  ctx.textAlign = "right";
  ctx.fillText(project.year, leftW - 34, TEX_H - 38);
  ctx.textAlign = "left";

  // Subtle diagonal daylight studio shadow/sheen
  const sheen = ctx.createLinearGradient(0, 0, TEX_W, TEX_H);
  sheen.addColorStop(0, "rgba(255,255,255,0.22)");
  sheen.addColorStop(0.42, "rgba(255,255,255,0.02)");
  sheen.addColorStop(1, "rgba(20,18,15,0.08)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  ctx.restore();

  // Crisp rounded outer border
  ctx.strokeStyle = project.cardBorder;
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 2, 2, TEX_W - 4, TEX_H - 4, CORNER_RADIUS);
  ctx.stroke();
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

    let loadedImg: HTMLImageElement | undefined;

    if (project.visualKind === "image" && project.imageSrc) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        loadedImg = img;
        renderCardToCanvas(canvas, project, img);
        texture.needsUpdate = true;
      };
      img.src = project.imageSrc;
    }

    if (typeof document !== "undefined" && document.fonts) {
      void document.fonts.ready.then(() => {
        renderCardToCanvas(canvas, project, loadedImg);
        texture.needsUpdate = true;
      });
    }

    return texture;
  });
}
