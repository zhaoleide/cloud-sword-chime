import type * as THREE from "three";

/**
 * Flag instanced attributes dirty but upload ONLY the live prefix [0, count).
 *
 * Without an update range three.js re-uploads the whole pre-allocated array every frame
 * (e.g. 1600-slot monster batches while 40 are alive), which stalls the GPU queue via
 * bufferSubData. With count === 0 nothing is flagged at all: an empty range list would
 * make three fall back to a full-buffer upload.
 */
export function uploadInstancePrefix(count: number, ...attrs: Array<THREE.BufferAttribute | null | undefined>): void {
  if (count <= 0) return;
  for (const attr of attrs) {
    if (!attr) continue;
    const len = Math.min(attr.array.length, count * attr.itemSize);
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, len);
    attr.needsUpdate = true;
  }
}
