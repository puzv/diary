/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import type { PhotoMeta } from "@/lib/notebook-types";
import styles from "./entry-media.module.css";

export function TagChipList({ tags, interactive = true }: { tags: readonly string[]; interactive?: boolean }) {
  if (!tags.length) return null;
  return (
    <div className={styles.tags} data-minimal-tags="" aria-label="标签">
      {tags.map(tag => interactive ? (
        <Link key={tag} href={`/revisit?tag=${encodeURIComponent(tag)}`} className={styles.tagChip} prefetch={false}>
          <span className={styles.tagPrefix} aria-hidden="true">#</span>
          <span>{tag}</span>
        </Link>
      ) : (
        <span key={tag} className={styles.tagChip}>
          <span className={styles.tagPrefix} aria-hidden="true">#</span>
          <span>{tag}</span>
        </span>
      ))}
    </div>
  );
}

export function InlinePhotoFigure({ photo }: { photo: PhotoMeta }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const src = `/api/photos/${photo.id}`;
  const captionText = photo.caption ? `${photo.caption}（点击大图预览）` : "随手附图（点击大图预览）";

  return (
    <figure className={styles.figure} data-minimal-photo="">
      <button type="button" className={styles.frameButton} aria-label={captionText}
        onClick={() => dialog.current?.showModal()}>
        <img src={src} alt={photo.caption || "日记附图"} width={photo.width} height={photo.height}
          className={styles.frameImage} loading="lazy" />
      </button>
      <figcaption className={styles.caption}>{captionText}</figcaption>
      <dialog ref={dialog} className={styles.lightbox}
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className={styles.lightboxHead}>
          <p>{photo.caption || "随手附图"}</p>
          <button type="button" className={styles.lightboxClose} aria-label="关闭预览"
            onClick={() => dialog.current?.close()}>×</button>
        </div>
        <img src={src} alt={photo.caption || "日记附图"} className={styles.lightboxImage} />
      </dialog>
    </figure>
  );
}

const MAX_EDGE = 1280;
const MAX_UPLOAD_BYTES = 580_000;

function encodeCanvas(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), mimeType, quality));
}

function loadHtmlImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("无法读取图片文件"));
    };
    image.src = url;
  });
}

export async function compressImageFile(file: File): Promise<{ blob: Blob; width: number; height: number; mimeType: string }> {
  let loaded: { source: CanvasImageSource; width: number; height: number; close: () => void };
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      loaded = { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {
      loaded = await loadHtmlImage(file);
    }
  } else {
    loaded = await loadHtmlImage(file);
  }

  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(loaded.width, loaded.height));
    const width = Math.max(1, Math.round(loaded.width * scale));
    const height = Math.max(1, Math.round(loaded.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("浏览器不支持图片压缩");
    context.drawImage(loaded.source, 0, 0, width, height);

    for (const mimeType of ["image/webp", "image/jpeg"] as const) {
      for (const quality of [0.82, 0.68, 0.54]) {
        const blob = await encodeCanvas(canvas, mimeType, quality);
        if (blob && blob.size > 0 && blob.size <= MAX_UPLOAD_BYTES) {
          return { blob, width, height, mimeType: blob.type || mimeType };
        }
      }
    }
    throw new Error("压缩后图片仍超过 580 KB，请换一张较小的图片。");
  } finally {
    loaded.close();
  }
}

export function usePhotoAttachmentState(initialPhotos: PhotoMeta[]) {
  const [photos, setPhotos] = useState<PhotoMeta[]>(initialPhotos);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  return { photos, setPhotos, uploading, setUploading, error, setError };
}
