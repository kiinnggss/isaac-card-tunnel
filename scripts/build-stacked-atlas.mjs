import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const REPO = "/home/joyboy/development/femi_projects/isaac-card-tunnel";
const MODELS = path.join(REPO, "public/models");
const OUT = path.join(MODELS, "isaac-atlas.mp4");

const SEGMENTS = [
  { id: "walk-away", file: "isaac-walk-away.webm" },
  { id: "walk-to-side", file: "isaac-walk-to-side.webm" },
  { id: "side-scroll", file: "isaac-side-scroll.webm" },
  { id: "side-tap", file: "isaac-side-tap.webm" },
];

// Half-frame dimensions: 480x858 (exact 600:1072 aspect, even numbers) -> stacked 480x1716 (fits mobile H.264 L4.0)
const HALF_W = 480;
const HALF_H = 858;
const FPS = 24;

// Probe exact frame counts of each input WebM so segment timestamps are exact to the frame
const meta = [];
let cursorFrames = 0;

for (const seg of SEGMENTS) {
  const fullPath = path.join(MODELS, seg.file);
  const rawCount = execFileSync("ffprobe", [
    "-v", "error",
    "-count_frames",
    "-select_streams", "v:0",
    "-show_entries", "stream=nb_read_frames",
    "-of", "default=noprint_wrappers=1:nokey=1",
    fullPath,
  ], { encoding: "utf8" }).trim();
  const frames = parseInt(rawCount, 10);
  if (!Number.isFinite(frames) || frames <= 0) {
    throw new Error(`Failed to count frames in ${seg.file}: "${rawCount}"`);
  }
  const startSec = cursorFrames / FPS;
  const endSec = (cursorFrames + frames) / FPS;
  meta.push({
    id: seg.id,
    file: seg.file,
    frames,
    startFrame: cursorFrames,
    endFrame: cursorFrames + frames - 1,
    startSec: Number(startSec.toFixed(4)),
    endSec: Number(endSec.toFixed(4)),
  });
  cursorFrames += frames;
}

// Build single ffmpeg filter_complex:
// For each input: decode VP9 with alpha -> scale to 480x858 -> split into [rgb] (straight RGB on neutral dark)
// and [alpha] (grayscale alphaextract) -> vstack [rgb][alpha] -> concat all 4 stacked segments -> H.264 main@4.0
const inputs = [];
const filterParts = [];
const concatInputs = [];

SEGMENTS.forEach((seg, idx) => {
  inputs.push("-c:v", "libvpx-vp9", "-i", path.join(MODELS, seg.file));
  filterParts.push(
    `[${idx}:v]scale=${HALF_W}:${HALF_H}:flags=lanczos,format=rgba,split=2[rgba${idx}a][rgba${idx}b]`,
    `[rgba${idx}a]format=rgb24[rgb${idx}]`,
    `[rgba${idx}b]alphaextract,format=rgb24[alp${idx}]`,
    `[rgb${idx}][alp${idx}]vstack=inputs=2[stk${idx}]`
  );
  concatInputs.push(`[stk${idx}]`);
});

filterParts.push(`${concatInputs.join("")}concat=n=${SEGMENTS.length}:v=1:a=0,fps=${FPS},format=yuv420p[outv]`);

execFileSync("ffmpeg", [
  "-y",
  "-v", "error",
  ...inputs,
  "-filter_complex", filterParts.join(";"),
  "-map", "[outv]",
  "-c:v", "libx264",
  "-profile:v", "main",
  "-level", "4.0",
  "-pix_fmt", "yuv420p",
  "-g", "2",
  "-keyint_min", "2",
  "-sc_threshold", "0",
  "-crf", "22",
  "-preset", "medium",
  "-movflags", "+faststart",
  "-an",
  OUT,
], { stdio: "inherit" });

const sizeKB = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log(`\n✓ Built ${OUT}: ${HALF_W}x${HALF_H * 2}, ${cursorFrames} frames (${(cursorFrames / FPS).toFixed(3)}s), ${sizeKB} KB`);
console.log("ATLAS_SEGMENTS =", JSON.stringify(meta, null, 2));
