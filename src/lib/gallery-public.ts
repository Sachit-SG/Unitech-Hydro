import "server-only";
import { getGalleryAlbumIds, galleryDetailImages, type GalleryDetailImage } from "@/lib/gallery-data";
import { dbReady, listGallery, listHiddenGalleryImages } from "@/lib/repos";

/** Merge in stored order; a deletion remains authoritative over built-in photos. */
export async function getMergedGalleryForProject(projectId: string): Promise<GalleryDetailImage[]> {
  const ids = getGalleryAlbumIds(projectId);
  if (!ids) return [];
  const merged: GalleryDetailImage[] = [];
  const seen = new Set<string>();
  const add = (image: GalleryDetailImage) => {
    if (!seen.has(image.src)) { seen.add(image.src); merged.push(image); }
  };
  const hidden = new Map<string, Set<string>>();
  for (const id of ids) {
    if (dbReady()) {
      const [rows, removed] = await Promise.all([listGallery(id), listHiddenGalleryImages(id)]);
      hidden.set(id, new Set(removed));
      for (const row of rows) add({ src: row.src, alt: row.alt, category: row.category, w: row.w ?? undefined, h: row.h ?? undefined });
    }
  }
  for (const id of ids) {
    for (const image of galleryDetailImages[id] ?? []) {
      if (!hidden.get(id)?.has(image.src)) add(image);
    }
  }
  return merged;
}
