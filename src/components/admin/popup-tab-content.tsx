"use client";

import { useEffect, useRef, useState } from "react";
import { compressImageFile } from "@/lib/compress-image";
import type { PopupRow } from "@/lib/repos";

export function PopupTabContent({
  onSave,
}: {
  onSave?: (section: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<PopupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/admin/popup", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as { images?: PopupRow[]; error?: string };
        if (!res.ok) throw new Error(data.error ?? "Failed to load popup images");
        return data.images ?? [];
      })
      .then((items) => { if (!controller.signal.aborted) setImages(items); })
      .catch((err) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Failed to load popup images"); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    setStatus(null);

    try {
      const list = Array.from(files);
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        setStatus(`Compressing ${file.name} (${i + 1}/${list.length})…`);
        const src = await compressImageFile(file);
        setStatus(`Uploading ${file.name}…`);
        const res = await fetch("/api/admin/popup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ src }),
        });
        const text = await res.text();
        let data: { image?: PopupRow; error?: string };
        try {
          data = JSON.parse(text) as { image?: PopupRow; error?: string };
        } catch {
          throw new Error(
            res.status === 413 ?
              "Image too large for the server. Try a smaller file."
            : `Upload failed (${res.status}). ${text.slice(0, 120)}`,
          );
        }
        if (!res.ok || !data.image) {
          throw new Error(data.error ?? `Upload failed (${res.status})`);
        }
        setImages((prev) => [...prev, data.image!]);
      }
      setStatus(`${list.length} uploaded.`);
      onSave?.("Popup");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setStatus(null);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const removeImage = async (id: string) => {
    setError(null);
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/popup/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        throw new Error(data.error ?? "Delete failed");
      }
      setImages((prev) => prev.filter((i) => i.id !== id));
      setConfirmDelete(null);
      onSave?.("Popup");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setBusyId(null);
    }
  };

  const setActive = async (id: string, active: boolean) => {
    setError(null);
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/popup/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active }),
      });
      const data = (await res.json()) as { image?: PopupRow; error?: string };
      if (!res.ok || !data.image) throw new Error(data.error ?? "Update failed");
      setImages((prev) => prev.map((i) => (i.id === id ? data.image! : i)));
      onSave?.("Popup");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const shown = images.filter((i) => i.active);
  const archived = images.filter((i) => !i.active);
  const actionClass =
    "min-h-11 flex-1 rounded-[4px] border px-3 text-sm font-semibold disabled:opacity-50";

  const renderCard = (img: PopupRow) => (
    <li key={img.id} className="overflow-hidden rounded-[4px] border border-cloud bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={img.src} alt="" className={`h-36 w-full object-cover ${img.active ? "" : "opacity-50 grayscale"}`} />
      <div className="space-y-2 p-3">
        <p className={`text-xs font-semibold ${img.active ? "text-brand-teal" : "text-steel"}`}>
          {img.active ? "Showing on the website" : "Archived (hidden)"}
        </p>
        {confirmDelete === img.id ?
          <div role="group" aria-label="Confirm permanent delete" className="space-y-2">
            <p className="text-sm text-ink">Delete this image permanently? This cannot be undone.</p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busyId === img.id}
                onClick={() => void removeImage(img.id)}
                className={`${actionClass} border-status-fault bg-status-fault text-white`}
              >
                {busyId === img.id ? "Deleting…" : "Delete"}
              </button>
              <button
                type="button"
                disabled={busyId === img.id}
                onClick={() => setConfirmDelete(null)}
                className={`${actionClass} border-cloud text-brand-blue`}
              >
                Cancel
              </button>
            </div>
          </div>
        : <div className="flex gap-2">
            <button
              type="button"
              disabled={busyId === img.id}
              onClick={() => void setActive(img.id, !img.active)}
              className={`${actionClass} border-cloud text-brand-blue hover:bg-glacier-mist`}
            >
              {img.active ? "Archive" : "Show again"}
            </button>
            <button
              type="button"
              disabled={busyId === img.id}
              onClick={() => setConfirmDelete(img.id)}
              className={`${actionClass} border-status-fault/40 text-status-fault hover:bg-status-fault/10`}
            >
              Delete
            </button>
          </div>
        }
      </div>
    </li>
  );

  return (
    <div className="overflow-hidden rounded-[4px] border border-cloud bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cloud bg-glacier-mist/60 px-5 py-4">
        <p className="font-heading text-base font-bold text-ink">Notice images</p>
        <div className="flex items-center gap-3">
          {status ? <p className="text-sm text-steel">{status}</p> : null}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            disabled={uploading}
            className="sr-only"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-11 rounded-[4px] bg-brand-cyan px-4 text-sm font-semibold text-brand-blue hover:bg-brand-cyan/90 disabled:opacity-50"
          >
            {uploading ? "Uploading…" : "Add images"}
          </button>
        </div>
      </div>

      <div className="px-5 py-5">
        {error ?
          <p className="mb-4 rounded-[4px] border border-status-fault/30 bg-status-fault/10 px-4 py-3 text-sm text-status-fault">
            {error}
          </p>
        : null}

        {loading ?
          <p className="py-8 text-sm text-steel">Loading…</p>
        : images.length === 0 ?
          <p className="py-10 text-center text-sm text-steel">No popup images yet.</p>
        : <div className="space-y-8">
            <section aria-labelledby="popup-shown">
              <h3 id="popup-shown" className="mb-3 text-sm font-semibold text-ink">
                Showing ({shown.length})
              </h3>
              {shown.length === 0 ?
                <p className="text-sm text-steel">No image is showing. Visitors see no popup.</p>
              : <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map(renderCard)}</ul>}
            </section>
            {archived.length > 0 ?
              <section aria-labelledby="popup-archived">
                <h3 id="popup-archived" className="mb-3 text-sm font-semibold text-ink">
                  Archived ({archived.length})
                </h3>
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{archived.map(renderCard)}</ul>
              </section>
            : null}
          </div>
        }
      </div>
    </div>
  );
}
