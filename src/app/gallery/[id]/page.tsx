import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GalleryProjectView } from "@/components/gallery/gallery-project-view";
import { getMergedGalleryForProject } from "@/lib/gallery-public";

export const dynamic = "force-dynamic";
import {
  galleryBentoItems,
  galleryDetailImages,
  getGalleryProjectTitle,
  getProjectGalleryImages,
} from "@/lib/gallery-data";

type PageProps = {
  params: Promise<{ id: string }>;
};

export function generateStaticParams() {
  return galleryBentoItems.map((b) => ({ id: b.id }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const images = getProjectGalleryImages(id) ?? galleryDetailImages[id];
  if (!images) return { title: "Gallery" };
  return {
    title: `${getGalleryProjectTitle(id)} · Gallery`,
    description: `Project photography — ${getGalleryProjectTitle(id)}.`,
  };
}

export default async function GalleryProjectPage({ params }: PageProps) {
  const { id } = await params;
  if (!getProjectGalleryImages(id) && !galleryDetailImages[id]) notFound();
  const images = await getMergedGalleryForProject(id);

  const title = getGalleryProjectTitle(id);

  return (
    <GalleryProjectView
      projectId={id}
      title={title}
      images={images}
    />
  );
}
