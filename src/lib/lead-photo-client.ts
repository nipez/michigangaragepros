/**
 * Browser-side lead photo helpers: pick validation + canvas downscale/compress.
 * HEIC is accepted in the file picker when the browser can decode it into a
 * canvas (Safari often can); otherwise we ask the user to convert.
 *
 * Constants are duplicated (not imported from lead-photos.ts) so the client
 * bundle does not pull D1 / R2 helpers.
 */

export const LEAD_PHOTO_ACCEPT =
  "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";

/** Keep in sync with src/lib/lead-photos.ts */
export const LEAD_PHOTO_MAX_COUNT = 3;
export const LEAD_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const LEAD_PHOTO_MAX_WIDTH = 4096;
const LEAD_PHOTO_MAX_HEIGHT = 4096;

const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.82;
export type LeadPhotoDraft = {
  /** Local id for React keys (not the server id). */
  localId: string;
  fileName: string;
  previewUrl: string;
  /** Set after successful upload. */
  uploadToken: string | null;
  uploading: boolean;
  error: string | null;
};

export function isHeicMime(mime: string, fileName = ""): boolean {
  const m = mime.trim().toLowerCase();
  if (
    m === "image/heic" ||
    m === "image/heif" ||
    m === "image/heic-sequence" ||
    m === "image/heif-sequence"
  ) {
    return true;
  }
  return /\.(heic|heif)$/i.test(fileName);
}

function loadImageBitmap(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file);
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error("Unable to compress image"));
        else resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}

/**
 * Downscale long edge to MAX_EDGE and re-encode as JPEG (strips EXIF via
 * canvas). Falls back to original File when canvas fails (e.g. unsupported
 * HEIC) — caller should then surface a clear error after upload reject.
 */
export async function compressLeadPhotoFile(file: File): Promise<File> {
  if (typeof document === "undefined") return file;

  try {
    const bitmap = await loadImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_EDGE / Math.max(bitmap.width, bitmap.height),
      LEAD_PHOTO_MAX_WIDTH / bitmap.width,
      LEAD_PHOTO_MAX_HEIGHT / bitmap.height,
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    let quality = JPEG_QUALITY;
    let blob = await canvasToJpegBlob(canvas, quality);
    while (blob.size > LEAD_PHOTO_MAX_BYTES && quality > 0.45) {
      quality -= 0.1;
      blob = await canvasToJpegBlob(canvas, quality);
    }

    if (blob.size > LEAD_PHOTO_MAX_BYTES) {
      throw new Error("Photo is still too large after compression");
    }

    const base =
      file.name.replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "_") || "garage";
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } catch (err) {
    if (isHeicMime(file.type, file.name)) {
      throw new Error(
        "This device couldn't convert HEIC — please use JPEG/PNG or a screenshot",
      );
    }
    if (err instanceof Error) throw err;
    throw new Error("Unable to process image");
  }
}

export function validateLeadPhotoFileClient(file: File): string | null {
  const mime = (file.type || "").toLowerCase();
  const okMime =
    mime === "image/jpeg" ||
    mime === "image/jpg" ||
    mime === "image/png" ||
    mime === "image/webp" ||
    isHeicMime(mime, file.name) ||
    mime === "";
  if (!okMime) {
    return "Only JPEG, PNG, WebP, or HEIC photos are allowed";
  }
  // Raw phone photos can be large; compression runs before upload.
  if (file.size > 25 * 1024 * 1024) {
    return "Photo is too large (max 25MB before compression)";
  }
  return null;
}
