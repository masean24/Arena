export interface ShareCardPayload {
  gameTitle: string;
  modeLabel: string;
  playerName: string;
  playerTitle?: string;
  rank: number;
  score: number;
  totalPlayers: number;
  podium: Array<{ rank: number; nickname: string; score: number }>;
  locale: 'id' | 'en';
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

function drawCrown(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  const half = size * 0.5;
  const h = size * 0.62;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - half, cy + h * 0.45);
  ctx.lineTo(cx - half * 1.12, cy - h * 0.3);
  ctx.lineTo(cx - half * 0.45, cy + h * 0.05);
  ctx.lineTo(cx, cy - h * 0.58);
  ctx.lineTo(cx + half * 0.45, cy + h * 0.05);
  ctx.lineTo(cx + half * 1.12, cy - h * 0.3);
  ctx.lineTo(cx + half, cy + h * 0.45);
  ctx.closePath();

  const crownGrad = ctx.createLinearGradient(cx, cy - h * 0.6, cx, cy + h * 0.5);
  crownGrad.addColorStop(0, '#ffe27a');
  crownGrad.addColorStop(0.55, '#ff9f1c');
  crownGrad.addColorStop(1, '#d97706');
  ctx.fillStyle = crownGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Base bar
  drawRoundedRect(ctx, cx - half, cy + h * 0.5, size, 6, 3);
  ctx.fillStyle = '#ffbe4d';
  ctx.fill();
  ctx.restore();
}

export async function generateMatchCardBlob(payload: ShareCardPayload): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  try {
    const W = 1080;
    const H = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const displayFont = "'Outfit', system-ui, -apple-system, sans-serif";
    const bodyFont = "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";
    const isId = payload.locale === 'id';

    // 1. Deep midnight radial backdrop (#0a0e17 -> #142038)
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.28, 60, W * 0.5, H * 0.5, W * 0.78);
    bgGrad.addColorStop(0, '#142038');
    bgGrad.addColorStop(0.58, '#0d1424');
    bgGrad.addColorStop(1, '#0a0e17');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle arcade accent glows (zero grid/mesh clutter)
    const amberGlow = ctx.createRadialGradient(140, 120, 10, 140, 120, 420);
    amberGlow.addColorStop(0, 'rgba(255, 159, 28, 0.22)');
    amberGlow.addColorStop(1, 'rgba(255, 159, 28, 0)');
    ctx.fillStyle = amberGlow;
    ctx.fillRect(0, 0, W, H);

    const cyanGlow = ctx.createRadialGradient(W - 140, H - 140, 10, W - 140, H - 140, 460);
    cyanGlow.addColorStop(0, 'rgba(0, 194, 255, 0.20)');
    cyanGlow.addColorStop(1, 'rgba(0, 194, 255, 0)');
    ctx.fillStyle = cyanGlow;
    ctx.fillRect(0, 0, W, H);

    // 2. Glowing amber/cyan rim border
    const borderGrad = ctx.createLinearGradient(0, 0, W, H);
    borderGrad.addColorStop(0, '#ff9f1c');
    borderGrad.addColorStop(0.5, '#00c2ff');
    borderGrad.addColorStop(1, '#10d9a0');

    ctx.save();
    ctx.shadowColor = 'rgba(0, 194, 255, 0.35)';
    ctx.shadowBlur = 28;
    drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 42);
    ctx.lineWidth = 4;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();
    ctx.restore();

    drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 34);
    ctx.fillStyle = 'rgba(15, 22, 38, 0.55)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.stroke();

    // 3. Header: ArenaVerse wordmark + mode pill
    const logoX = 86;
    const logoY = 88;
    drawRoundedRect(ctx, logoX, logoY, 54, 54, 15);
    const logoGrad = ctx.createLinearGradient(logoX, logoY, logoX + 54, logoY + 54);
    logoGrad.addColorStop(0, '#ff9f1c');
    logoGrad.addColorStop(1, '#ff6b00');
    ctx.fillStyle = logoGrad;
    ctx.fill();

    // Geometric "A" glyph
    ctx.fillStyle = '#141008';
    ctx.font = `900 32px ${displayFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A', logoX + 27, logoY + 29);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#f3f6fc';
    ctx.font = `800 38px ${displayFont}`;
    ctx.fillText('ArenaVerse', logoX + 70, logoY + 29);

    // Mode pill on right
    const modeText = payload.modeLabel.toUpperCase();
    ctx.font = `800 20px ${displayFont}`;
    const modeW = Math.max(120, ctx.measureText(modeText).width + 44);
    const modeX = W - 86 - modeW;
    drawRoundedRect(ctx, modeX, logoY + 6, modeW, 42, 21);
    ctx.fillStyle = 'rgba(0, 194, 255, 0.16)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0, 194, 255, 0.5)';
    ctx.stroke();
    ctx.fillStyle = '#6ce2ff';
    ctx.textAlign = 'center';
    ctx.fillText(modeText, modeX + modeW / 2, logoY + 28);

    // 4. Game Title
    ctx.textAlign = 'center';
    ctx.fillStyle = '#98a6c0';
    ctx.font = `700 22px ${bodyFont}`;
    ctx.fillText(isId ? 'HASIL PERTANDINGAN' : 'MATCH SCORECARD', W / 2, 198);

    ctx.fillStyle = '#f3f6fc';
    ctx.font = `900 58px ${displayFont}`;
    ctx.fillText(truncateText(ctx, payload.gameTitle, W - 180), W / 2, 258);

    // 5. Crown + Winner spotlight
    const winner = payload.podium[0] ?? {
      rank: 1,
      nickname: payload.playerName,
      score: payload.score,
    };

    const winBoxX = 86;
    const winBoxY = 310;
    const winBoxW = W - 172;
    const winBoxH = 148;
    drawRoundedRect(ctx, winBoxX, winBoxY, winBoxW, winBoxH, 26);
    const winGrad = ctx.createLinearGradient(winBoxX, winBoxY, winBoxX + winBoxW, winBoxY + winBoxH);
    winGrad.addColorStop(0, 'rgba(255, 159, 28, 0.22)');
    winGrad.addColorStop(1, 'rgba(255, 107, 0, 0.08)');
    ctx.fillStyle = winGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 159, 28, 0.65)';
    ctx.stroke();

    drawCrown(ctx, W / 2, winBoxY + 46, 54);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd27d';
    ctx.font = `800 18px ${displayFont}`;
    ctx.fillText(isId ? 'JUARA MATCH' : 'MATCH CHAMPION', W / 2, winBoxY + 90);
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 38px ${displayFont}`;
    ctx.fillText(truncateText(ctx, winner.nickname, winBoxW - 60), W / 2, winBoxY + 125);

    // 6. Player badge + rank / score / title
    const meBoxY = 486;
    const meBoxH = 122;
    drawRoundedRect(ctx, 86, meBoxY, W - 172, meBoxH, 24);
    ctx.fillStyle = 'rgba(20, 28, 46, 0.92)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0, 194, 255, 0.42)';
    ctx.stroke();

    // Left: Rank badge circle
    const rankCx = 152;
    const rankCy = meBoxY + meBoxH / 2;
    ctx.beginPath();
    ctx.arc(rankCx, rankCy, 40, 0, Math.PI * 2);
    ctx.fillStyle = payload.rank === 1 ? '#ff9f1c' : payload.rank === 2 ? '#00c2ff' : '#22304c';
    ctx.fill();
    ctx.fillStyle = payload.rank <= 2 ? '#0a0e17' : '#f3f6fc';
    ctx.font = `900 30px ${displayFont}`;
    ctx.textAlign = 'center';
    ctx.fillText(`#${payload.rank}`, rankCx, rankCy + 2);

    // Center: Player Name + optional title
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f3f6fc';
    ctx.font = `800 32px ${displayFont}`;
    const nameY = payload.playerTitle ? meBoxY + 46 : meBoxY + 62;
    ctx.fillText(truncateText(ctx, payload.playerName, 440), 214, nameY);

    if (payload.playerTitle) {
      const titleText = payload.playerTitle.toUpperCase();
      ctx.font = `800 17px ${displayFont}`;
      const tw = Math.min(360, ctx.measureText(titleText).width + 26);
      drawRoundedRect(ctx, 214, meBoxY + 70, tw, 30, 15);
      ctx.fillStyle = 'rgba(255, 159, 28, 0.18)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255, 159, 28, 0.55)';
      ctx.stroke();
      ctx.fillStyle = '#ffc970';
      ctx.fillText(truncateText(ctx, titleText, tw - 20), 227, meBoxY + 86);
    }

    // Right: Score + rank ratio
    ctx.textAlign = 'right';
    ctx.fillStyle = '#10d9a0';
    ctx.font = `900 40px ${displayFont}`;
    ctx.fillText(`${payload.score.toLocaleString(isId ? 'id-ID' : 'en-US')} PTS`, W - 118, meBoxY + 50);
    ctx.fillStyle = '#98a6c0';
    ctx.font = `700 20px ${bodyFont}`;
    ctx.fillText(
      isId
        ? `Peringkat ${payload.rank} dari ${payload.totalPlayers}`
        : `Rank ${payload.rank} of ${payload.totalPlayers}`,
      W - 118,
      meBoxY + 88,
    );

    // 7. Top 4 Podium Rows
    const podiumRows = payload.podium.slice(0, 4);
    const listTop = 640;
    const rowH = 68;
    const rowGap = 12;

    const rankColors: Record<number, { bg: string; border: string; badge: string; text: string }> = {
      1: {
        bg: 'rgba(255, 159, 28, 0.15)',
        border: 'rgba(255, 159, 28, 0.6)',
        badge: '#ff9f1c',
        text: '#0a0e17',
      },
      2: {
        bg: 'rgba(0, 194, 255, 0.11)',
        border: 'rgba(0, 194, 255, 0.42)',
        badge: '#00c2ff',
        text: '#0a0e17',
      },
      3: {
        bg: 'rgba(255, 77, 109, 0.11)',
        border: 'rgba(255, 77, 109, 0.42)',
        badge: '#ff4d6d',
        text: '#ffffff',
      },
    };

    podiumRows.forEach((row, idx) => {
      const y = listTop + idx * (rowH + rowGap);
      const style = rankColors[row.rank] ?? {
        bg: 'rgba(26, 36, 58, 0.85)',
        border: 'rgba(255, 255, 255, 0.12)',
        badge: '#2a3a59',
        text: '#f3f6fc',
      };

      drawRoundedRect(ctx, 86, y, W - 172, rowH, 16);
      ctx.fillStyle = style.bg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = style.border;
      ctx.stroke();

      drawRoundedRect(ctx, 106, y + 14, 52, 40, 12);
      ctx.fillStyle = style.badge;
      ctx.fill();
      ctx.fillStyle = style.text;
      ctx.font = `900 22px ${displayFont}`;
      ctx.textAlign = 'center';
      ctx.fillText(`#${row.rank}`, 132, y + 35);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#f3f6fc';
      ctx.font = `700 26px ${displayFont}`;
      ctx.fillText(truncateText(ctx, row.nickname, 560), 178, y + 36);

      ctx.textAlign = 'right';
      ctx.fillStyle = row.rank === 1 ? '#ffd27d' : '#d6e1f5';
      ctx.font = `800 26px ${displayFont}`;
      ctx.fillText(row.score.toLocaleString(isId ? 'id-ID' : 'en-US'), W - 114, y + 36);
    });

    // 8. Footer CTA
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff9f1c';
    ctx.font = `800 28px ${displayFont}`;
    ctx.fillText(
      isId ? 'Main bareng di ArenaVerse!' : 'Play together on ArenaVerse!',
      W / 2,
      988,
    );
    ctx.fillStyle = '#667594';
    ctx.font = `600 18px ${bodyFont}`;
    ctx.fillText('12+ Party, Card, Board & 3D Games · Instant Web Play', W / 2, 1018);

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
    });
  } catch {
    return null;
  }
}

export async function shareOrDownloadMatchCard(
  payload: ShareCardPayload,
): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await generateMatchCardBlob(payload);
  if (!blob) return 'failed';

  const fileName = 'arenaverse-scorecard.png';
  const text =
    payload.locale === 'id'
      ? `Saya peringkat #${payload.rank} di ${payload.gameTitle} (${payload.score} pts)! Main bareng di ArenaVerse!`
      : `I placed #${payload.rank} in ${payload.gameTitle} (${payload.score} pts)! Play together on ArenaVerse!`;

  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof File !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    ) {
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `ArenaVerse — ${payload.gameTitle}`,
          text,
        });
        return 'shared';
      }
    }
  } catch (err) {
    // If user cancelled the share sheet, treat gracefully without forcing an unwanted download.
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'shared';
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return 'downloaded';
  } catch {
    return 'failed';
  }
}
