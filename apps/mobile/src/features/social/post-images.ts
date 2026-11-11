import type { Media } from "./model";

export const MAX_COLLAGE_IMAGES = 3;
export const MAX_COLLAGE_HEIGHT = 320;
export function postImageLayout(images: readonly Media[], containerWidth: number) {
  const width = Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 320;
  const first = images[0];
  const ratio = first?.width && first.height && first.width > 0 && first.height > 0 && Number.isFinite(first.width / first.height)
    ? first.width / first.height : 4 / 3;
  const preferredHeight = images.length === 1 ? width / Math.max(0.8, Math.min(1.91, ratio)) : width * (images.length === 2 ? 0.72 : 0.84);
  return { visible: images.slice(0, MAX_COLLAGE_IMAGES), extra: Math.max(0, images.length - MAX_COLLAGE_IMAGES),
    height: images.length ? Math.round(Math.min(MAX_COLLAGE_HEIGHT, Math.max(Math.min(180, width), preferredHeight))) : 0 };
}
export function galleryIndex(index: number, length: number) {
  return Math.max(0, Math.min(Math.max(0, length - 1), Number.isFinite(index) ? Math.round(index) : 0));
}
