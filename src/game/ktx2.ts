/**
 * KTX2 / Basis Universal texture loading for Three.js.
 *
 * IMPORTANT:
 * - CanvasTexture (procedural) cannot be "KTX2-compressed" at runtime without
 *   a full Basis encoder in the browser (heavy, not used here).
 * - KTX2 shines for *pre-baked* assets: export PNG → `toktx` / basisu → `.ktx2`.
 * - This module wires KTX2Loader + transcoder and optional file loads.
 * - If a `.ktx2` is missing, callers should fall back to procedural textures.
 *
 * Bake example (CLI, once three/tools or KTX-Software is installed):
 *   toktx --t2 --encode etc1s --assign_oetf srgb public/textures/grass.ktx2 grass.png
 */

import * as THREE from 'three';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';

let loader: KTX2Loader | null = null;
let detectorRenderer: THREE.WebGLRenderer | null = null;
let initPromise: Promise<KTX2Loader> | null = null;

/** Path served from /public/basis (copied from three/examples/jsm/libs/basis). */
export const BASIS_TRANSCODER_PATH = '/basis/';

/**
 * Initialize KTX2Loader once the WebGLRenderer exists.
 * Safe to call multiple times; returns the same loader.
 */
export function initKTX2Loader(renderer: THREE.WebGLRenderer): Promise<KTX2Loader> {
  if (loader && detectorRenderer === renderer) {
    return Promise.resolve(loader);
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const ktx2 = new KTX2Loader();
    ktx2.setTranscoderPath(BASIS_TRANSCODER_PATH);
    ktx2.detectSupport(renderer);
    loader = ktx2;
    detectorRenderer = renderer;
    return ktx2;
  })();

  return initPromise;
}

export function getKTX2Loader(): KTX2Loader | null {
  return loader;
}

/**
 * Try to load a KTX2 texture from `public/textures/{name}.ktx2`.
 * Returns null if the file is missing or transcoder fails (use procedural fallback).
 * Never throws - always returns null on any error to keep engine init solid.
 */
export async function tryLoadKTX2(
  name: string,
  opts: {
    wrapS?: THREE.Wrapping;
    wrapT?: THREE.Wrapping;
    repeat?: [number, number];
    anisotropy?: number;
    colorSpace?: THREE.ColorSpace;
    generateMipmaps?: boolean;
  } = {}
): Promise<THREE.CompressedTexture | null> {
  if (!loader) {
    console.warn('[ktx2] Loader not initialized — call initKTX2Loader(renderer) first');
    return null;
  }

  const url = `/textures/${name}.ktx2`;
  try {
    // Probe existence first - if file absent, silently fall back to procedural
    let headOk = false;
    try {
      const head = await fetch(url, { method: 'HEAD' });
      headOk = head.ok;
    } catch (e) {
      // Network/error fetching HEAD - file not available
    }
    if (!headOk) return null;

    // File exists HEAD-wise; attempt actual load but catch any 500/404/transcoder error
    try {
      const texture = await new Promise<THREE.CompressedTexture>((resolve, reject) => {
        loader!.load(
          url,
          (tex) => resolve(tex as THREE.CompressedTexture),
          undefined,
          reject
        );
      });

      texture.colorSpace = opts.colorSpace ?? THREE.SRGBColorSpace;
      texture.wrapS = opts.wrapS ?? THREE.RepeatWrapping;
      texture.wrapT = opts.wrapT ?? THREE.RepeatWrapping;
      if (opts.repeat) texture.repeat.set(opts.repeat[0], opts.repeat[1]);
      if (opts.anisotropy != null) texture.anisotropy = opts.anisotropy;
      // Compressed GPU formats usually ship with mipmaps already
      if (opts.generateMipmaps != null) texture.generateMipmaps = opts.generateMipmaps;
      texture.needsUpdate = true;
      return texture;
    } catch (loadErr) {
      // load() threw (404, 500, transcoder fail, etc.) - fall back silently
      console.warn(`[ktx2] Load failed for ${url}, using procedural fallback`, loadErr);
      return null;
    }
  } catch (outerErr) {
    // Unexpected outer error - never propagate
    console.warn('[ktx2] Unexpected error in tryLoadKTX2', outerErr);
    return null;
  }
}

/** Dispose loader worker resources when the engine is destroyed. */
export function disposeKTX2Loader(): void {
  if (loader) {
    loader.dispose();
    loader = null;
  }
  detectorRenderer = null;
  initPromise = null;
}
