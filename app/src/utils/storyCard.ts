import {
  NABAAT_BOOK_PATH,
  NABAAT_KITE_PATH,
  NABAAT_STAR_PATH,
} from "../components/NabaatLogo";
import type { GhazalDetail } from "../types";
import { toPersianDigits } from "./persian";

function wrapRtlText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  sx: number,
  sy: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(0, 0);
  ctx.lineTo(56, 0);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(14, 38);
  ctx.lineTo(14, 14);
  ctx.lineTo(38, 14);
  ctx.stroke();
  ctx.restore();
}

function fitTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  initialSize: number,
  minSize: number
): { lines: string[]; fontSize: number; lineHeight: number } {
  for (let size = initialSize; size >= minSize; size -= 2) {
    ctx.font = `400 ${size}px "Estedad", sans-serif`;
    const lines = wrapRtlText(ctx, text, maxWidth);
    const lineHeight = Math.round(size * 1.78);
    if (lines.length * lineHeight <= maxHeight) {
      return { lines, fontSize: size, lineHeight };
    }
  }
  // Safe fallback: truncate on word boundary with ellipsis so text never collides with footer
  const fontSize = minSize;
  const lineHeight = Math.round(fontSize * 1.78);
  ctx.font = `400 ${fontSize}px "Estedad", sans-serif`;
  const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight));
  const lines = wrapRtlText(ctx, text, maxWidth);
  if (lines.length > maxLines) {
    const trimmed = lines.slice(0, maxLines);
    const last = trimmed[trimmed.length - 1];
    trimmed[trimmed.length - 1] = `${last.replace(/[\s،.]+$/, "")}…`;
    return { lines: trimmed, fontSize, lineHeight };
  }
  return { lines, fontSize, lineHeight };
}

export async function renderStoryCardBlob(
  ghazal: GhazalDetail,
  theme: "dark" | "light"
): Promise<Blob> {
  if ("fonts" in document) {
    await document.fonts.ready;
  }

  const width = 1080;
  const height = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  const isDark = theme === "dark";
  // Matches warm charcoal / aged cotton paper palette with AA+ antique brass
  const bg = isDark ? "#131210" : "#F6F2EA";
  const surface = isDark ? "#1A1815" : "#FDFBF7";
  const gold = isDark ? "#C9A45C" : "#866520";
  const borderGold = isDark
    ? "rgba(201, 164, 92, 0.34)"
    : "rgba(140, 106, 36, 0.34)";
  const textPrimary = isDark ? "#F1ECE2" : "#1F1B16";
  const textSecondary = isDark ? "#ABA498" : "#5E554A";

  // Clean flat paper/charcoal background (no radial glow slop)
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Outer double frame
  ctx.strokeStyle = borderGold;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(56, 56, width - 112, height - 112);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(76, 76, width - 152, height - 152);

  // 4 restrained Persian corner ornaments
  drawCorner(ctx, 56, 56, 1, 1, gold);
  drawCorner(ctx, width - 56, 56, -1, 1, gold);
  drawCorner(ctx, 56, height - 56, 1, -1, gold);
  drawCorner(ctx, width - 56, height - 56, -1, -1, gold);

  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Nabaat logo mark
  ctx.save();
  const logoSize = 104;
  const logoScale = logoSize / 1000;
  ctx.translate(width / 2 - logoSize / 2, 128);
  ctx.scale(logoScale, logoScale);
  ctx.fillStyle = gold;
  ctx.fill(new Path2D(NABAAT_STAR_PATH));
  ctx.fill(new Path2D(NABAAT_KITE_PATH));
  ctx.fill(new Path2D(NABAAT_BOOK_PATH));
  ctx.restore();

  // Brand + ghazal meta
  ctx.fillStyle = gold;
  ctx.font = '600 42px "Estedad", sans-serif';
  ctx.fillText("نبات", width / 2, 276);

  ctx.fillStyle = textSecondary;
  ctx.font = '400 32px "Estedad", sans-serif';
  ctx.fillText(`غزل ${toPersianDigits(ghazal.id)} از دیوان حافظ`, width / 2, 334);

  // Signature diamond rule
  ctx.strokeStyle = borderGold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(320, 396);
  ctx.lineTo(510, 396);
  ctx.moveTo(570, 396);
  ctx.lineTo(760, 396);
  ctx.stroke();
  ctx.fillStyle = gold;
  ctx.save();
  ctx.translate(width / 2, 396);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();

  // Dynamic-height inspiring verse card
  const rawVerse =
    ghazal.inspiring_verse ||
    (ghazal.verses[0]
      ? `${ghazal.verses[0].hemistich_1} / ${ghazal.verses[0].hemistich_2}`
      : ghazal.title);
  const [m1, m2] = rawVerse.split("/").map((s) => s.trim());

  const cardX = 112;
  const cardW = width - 224;
  const cardY = 468;

  ctx.font = '600 46px "Noto Naskh Arabic", "Estedad", serif';
  const m1Lines = wrapRtlText(ctx, m1 || "", cardW - 104);
  const m2Lines = m2 ? wrapRtlText(ctx, m2, cardW - 104) : [];
  const verseLineHeight = 82;
  const hemistichGap = 32;
  const totalTextHeight =
    (m1Lines.length + m2Lines.length) * verseLineHeight +
    (m2Lines.length ? hemistichGap : 0);
  const cardH = Math.max(360, 148 + totalTextHeight + 76);

  ctx.fillStyle = surface;
  ctx.strokeStyle = borderGold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 24);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = gold;
  ctx.font = '500 28px "Estedad", sans-serif';
  ctx.fillText("بیت الهام‌بخش", width / 2, cardY + 72);

  ctx.fillStyle = textPrimary;
  ctx.font = '600 46px "Noto Naskh Arabic", "Estedad", serif';
  let vy = cardY + 148 + verseLineHeight / 2;
  for (const line of m1Lines) {
    ctx.fillText(line, width / 2, vy);
    vy += verseLineHeight;
  }
  if (m2Lines.length) {
    vy += hemistichGap;
    for (const line of m2Lines) {
      ctx.fillText(line, width / 2, vy);
      vy += verseLineHeight;
    }
  }

  // Final result section — dynamically scaled so text never gets cut mid-sentence
  const resultTitleY = cardY + cardH + 108;
  ctx.fillStyle = gold;
  ctx.font = '600 34px "Estedad", sans-serif';
  ctx.fillText("نتیجه نهایی فال", width / 2, resultTitleY);

  const footerLineY = 1720;
  const resultStartY = resultTitleY + 84;
  const maxResultHeight = Math.max(220, footerLineY - 72 - resultStartY);
  const resultText = ghazal.final_result || ghazal.tafsir_summary || "";
  const fitted = fitTextBlock(
    ctx,
    resultText,
    width - 236,
    maxResultHeight,
    38,
    28
  );

  ctx.fillStyle = textPrimary;
  ctx.font = `400 ${fitted.fontSize}px "Estedad", sans-serif`;
  let ry = resultStartY;
  for (const line of fitted.lines) {
    ctx.fillText(line, width / 2, ry);
    ry += fitted.lineHeight;
  }

  // Footer
  ctx.strokeStyle = borderGold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(400, footerLineY);
  ctx.lineTo(680, footerLineY);
  ctx.stroke();

  ctx.fillStyle = textSecondary;
  ctx.font = '500 28px "Estedad", sans-serif';
  ctx.fillText("نبات", width / 2, footerLineY + 56);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export story PNG"));
    }, "image/png");
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed encoding PNG to base64"));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error("FileReader error"));
    reader.readAsDataURL(blob);
  });
}

export async function shareStoryCard(
  ghazal: GhazalDetail,
  theme: "dark" | "light"
): Promise<"shared" | "downloaded"> {
  const blob = await renderStoryCardBlob(ghazal, theme);
  const fileName = `nabat-story-${ghazal.id}.png`;
  const title = `نبات — فال حافظ غزل ${toPersianDigits(ghazal.id)}`;

  // 1. Native Android bridge (FileProvider + Intent.ACTION_SEND)
  if (typeof window !== "undefined" && window.NabaatAndroid?.shareImage) {
    const dataUrl = await blobToBase64(blob);
    const ok = window.NabaatAndroid.shareImage(dataUrl, fileName, title);
    if (ok) return "shared";
  }

  // 2. Web Share API (if supported with File)
  const file = new File([blob], fileName, { type: "image/png" });
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    await navigator.share({
      title,
      files: [file],
    });
    return "shared";
  }

  // 3. Desktop/browser fallback: trigger PNG download
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return "downloaded";
}
