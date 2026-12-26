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
  crownGrad.addColorStop(0, '#F5DAA0');
  crownGrad.addColorStop(0.55, '#E2B45A');
  crownGrad.addColorStop(1, '#9E7322');
  ctx.fillStyle = crownGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(247, 239, 228, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Base bar
  drawRoundedRect(ctx, cx - half, cy + h * 0.5, size, 6, 3);
  ctx.fillStyle = '#F0CB7B';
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

    const displayFont = "'Fraunces', Georgia, serif";
    const bodyFont = "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";
    const isId = payload.locale === 'id';

    // 1. Warm espresso wood radial backdrop (#140E0A -> #2A1D14)
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.24, 60, W * 0.5, H * 0.5, W * 0.78);
    bgGrad.addColorStop(0, '#2A1D14');
    bgGrad.addColorStop(0.56, '#1C130D');
    bgGrad.addColorStop(1, '#140E0A');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Warm café pendant & billiard felt glows
    const brassGlow = ctx.createRadialGradient(180, 120, 10, 180, 120, 460);
    brassGlow.addColorStop(0, 'rgba(226, 180, 90, 0.22)');
    brassGlow.addColorStop(1, 'rgba(226, 180, 90, 0)');
    ctx.fillStyle = brassGlow;
    ctx.fillRect(0, 0, W, H);

    const feltGlow = ctx.createRadialGradient(W - 140, H - 140, 10, W - 140, H - 140, 460);
    feltGlow.addColorStop(0, 'rgba(30, 168, 118, 0.18)');
    feltGlow.addColorStop(1, 'rgba(30, 168, 118, 0)');
    ctx.fillStyle = feltGlow;
    ctx.fillRect(0, 0, W, H);

    // 2. Antique brass & billiard emerald rim border
    const borderGrad = ctx.createLinearGradient(0, 0, W, H);
    borderGrad.addColorStop(0, '#F0CB7B');
    borderGrad.addColorStop(0.52, '#E2B45A');
    borderGrad.addColorStop(1, '#1EA876');

    ctx.save();
    ctx.shadowColor = 'rgba(226, 180, 90, 0.28)';
    ctx.shadowBlur = 26;
    drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 42);
    ctx.lineWidth = 4;
    ctx.strokeStyle = borderGrad;
    ctx.stroke();
    ctx.restore();

    drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 34);
    ctx.fillStyle = 'rgba(24, 17, 13, 0.58)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(226, 180, 90, 0.18)';
    ctx.stroke();

    // 3. Header: ArenaVerse wordmark + mode pill
    const logoX = 86;
    const logoY = 88;
    drawRoundedRect(ctx, logoX, logoY, 54, 54, 15);
    const logoGrad = ctx.createLinearGradient(logoX, logoY, logoX + 54, logoY + 54);
    logoGrad.addColorStop(0, '#F0CB7B');
    logoGrad.addColorStop(1, '#B9842C');
    ctx.fillStyle = logoGrad;
    ctx.fill();

    // Geometric "A" glyph
    ctx.fillStyle = '#1A120B';
    ctx.font = `800 32px ${displayFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A', logoX + 27, logoY + 29);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F7EFE4';
    ctx.font = `800 38px ${displayFont}`;
    ctx.fillText('ArenaVerse', logoX + 70, logoY + 29);

    // Mode pill on right
    const modeText = payload.modeLabel.toUpperCase();
    ctx.font = `700 18px ${bodyFont}`;
    const modeW = Math.max(120, ctx.measureText(modeText).width + 44);
    const modeX = W - 86 - modeW;
    drawRoundedRect(ctx, modeX, logoY + 6, modeW, 42, 21);
    ctx.fillStyle = 'rgba(30, 168, 118, 0.18)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(30, 168, 118, 0.55)';
    ctx.stroke();
    ctx.fillStyle = '#7CE0B9';
    ctx.textAlign = 'center';
    ctx.fillText(modeText, modeX + modeW / 2, logoY + 28);

    // 4. Game Title
    ctx.textAlign = 'center';
    ctx.fillStyle = '#C8B7A2';
    ctx.font = `700 21px ${bodyFont}`;
    ctx.fillText(isId ? 'HASIL PERTANDINGAN' : 'MATCH SCORECARD', W / 2, 198);

    ctx.fillStyle = '#F7EFE4';
    ctx.font = `800 58px ${displayFont}`;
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
    winGrad.addColorStop(0, 'rgba(226, 180, 90, 0.22)');
    winGrad.addColorStop(1, 'rgba(158, 115, 34, 0.08)');
    ctx.fillStyle = winGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(226, 180, 90, 0.62)';
    ctx.stroke();

    drawCrown(ctx, W / 2, winBoxY + 46, 54);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F0CB7B';
    ctx.font = `700 18px ${bodyFont}`;
    ctx.fillText(isId ? 'JUARA MATCH' : 'MATCH CHAMPION', W / 2, winBoxY + 90);
    ctx.fillStyle = '#F7EFE4';
    ctx.font = `800 38px ${displayFont}`;
    ctx.fillText(truncateText(ctx, winner.nickname, winBoxW - 60), W / 2, winBoxY + 125);

    // 6. Player badge + rank / score / title
    const meBoxY = 486;
    const meBoxH = 122;
    drawRoundedRect(ctx, 86, meBoxY, W - 172, meBoxH, 24);
    ctx.fillStyle = 'rgba(30, 22, 17, 0.94)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(226, 180, 90, 0.36)';
    ctx.stroke();

    // Left: Rank badge circle
    const rankCx = 152;
    const rankCy = meBoxY + meBoxH / 2;
    ctx.beginPath();
    ctx.arc(rankCx, rankCy, 40, 0, Math.PI * 2);
    ctx.fillStyle = payload.rank === 1 ? '#E2B45A' : payload.rank === 2 ? '#1EA876' : '#33261E';
    ctx.fill();
    ctx.fillStyle = payload.rank <= 2 ? '#140E0A' : '#F7EFE4';
    ctx.font = `800 30px ${displayFont}`;
    ctx.textAlign = 'center';
    ctx.fillText(`#${payload.rank}`, rankCx, rankCy + 2);

    // Center: Player Name + optional title
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F7EFE4';
    ctx.font = `700 32px ${displayFont}`;
    const nameY = payload.playerTitle ? meBoxY + 46 : meBoxY + 62;
    ctx.fillText(truncateText(ctx, payload.playerName, 440), 214, nameY);

    if (payload.playerTitle) {
      const titleText = payload.playerTitle.toUpperCase();
      ctx.font = `700 16px ${bodyFont}`;
      const tw = Math.min(360, ctx.measureText(titleText).width + 26);
      drawRoundedRect(ctx, 214, meBoxY + 70, tw, 30, 15);
      ctx.fillStyle = 'rgba(226, 180, 90, 0.16)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(226, 180, 90, 0.5)';
      ctx.stroke();
      ctx.fillStyle = '#F0CB7B';
      ctx.fillText(truncateText(ctx, titleText, tw - 20), 227, meBoxY + 86);
    }

    // Right: Score + rank ratio
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1EA876';
    ctx.font = `800 40px ${displayFont}`;
    ctx.fillText(`${payload.score.toLocaleString(isId ? 'id-ID' : 'en-US')} PTS`, W - 118, meBoxY + 50);
    ctx.fillStyle = '#C8B7A2';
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
        bg: 'rgba(226, 180, 90, 0.16)',
        border: 'rgba(226, 180, 90, 0.58)',
        badge: '#E2B45A',
        text: '#140E0A',
      },
      2: {
        bg: 'rgba(30, 168, 118, 0.14)',
        border: 'rgba(30, 168, 118, 0.45)',
        badge: '#1EA876',
        text: '#072217',
      },
      3: {
        bg: 'rgba(229, 83, 75, 0.13)',
        border: 'rgba(229, 83, 75, 0.44)',
        badge: '#E5534B',
        text: '#FFF7F2',
      },
    };

    podiumRows.forEach((row, idx) => {
      const y = listTop + idx * (rowH + rowGap);
      const style = rankColors[row.rank] ?? {
        bg: 'rgba(39, 29, 23, 0.88)',
        border: 'rgba(226, 180, 90, 0.18)',
        badge: '#33261E',
        text: '#F7EFE4',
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
      ctx.font = `800 22px ${displayFont}`;
      ctx.textAlign = 'center';
      ctx.fillText(`#${row.rank}`, 132, y + 35);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#F7EFE4';
      ctx.font = `700 26px ${displayFont}`;
      ctx.fillText(truncateText(ctx, row.nickname, 560), 178, y + 36);

      ctx.textAlign = 'right';
      ctx.fillStyle = row.rank === 1 ? '#F0CB7B' : '#E8D8C3';
      ctx.font = `800 26px ${displayFont}`;
      ctx.fillText(row.score.toLocaleString(isId ? 'id-ID' : 'en-US'), W - 114, y + 36);
    });

    // 8. Footer CTA
    ctx.textAlign = 'center';
    ctx.fillStyle = '#E2B45A';
    ctx.font = `800 28px ${displayFont}`;
    ctx.fillText(
      isId ? 'Main bareng di ArenaVerse!' : 'Play together on ArenaVerse!',
      W / 2,
      988,
    );
    ctx.fillStyle = '#8D7A66';
    ctx.font = `600 18px ${bodyFont}`;
    ctx.fillText('Board Game Café & 3D Tables · Instant Web Play', W / 2, 1018);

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
