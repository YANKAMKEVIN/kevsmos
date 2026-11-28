// @ts-check
/** Caméra du ciel, partagée par la scène, les commandes, les étiquettes et le toucher (sans WebGL). */
import { PerspectiveCamera } from 'three';

export const camera = new PerspectiveCamera(70, 1, 0.01, 200);
