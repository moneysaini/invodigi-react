// ===== Logo Upload =====
// Reads an image file, shrinks it to at most 600 px and converts it to PNG
// (PNG is reliable in jsPDF, and smaller images keep browser storage small).
import type { Logo } from "../types.ts";

const MAX_LOGO_PIXELS = 600;

export function readLogoFile(file: File): Promise<Logo> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("not an image"));
      image.onload = () => {
        if (!image.width || !image.height) {
          reject(new Error("no size"));
          return;
        }
        const scale = Math.min(1, MAX_LOGO_PIXELS / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("no canvas"));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve({ dataUrl: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height });
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
