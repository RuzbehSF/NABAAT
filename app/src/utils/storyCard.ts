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
  const words = text.trim().split(/\s+/);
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
  ctx.moveTo(0, 62);
  ctx.lineTo(0, 0);
  ctx.lineTo(62, 0);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 42);
  ctx.lineTo(14, 14);
  ctx.lineTo(42, 14);
  ctx.stroke();
  ctx.restore();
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
  const bg = isDark ? "#0E0E11" : "#F7F4EE";
  const surface = isDark ? "#17171B" : "#FFFFFF";
  const gold = isDark ? "#C9A45C" : "#BC964B";
  const borderGold = isDark
    ? "rgba(208, 173, 107, 0.36)"
    : "rgba(181, 146, 79, 0.42)";
  const textPrimary = isDark ? "#F2EFE9" : "#1E1C18";
  const textSecondary = isDark ? "#A19B90" : "#6E675C";

  // Background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient glow
  const grad = ctx.createRadialGradient(
    width / 2,
    height * 0.38,
    40,
    width / 2,
    height * 0.38,
    680
  );
  grad.addColorStop(
    0,
    isDark ? "rgba(201, 164, 92, 0.10)" : "rgba(188, 150, 75, 0.10)"
  );
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Outer double frame
  ctx.strokeStyle = borderGold;
  ctx.lineWidth = 3;
  ctx.strokeRect(56, 56, width - 112, height - 112);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(74, 74, width - 148, height - 148);

  // 4 Persian corner ornaments
  drawCorner(ctx, 56, 56, 1, 1, gold);
  drawCorner(ctx, width - 56, 56, -1, 1, gold);
  drawCorner(ctx, 56, height - 56, 1, -1, gold);
  drawCorner(ctx, width - 56, height - 56, -1, -1, gold);

  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Nabaat logo mark above title
  ctx.save();
  const logoSize = 112;
  const logoScale = logoSize / 1000;
  ctx.translate(width / 2 - logoSize / 2, 118);
  ctx.scale(logoScale, logoScale);
  ctx.fillStyle = gold;
  ctx.fill(new Path2D(NABAAT_STAR_PATH));
  ctx.fill(new Path2D(NABAAT_KITE_PATH));
  ctx.fill(new Path2D(NABAAT_BOOK_PATH));
  ctx.restore();

  // Top label
  ctx.fillStyle = gold;
  ctx.font = '600 44px "Vazirmatn", sans-serif';
  ctx.fillText("نبات • فال حافظ", width / 2, 272);

  ctx.fillStyle = textSecondary;
  ctx.font = '500 32px "Vazirmatn", sans-serif';
  ctx.fillText(`غزل ${toPersianDigits(ghazal.id)}`, width / 2, 326);

  // Divider line with diamond
  ctx.strokeStyle = borderGold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(310, 382);
  ctx.lineTo(510, 382);
  ctx.moveTo(570, 382);
  ctx.lineTo(770, 382);
  ctx.stroke();
  ctx.fillStyle = gold;
  ctx.save();
  ctx.translate(width / 2, 382);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();

  // Inspiring verse quote card
  const cardX = 110;
  const cardW = width - 220;
  const cardY = 470;
  const cardH = 420;

  ctx.fillStyle = surface;
  ctx.strokeStyle = borderGold;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 28);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = gold;
  ctx.font = '500 28px "Vazirmatn", sans-serif';
  ctx.fillText("بیت الهام‌بخش", width / 2, cardY + 72);

  const rawVerse =
    ghazal.inspiring_verse ||
    (ghazal.verses[0]
      ? `${ghazal.verses[0].hemistich_1} / ${ghazal.verses[0].hemistich_2}`
      : ghazal.title);
  const [m1, m2] = rawVerse.split("/").map((s) => s.trim());

  ctx.fillStyle = textPrimary;
  ctx.font = '700 42px "Vazirmatn", sans-serif';
  const m1Lines = wrapRtlText(ctx, m1 || "", cardW - 90);
  const m2Lines = m2 ? wrapRtlText(ctx, m2, cardW - 90) : [];
  const verseLines = [...m1Lines, ...(m2Lines.length ? [""] : []), ...m2Lines];

  let vy = cardY + 235 - ((verseLines.length - 1) * 32);
  for (const line of verseLines) {
    if (line === "") {
      vy += 26;
    } else {
      ctx.fillText(line, width / 2, vy);
      vy += 64;
    }
  }

  // Final result section
  ctx.fillStyle = gold;
  ctx.font = '600 34px "Vazirmatn", sans-serif';
  ctx.fillText("نتیجه نهایی فال", width / 2, 1020);

  ctx.fillStyle = textPrimary;
  ctx.font = '400 38px "Vazirmatn", sans-serif';
  const resultText = ghazal.final_result || ghazal.tafsir_summary || "";
  const resultLines = wrapRtlText(ctx, resultText, width - 230).slice(0, 8);
  let ry = 1120;
  for (const line of resultLines) {
    ctx.fillText(line, width / 2, ry);
    ry += 68;
  }

  // Footer
  ctx.strokeStyle = borderGold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(390, 1735);
  ctx.lineTo(690, 1735);
  ctx.stroke();

  ctx.fillStyle = textSecondary;
  ctx.font = '500 28px "Vazirmatn", sans-serif';
  ctx.fillText("نبات • دیوان حافظ", width / 2, 1785);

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
