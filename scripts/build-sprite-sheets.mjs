import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const REPO = "/home/joyboy/development/femi_projects/isaac-card-tunnel";
const MODELS = path.join(REPO, "public/models");
const TMP = "/tmp/isaac-sprites";

fs.rmSync(TMP, { recursive: true, force: true });
fs.mkdirSync(TMP, { recursive: true });

// 224x400 preserves exact 600:1072 aspect (224/400 = 0.5600 vs 600/1072 = 0.5597).
// 8 cols x 4 rows = 32 frames per sheet -> 1792x1600 (well under 2048x2048 mobile GPU limit).
const CELL_W = 224;
const CELL_H = 400;
const COLS = 8;
const ROWS = 4;

const CLIPS = [
  { id: "walk-away", file: "isaac-walk-away.webm", targetFrames: 16 },
  { id: "walk-to-side", file: "isaac-walk-to-side.webm", targetFrames: 16 },
  { id: "side-scroll", file: "isaac-side-scroll.webm", targetFrames: 20 },
  { id: "side-tap", file: "isaac-side-tap.webm", targetFrames: 12 },
];

const allFrames = [];
let globalIdx = 0;
const manifest = {};

for (const clip of CLIPS) {
  const fullPath = path.join(MODELS, clip.file);
  const clipDir = path.join(TMP, clip.id);
  fs.mkdirSync(clipDir, { recursive: true });

  // Extract all RGBA frames at 224x400 with Lanczos
  execFileSync("ffmpeg", [
    "-y",
    "-v", "error",
    "-c:v", "libvpx-vp9",
    "-i", fullPath,
    "-vf", `scale=${CELL_W}:${CELL_H}:flags=lanczos,format=rgba`,
    path.join(clipDir, "f-%04d.png"),
  ]);

  const files = fs.readdirSync(clipDir).filter((f) => f.endsWith(".png")).sort();
  const count = files.length;
  const startGlobal = globalIdx;

  // Sample targetFrames evenly across [0 .. count - 1]
  for (let i = 0; i < clip.targetFrames; i++) {
    const srcIdx =
      clip.targetFrames === 1
        ? 0
        : Math.min(count - 1, Math.round((i * (count - 1)) / (clip.targetFrames - 1)));
    const srcFile = path.join(clipDir, files[srcIdx]);
    const dstFile = path.join(TMP, `seq-${String(globalIdx).padStart(3, "0")}.png`);
    fs.copyFileSync(srcFile, dstFile);
    allFrames.push(dstFile);
    globalIdx++;
  }

  manifest[clip.id] = {
    startFrame: startGlobal,
    frameCount: clip.targetFrames,
  };
  console.log(`✓ Sampled ${clip.id}: ${count} raw -> ${clip.targetFrames} sprite frames [${startGlobal}..${globalIdx - 1}]`);
}

// Build 2 transparent WebP sprite sheets (0..31 -> sheet 0, 32..63 -> sheet 1)
const PER_SHEET = COLS * ROWS;
const sheetCount = Math.ceil(allFrames.length / PER_SHEET);

for (let s = 0; s < sheetCount; s++) {
  const sheetDir = path.join(TMP, `sheet-${s}`);
  fs.mkdirSync(sheetDir, { recursive: true });
  const slice = allFrames.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
  slice.forEach((src, i) => {
    fs.copyFileSync(src, path.join(sheetDir, `tile-${String(i).padStart(2, "0")}.png`));
  });

  const outWebp = path.join(MODELS, `isaac-sheet-${s}.webp`);
  execFileSync("ffmpeg", [
    "-y",
    "-v", "error",
    "-framerate", "1",
    "-i", path.join(sheetDir, "tile-%02d.png"),
    "-vf", `format=rgba,tile=${COLS}x${ROWS}`,
    "-frames:v", "1",
    "-c:v", "libwebp",
    "-lossless", "0",
    "-q:v", "84",
    outWebp,
  ]);
  const kb = (fs.statSync(outWebp).size / 1024).toFixed(0);
  console.log(`✓ Built ${outWebp} (${CELL_W * COLS}x${CELL_H * ROWS}, ${slice.length} frames, ${kb} KB)`);
}

console.log("SPRITE_MANIFEST =", JSON.stringify(manifest, null, 2));
