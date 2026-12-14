/**
 * Articulated 4-layer character rig sliced from Isaac's Google Flow turnaround.
 * All 4 WebP layers share one normalized 686x1040 coordinate frame so shoulder
 * and neck pivots align seamlessly during breathing, arm sway, and head tracking.
 */

export const FLOW_AVATAR_ASPECT = 686 / 1040;
/** Fraction of image height from top of head (y=16/1040) to soles of sneakers (y=1022/1040). */
export const FLOW_HEAD_TOP_V = 16 / 1040;
export const FLOW_FEET_V = 1022 / 1040;
export const FLOW_VISIBLE_H_FRAC = FLOW_FEET_V - FLOW_HEAD_TOP_V;

export const FLOW_PIVOTS = {
  neck: { u: 343 / 686, v: 215 / 1040 },
  leftShoulder: { u: 238 / 686, v: 290 / 1040 },
  rightShoulder: { u: 448 / 686, v: 290 / 1040 },
} as const;

/** Base inward arm rotation (radians) bringing the 35-deg A-pose into a relaxed gallery stance. */
export const RELAXED_ARM_RAD = (26 * Math.PI) / 180;

export interface FlowAvatarImages {
  body: HTMLImageElement;
  head: HTMLImageElement;
  armL: HTMLImageElement;
  armR: HTMLImageElement;
  ready: boolean;
}

export function loadFlowAvatarImages(): FlowAvatarImages {
  const state: FlowAvatarImages = {
    body: new Image(),
    head: new Image(),
    armL: new Image(),
    armR: new Image(),
    ready: false,
  };

  let loaded = 0;
  const onLoad = () => {
    loaded += 1;
    if (loaded >= 4) state.ready = true;
  };

  const pairs: [HTMLImageElement, string][] = [
    [state.body, "./images/isaac-flow-body.webp"],
    [state.head, "./images/isaac-flow-head.webp"],
    [state.armL, "./images/isaac-flow-arm-l.webp"],
    [state.armR, "./images/isaac-flow-arm-r.webp"],
  ];

  for (const [img, src] of pairs) {
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = onLoad;
    img.src = src;
  }

  return state;
}
