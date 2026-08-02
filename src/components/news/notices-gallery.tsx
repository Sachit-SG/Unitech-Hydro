"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import Lightbox from "yet-another-react-lightbox";
import "yet-another-react-lightbox/styles.css";

export function NoticesGallery() {
  const [images, setImages] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/popup", { cache: "no-store" });
        const data = (await res.json()) as { images?: unknown };
        const fromDb =
          Array.isArray(data.images) ?
            data.images.filter((s): s is string => typeof s === "string" && s.length > 0)
          : [];
        if (!cancelled) setImages(fromDb);
      } catch {
        if (!cancelled) setImages([]);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const openAt = useCallback((index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  }, []);

  if (!loaded) return null;
  if (images.length === 0) {
    return (
      <p className="py-16 text-center text-brand-slate/60">
        No notices posted yet.
      </p>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {images.map((src, index) => (
          <button
            key={src + index}
            type="button"
            onClick={() => openAt(index)}
            className="group relative aspect-[4/3] overflow-hidden rounded-[4px] border border-[#0A3A63]/10 bg-slate-100"
          >
            {src.startsWith("data:") ?
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={src}
                alt="Notice"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            : <Image
                src={src}
                alt="Notice"
                fill
                sizes="(min-width: 768px) 25vw, 50vw"
                className="object-cover transition-transform duration-300 group-hover:scale-105"
              />
            }
          </button>
        ))}
      </div>

      <Lightbox
        open={lightboxOpen}
        close={() => setLightboxOpen(false)}
        index={lightboxIndex}
        slides={images.map((src) => ({ src }))}
      />
    </>
  );
}
