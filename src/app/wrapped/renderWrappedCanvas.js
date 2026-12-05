/**
 * Client-side 1080x1080 (1:1 square) PNG generator for CBH Wrapped 2026 cards.
 * Uses native HTML5 Canvas (zero external dependencies) and waits for
 * document.fonts.ready so Unbounded and Inter match the on-screen card.
 */

import { formatExactNumber, formatWrappedNumber } from "./wrappedUtils";

const SIZE = 1080;

function loadImage(src, { crossOrigin = true } = {}) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function getFontFamily(type) {
  if (type === "display") {
    return '"Unbounded", "Inter", system-ui, sans-serif';
  }
  return '"Inter", system-ui, -apple-system, sans-serif';
}

function drawThemeBackground(ctx, theme) {
  ctx.fillStyle = "#0b0b0d";
  ctx.fillRect(0, 0, SIZE, SIZE);

  if (theme === "intro") {
    const g = ctx.createRadialGradient(SIZE * 0.2, SIZE * 0.14, 20, SIZE * 0.25, SIZE * 0.2, SIZE * 0.85);
    g.addColorStop(0, "rgba(72, 108, 255, 0.8)");
    g.addColorStop(0.32, "rgba(16, 185, 129, 0.42)");
    g.addColorStop(0.55, "rgba(250, 204, 21, 0.18)");
    g.addColorStop(0.82, "#0b0b0d");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
  } else if (theme === "messages") {
    const g = ctx.createRadialGradient(SIZE * 0.15, 0, 30, SIZE * 0.2, SIZE * 0.15, SIZE * 1.15);
    g.addColorStop(0, "#c8cbf5");
    g.addColorStop(0.28, "#6d78e6");
    g.addColorStop(0.55, "#2e347a");
    g.addColorStop(0.85, "#121426");
    g.addColorStop(1, "#0b0c14");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
  } else if (theme === "interactions") {
    const g = ctx.createRadialGradient(SIZE * 0.5, SIZE * 1.05, 40, SIZE * 0.5, SIZE * 0.95, SIZE * 1.1);
    g.addColorStop(0, "#f6a183");
    g.addColorStop(0.26, "#c86d6b");
    g.addColorStop(0.58, "#4c3b63");
    g.addColorStop(0.84, "#231e30");
    g.addColorStop(1, "#15131f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
  } else if (theme === "top-post") {
    const g = ctx.createRadialGradient(SIZE * 0.85, SIZE * 0.12, 30, SIZE * 0.72, SIZE * 0.25, SIZE * 1.05);
    g.addColorStop(0, "rgba(16, 185, 129, 0.72)");
    g.addColorStop(0.35, "rgba(14, 116, 144, 0.5)");
    g.addColorStop(0.7, "rgba(30, 27, 75, 0.72)");
    g.addColorStop(1, "#0a0b12");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
  } else if (theme === "rhythm") {
    const g = ctx.createRadialGradient(SIZE * 0.14, SIZE * 0.88, 30, SIZE * 0.3, SIZE * 0.75, SIZE * 1.05);
    g.addColorStop(0, "rgba(217, 70, 239, 0.52)");
    g.addColorStop(0.4, "rgba(79, 70, 229, 0.54)");
    g.addColorStop(0.78, "rgba(15, 23, 42, 0.94)");
    g.addColorStop(1, "#090a10");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
  } else if (theme === "summary") {
    // Iridescent thermal ripple waves top-left (IMG_1716 style)
    ctx.save();
    ctx.filter = "blur(26px)";
    const cx = SIZE * 0.22;
    const cy = SIZE * 0.16;
    const rings = [
      { r: 440, color: "rgba(59, 130, 246, 0.65)" },
      { r: 360, color: "rgba(37, 99, 235, 0.75)" },
      { r: 290, color: "rgba(163, 230, 53, 0.82)" },
      { r: 225, color: "rgba(251, 191, 36, 0.88)" },
      { r: 165, color: "rgba(56, 87, 255, 0.85)" },
      { r: 105, color: "rgba(16, 185, 129, 0.75)" },
    ];
    for (const ring of rings) {
      ctx.beginPath();
      ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
      ctx.fillStyle = ring.color;
      ctx.fill();
    }
    ctx.restore();

    const mask = ctx.createRadialGradient(SIZE * 0.58, SIZE * 0.66, 80, SIZE * 0.5, SIZE * 0.55, SIZE * 0.78);
    mask.addColorStop(0, "rgba(11, 11, 13, 0.2)");
    mask.addColorStop(0.65, "rgba(11, 11, 13, 0.9)");
    mask.addColorStop(1, "rgba(11, 11, 13, 0.96)");
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, SIZE, SIZE);
  }
}

function applyFilmGrain(ctx) {
  const imageData = ctx.getImageData(0, 0, SIZE, SIZE);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 28;
    data[i] = Math.max(0, Math.min(255, data[i] + noise));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
  }
  ctx.putImageData(imageData, 0, 0);
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || "").split(/\s+/);
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "…");
  }
  return lines;
}

async function drawCircularAvatar(ctx, { avatarUrl, initials, isCommunity, logoImg }, cx, cy, radius) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 40;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#18181b";
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  if (isCommunity && logoImg) {
    const grad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    grad.addColorStop(0, "rgba(16, 185, 129, 0.55)");
    grad.addColorStop(0.5, "rgba(14, 165, 233, 0.45)");
    grad.addColorStop(1, "rgba(79, 70, 229, 0.55)");
    ctx.fillStyle = grad;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    const iconSize = radius * 1.25;
    const off = document.createElement("canvas");
    off.width = iconSize;
    off.height = iconSize;
    const octx = off.getContext("2d");
    octx.drawImage(logoImg, 0, 0, iconSize, iconSize);
    octx.globalCompositeOperation = "source-in";
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, iconSize, iconSize);
    ctx.drawImage(off, cx - iconSize / 2, cy - iconSize / 2);
  } else {
    const avatarImg = avatarUrl ? await loadImage(avatarUrl, { crossOrigin: true }) : null;
    if (avatarImg) {
      const scale = Math.max((radius * 2) / avatarImg.width, (radius * 2) / avatarImg.height);
      const dw = avatarImg.width * scale;
      const dh = avatarImg.height * scale;
      ctx.drawImage(avatarImg, cx - dw / 2, cy - dh / 2, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      grad.addColorStop(0, "#10b981");
      grad.addColorStop(0.5, "#0d9488");
      grad.addColorStop(1, "#4338ca");
      ctx.fillStyle = grad;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `900 ${Math.round(radius * 0.65)}px ${getFontFamily("display")}`;
      ctx.fillText(initials || "CBH", cx, cy + 4);
    }
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.stroke();
  ctx.restore();
}

function drawCornerBranding(ctx, logoImg) {
  if (logoImg) {
    const size = 84;
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const octx = off.getContext("2d");
    octx.drawImage(logoImg, 0, 0, size, size);
    octx.globalCompositeOperation = "source-in";
    octx.fillStyle = "rgba(255,255,255,0.92)";
    octx.fillRect(0, 0, size, size);
    ctx.drawImage(off, 58, SIZE - 58 - size);
  }

  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.font = `400 34px ${getFontFamily("body")}`;
  ctx.fillText("cbh.onl/wrapped", SIZE - 58, SIZE - 62);
  ctx.restore();
}

export async function renderWrappedSlideToBlob(slide) {
  if (typeof document === "undefined" || !slide) return null;

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback fonts if font loading throws
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");

  drawThemeBackground(ctx, slide.theme);
  applyFilmGrain(ctx);

  const logoImg = await loadImage("/images/logo.png", { crossOrigin: false });

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (slide.theme === "intro") {
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.font = `600 24px ${getFontFamily("body")}`;
    ctx.fillText(slide.eyebrow || `CBH WRAPPED ${slide.year || ""}`, SIZE / 2, 160);

    await drawCircularAvatar(ctx, { ...slide, logoImg }, SIZE / 2, 325, 108);

    ctx.fillStyle = "#ffffff";
    ctx.font = `900 132px ${getFontFamily("display")}`;
    ctx.fillText(slide.yearText || String(slide.year || ""), SIZE / 2, 540);

    ctx.font = `700 46px ${getFontFamily("body")}`;
    ctx.fillText(slide.headline || "CBH Youth Online", SIZE / 2, 650, SIZE - 140);

    ctx.fillStyle = "rgba(255,255,255,0.82)";
    ctx.font = `400 32px ${getFontFamily("body")}`;
    ctx.fillText(slide.subheadline || "", SIZE / 2, 712, SIZE - 140);

    if (slide.badgeText) {
      ctx.fillStyle = "rgba(167, 243, 208, 0.95)";
      ctx.font = `600 28px ${getFontFamily("body")}`;
      ctx.fillText(slide.badgeText, SIZE / 2, 786, SIZE - 160);
    }
  } else if (slide.theme === "messages" || slide.theme === "interactions") {
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `600 22px ${getFontFamily("body")}`;
    ctx.fillText(slide.eyebrow || "", SIZE / 2, 110);

    const stats = slide.stats || [];
    const yPositions = [240, 475, 710];

    stats.slice(0, 3).forEach((item, i) => {
      const y = yPositions[i];
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 106px ${getFontFamily("display")}`;
      ctx.fillText(formatWrappedNumber(item.value), SIZE / 2, y, SIZE - 120);

      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = `500 36px ${getFontFamily("body")}`;
      ctx.fillText(item.label, SIZE / 2, y + 82, SIZE - 140);
    });

    if (slide.footnote) {
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.font = `500 24px ${getFontFamily("body")}`;
      ctx.fillText(slide.footnote, SIZE / 2, 875, SIZE - 140);
    }
  } else if (slide.theme === "top-post") {
    ctx.fillStyle = "rgba(167, 243, 208, 0.92)";
    ctx.font = `600 22px ${getFontFamily("body")}`;
    ctx.fillText(slide.eyebrow || "BÀI VIẾT NHIỀU VIEW NHẤT", SIZE / 2, 130);

    if (slide.post) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 120px ${getFontFamily("display")}`;
      ctx.fillText(formatWrappedNumber(slide.post.views_count), SIZE / 2, 275, SIZE - 140);

      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = `500 34px ${getFontFamily("body")}`;
      ctx.fillText("Lượt xem bài viết nổi bật nhất", SIZE / 2, 370);

      ctx.save();
      drawRoundedRect(ctx, 92, 445, SIZE - 184, 300, 32);
      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.textAlign = "left";
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 35px ${getFontFamily("body")}`;
      const lines = wrapTextLines(ctx, `“${slide.post.title}”`, SIZE - 270, 3);
      lines.forEach((line, idx) => {
        ctx.fillText(line, 138, 522 + idx * 50);
      });

      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.font = `500 25px ${getFontFamily("body")}`;
      const authorLabel = slide.post.author?.profile_name ? `${slide.post.author.profile_name}  •  ` : "";
      ctx.fillText(
        `${authorLabel}${formatExactNumber(slide.post.upvotes_count)} upvote  •  ${formatExactNumber(
          slide.post.comments_count
        )} bình luận`,
        138,
        698
      );
      ctx.restore();

      if (slide.engagedPost && slide.engagedPost.id !== slide.post.id) {
        ctx.fillStyle = "rgba(255,255,255,0.86)";
        ctx.font = `500 24px ${getFontFamily("body")}`;
        ctx.fillText(
          `Sôi nổi nhất (${formatExactNumber(slide.engagedPost.comments_count)} bình luận): ${slide.engagedPost.title}`,
          SIZE / 2,
          835,
          SIZE - 150
        );
      }
    } else {
      const stats = slide.fallbackStats || [];
      const yPositions = [260, 485, 710];
      stats.slice(0, 3).forEach((item, i) => {
        const y = yPositions[i];
        ctx.fillStyle = "#ffffff";
        ctx.font = `900 102px ${getFontFamily("display")}`;
        ctx.fillText(formatWrappedNumber(item.value), SIZE / 2, y);

        ctx.fillStyle = "rgba(255,255,255,0.88)";
        ctx.font = `500 34px ${getFontFamily("body")}`;
        ctx.fillText(item.label, SIZE / 2, y + 78);
      });
    }
  } else if (slide.theme === "rhythm") {
    ctx.fillStyle = "rgba(240, 171, 252, 0.92)";
    ctx.font = `600 22px ${getFontFamily("body")}`;
    ctx.fillText(slide.persona?.tag || slide.eyebrow || "", SIZE / 2, 120);

    ctx.fillStyle = "#ffffff";
    ctx.font = `900 52px ${getFontFamily("display")}`;
    const titleLines = wrapTextLines(ctx, slide.persona?.title || "", SIZE - 140, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, SIZE / 2, 200 + idx * 62);
    });

    if (slide.persona?.subtitle) {
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.font = `400 25px ${getFontFamily("body")}`;
      const subLines = wrapTextLines(ctx, slide.persona.subtitle, SIZE - 180, 2);
      subLines.forEach((line, idx) => {
        ctx.fillText(line, SIZE / 2, 322 + idx * 36);
      });
    }

    const highlights = (slide.highlights || []).slice(0, 4);
    const boxW = 420;
    const boxH = 165;
    const gap = 32;
    const startX = (SIZE - (boxW * 2 + gap)) / 2;
    const startY = 420;

    highlights.forEach((h, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = startX + col * (boxW + gap);
      const by = startY + row * (boxH + gap);

      ctx.save();
      drawRoundedRect(ctx, bx, by, boxW, boxH, 26);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#ffffff";
      ctx.font = `800 38px ${getFontFamily("display")}`;
      ctx.fillText(h.valueText, bx + boxW / 2, by + 64, boxW - 36);

      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = `500 23px ${getFontFamily("body")}`;
      ctx.fillText(h.label, bx + boxW / 2, by + 118, boxW - 36);
    });

    if (slide.partner) {
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.font = `500 25px ${getFontFamily("body")}`;
      ctx.fillText(
        `Cạ cứng chat ${slide.year || ""}: ${slide.partner.profile_name} (${formatExactNumber(
          slide.partner.messages_count
        )} tin)`,
        SIZE / 2,
        865,
        SIZE - 140
      );
    }
  } else if (slide.theme === "summary") {
    // Exact IMG_1716 layout
    await drawCircularAvatar(ctx, { ...slide, logoImg }, SIZE / 2, 305, 195);

    const pair = slide.topPair || [];
    if (pair[0]) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 84px ${getFontFamily("display")}`;
      ctx.fillText(formatWrappedNumber(pair[0].value), SIZE * 0.28, 600, 380);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = `500 34px ${getFontFamily("body")}`;
      ctx.fillText(pair[0].label, SIZE * 0.28, 670, 380);
    }
    if (pair[1]) {
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 84px ${getFontFamily("display")}`;
      ctx.fillText(formatWrappedNumber(pair[1].value), SIZE * 0.72, 600, 380);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = `500 34px ${getFontFamily("body")}`;
      ctx.fillText(pair[1].label, SIZE * 0.72, 670, 380);
    }

    if (slide.bottomStat) {
      const bottomText = `${formatExactNumber(slide.bottomStat.value)} ${slide.bottomStat.unit}`;
      ctx.fillStyle = "#ffffff";
      ctx.font = `900 92px ${getFontFamily("display")}`;
      ctx.fillText(bottomText, SIZE / 2, 795, SIZE - 140);

      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.font = `500 35px ${getFontFamily("body")}`;
      ctx.fillText(slide.bottomStat.label, SIZE / 2, 872, SIZE - 140);
    }
  }

  drawCornerBranding(ctx, logoImg);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}
