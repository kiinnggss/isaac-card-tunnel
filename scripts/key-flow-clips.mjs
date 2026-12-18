import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const REPO = "/home/joyboy/development/femi_projects/isaac-card-tunnel";
const IN_DIR = path.join(REPO, "assets/flow-clips");
const OUT_DIR = path.join(REPO, "public/models");

// Source frames are 720x1280. Isaac's head is at y~158, feet at y~1168 (height ~1010px).
// Target is 512x1072 with head at y=32 and feet at y=1044 (height 1012px),
// matching isaac-master.webm (416x1072, VIDEO_HEAD_TOP_V=32/1072, VIDEO_FEET_V=1044/1072) to the pixel.
// Cropping 512x1072 from 720x1280 at x=104, y=126 keeps Isaac centered with full left arm clearance!
const CROP_W = 600;
const CROP_H = 1072;
const CROP_X = 60;
const CROP_Y = 126;

const CLIPS = [
  {
    name: "isaac-turn-away",
    src: "turn-away.mp4",
    start: 0.5,
    end: 6.0,
    speed: 3.2,
    cropY: 126,
    greenThreshLo: 28,
    greenThreshHi: 58,
  },
  {
    name: "isaac-walk-away",
    src: "walk-away.mp4",
    start: 0.17,
    end: 1.5,
    speed: 1.0,
    cropY: 134, // walk-away bbox y=166..1178 (+8px lower than others)
    greenThreshLo: 24,
    greenThreshHi: 52,
  },
  {
    name: "isaac-walk-to-side",
    src: "walk-to-side.mp4",
    start: 1.0,
    end: 7.2,
    speed: 3.4,
    cropY: 124,
    greenThreshLo: 28,
    greenThreshHi: 58,
    stripLeftWhiteCards: true,
  },
  {
    name: "isaac-side-scroll",
    src: "side-scroll.mp4",
    start: 0.0,
    end: 3.1,
    speed: 1.15,
    cropY: 126,
    greenThreshLo: 28,
    greenThreshHi: 58,
  },
  {
    name: "isaac-side-tap",
    src: "side-tap.mp4",
    start: 2.4,
    end: 5.4,
    speed: 2.4,
    cropY: 124,
    greenThreshLo: 28,
    greenThreshHi: 58,
  },
  {
    name: "isaac-side-to-front",
    src: "side-tap.mp4",
    start: 5.5,
    end: 7.5,
    speed: 1.8,
    cropY: 124,
    greenThreshLo: 28,
    greenThreshHi: 58,
  },
];

const FRAME_PIXELS = CROP_W * CROP_H;
const FRAME_BYTES = FRAME_PIXELS * 4;

// Reusable buffers for zero-GC connected-component filtering
const visited = new Uint8Array(FRAME_PIXELS);
const compId = new Int32Array(FRAME_PIXELS);
const queue = new Int32Array(FRAME_PIXELS);

function processFrame(buf, lo, hi, stripLeftWhiteCards = false) {
  const span = Math.max(1, hi - lo);
  visited.fill(0);
  compId.fill(0);

  // Pass 1: green-dominance alpha matte + green spill suppression
  for (let i = 0; i < FRAME_PIXELS; i++) {
    const o = i * 4;
    const r = buf[o];
    const g = buf[o + 1];
    const b = buf[o + 2];
    const maxRB = r > b ? r : b;
    const gDom = g - maxRB;

    let a;
    if (gDom >= hi) {
      a = 0;
    } else if (gDom <= lo) {
      a = 255;
    } else {
      a = Math.round(((hi - gDom) * 255) / span);
    }

    // Despill edge and palm pixels completely:
    // - On warm skin tones (r > b), cap G at 0.74*r + 0.26*b so green bounce becomes natural warm brown instead of olive yellow
    // - On cool/neutral tones (suit, white collar/sneakers), cap G at max(r, b)
    if (a > 0) {
      const gCap = r > b ? Math.round(0.74 * r + 0.26 * b) : maxRB;
      if (g > gCap) {
        buf[o + 1] = gCap;
      }
    }
    buf[o + 3] = a;
  }

  // Pass 2: Connected-component filter on foreground (a > 16) to keep ONLY Isaac's body
  // and completely eliminate any floating white card artifacts in the air.
  let bestComp = 0;
  let bestSize = 0;
  let nextComp = 0;

  for (let i = 0; i < FRAME_PIXELS; i++) {
    if (visited[i] || buf[i * 4 + 3] <= 16) continue;
    nextComp++;
    let head = 0;
    let tail = 0;
    visited[i] = 1;
    compId[i] = nextComp;
    queue[tail++] = i;

    while (head < tail) {
      const p = queue[head++];
      const x = p % CROP_W;
      const y = (p - x) / CROP_W;

      // 4-connected neighbors
      if (x > 0) {
        const n = p - 1;
        if (!visited[n] && buf[n * 4 + 3] > 16) {
          visited[n] = 1;
          compId[n] = nextComp;
          queue[tail++] = n;
        }
      }
      if (x + 1 < CROP_W) {
        const n = p + 1;
        if (!visited[n] && buf[n * 4 + 3] > 16) {
          visited[n] = 1;
          compId[n] = nextComp;
          queue[tail++] = n;
        }
      }
      if (y > 0) {
        const n = p - CROP_W;
        if (!visited[n] && buf[n * 4 + 3] > 16) {
          visited[n] = 1;
          compId[n] = nextComp;
          queue[tail++] = n;
        }
      }
      if (y + 1 < CROP_H) {
        const n = p + CROP_W;
        if (!visited[n] && buf[n * 4 + 3] > 16) {
          visited[n] = 1;
          compId[n] = nextComp;
          queue[tail++] = n;
        }
      }
    }

    if (tail > bestSize) {
      bestSize = tail;
      bestComp = nextComp;
    }
  }

  // Zero out every disconnected component (floating white cards, stray edge specks)
  for (let i = 0; i < FRAME_PIXELS; i++) {
    const o = i * 4;
    if (compId[i] !== bestComp) {
      buf[o] = 0;
      buf[o + 1] = 0;
      buf[o + 2] = 0;
      buf[o + 3] = 0;
      continue;
    }
    // Strip any bright neutral-white floating card touching his outstretched hand/wrist AFTER
    // connected-component filtering so his brown hand never detaches from his jacket sleeve.
    if (stripLeftWhiteCards && buf[o + 3] > 0) {
      const r = buf[o];
      const g = buf[o + 1];
      const b = buf[o + 2];
      const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
      if (r > 180 && g > 180 && b > 180 && maxC - minC < 32) {
        const x = i % CROP_W;
        const y = (i - x) / CROP_W;
        if (x < 238 && y < 670) {
          buf[o] = 0;
          buf[o + 1] = 0;
          buf[o + 2] = 0;
          buf[o + 3] = 0;
        }
      }
    }
  }
}

async function encodeClip(clip) {
  const inPath = path.join(IN_DIR, clip.src);
  const outPath = path.join(OUT_DIR, `${clip.name}.webm`);
  const dur = (clip.end - clip.start).toFixed(3);
  const ptsFactor = (1 / clip.speed).toFixed(4);

  return new Promise((resolve, reject) => {
    const decoder = spawn("ffmpeg", [
      "-v", "error",
      "-ss", String(clip.start),
      "-t", dur,
      "-i", inPath,
      "-vf", `setpts=${ptsFactor}*PTS,fps=24,crop=${CROP_W}:${CROP_H}:${CROP_X}:${clip.cropY},format=rgba`,
      "-f", "rawvideo",
      "-pix_fmt", "rgba",
      "pipe:1",
    ]);

    const encoder = spawn("ffmpeg", [
      "-v", "error",
      "-y",
      "-f", "rawvideo",
      "-pix_fmt", "rgba",
      "-s", `${CROP_W}x${CROP_H}`,
      "-r", "24",
      "-i", "pipe:0",
      "-c:v", "libvpx-vp9",
      "-pix_fmt", "yuva420p",
      "-g", "1",
      "-crf", "28",
      "-b:v", "0",
      "-deadline", "good",
      "-cpu-used", "3",
      "-auto-alt-ref", "0",
      "-metadata:s:v:0", "alpha_mode=1",
      outPath,
    ]);

    let pending = Buffer.alloc(0);
    let frames = 0;

    decoder.stdout.on("data", (chunk) => {
      pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
      while (pending.length >= FRAME_BYTES) {
        const frame = Buffer.from(pending.subarray(0, FRAME_BYTES));
        pending = pending.subarray(FRAME_BYTES);
        processFrame(frame, clip.greenThreshLo, clip.greenThreshHi, Boolean(clip.stripLeftWhiteCards));
        encoder.stdin.write(frame);
        frames++;
      }
    });

    decoder.stderr.on("data", (d) => process.stderr.write(`[dec ${clip.name}] ${d}`));
    encoder.stderr.on("data", (d) => process.stderr.write(`[enc ${clip.name}] ${d}`));

    decoder.on("close", (code) => {
      encoder.stdin.end();
      if (code !== 0) reject(new Error(`decoder failed for ${clip.name}: ${code}`));
    });

    encoder.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`encoder failed for ${clip.name}: ${code}`));
      } else {
        const kb = (fs.statSync(outPath).size / 1024).toFixed(0);
        console.log(`✓ ${clip.name}.webm: ${frames} frames (${(frames / 24).toFixed(2)}s), ${kb} KB`);
        resolve();
      }
    });
  });
}

const onlyArg = process.argv[2];
for (const clip of CLIPS) {
  if (onlyArg && clip.name !== onlyArg) continue;
  await encodeClip(clip);
}
console.log("All 6 clips encoded cleanly.");
