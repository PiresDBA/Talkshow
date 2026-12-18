import type { GuestProfile, InterviewMessage, VideoFormat } from '../types/talkshow';
import { splitSubtitlesForVideo } from './talkshow';

export interface VideoExportProgress {
  phase: 'audio' | 'rendering' | 'finalizing';
  percent: number;
  label: string;
}

export interface VideoExportResult {
  blob: Blob;
  url: string;
  filename: string;
  durationSec: number;
}

interface RenderInterviewVideoOptions {
  guest: GuestProfile;
  title: string;
  messages: InterviewMessage[];
  format: VideoFormat;
  playbackSpeed?: number;
  canvas?: HTMLCanvasElement | null;
  audioCache: Map<string, string>;
  fetchTtsDataUrl: (msg: InterviewMessage) => Promise<string>;
  onProgress: (progress: VideoExportProgress) => void;
  signal?: AbortSignal;
}

interface DrawStageFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  format: VideoFormat;
  guest: GuestProfile;
  title: string;
  portraitImg: HTMLImageElement | null;
  elapsedSec: number;
  totalDuration: number;
  activeRole: 'host' | 'guest' | 'idle';
  subtitleText: string;
  audienceCue?: string | null;
  freqData: Uint8Array;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function slugifyFilename(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'entrevista'
  );
}

async function dataUrlToArrayBuffer(dataUrl: string): Promise<ArrayBuffer> {
  const res = await fetch(dataUrl);
  return res.arrayBuffer();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function pickSupportedRecorderMime(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function drawStageFrame({
  ctx,
  width,
  height,
  format,
  guest,
  title,
  portraitImg,
  elapsedSec,
  totalDuration,
  activeRole,
  subtitleText,
  audienceCue,
  freqData,
}: DrawStageFrameOptions) {
  const isVertical = format === 'vertical';
  const clampedElapsed = Math.min(totalDuration, Math.max(0, elapsedSec));
  const isHostSpeaking = activeRole === 'host';
  const isGuestSpeaking = activeRole === 'guest';

  // Compute average voice energy (0..1) for voice-reactive spotlight & avatar breathing
  let energySum = 0;
  for (let i = 0; i < Math.min(24, freqData.length); i++) {
    energySum += freqData[i];
  }
  const voiceEnergy = Math.min(1, energySum / (Math.max(1, Math.min(24, freqData.length)) * 180));

  // Background studio velvet gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#161311');
  bgGrad.addColorStop(0.55, '#241D18');
  bgGrad.addColorStop(1, '#110E0D');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Voice-reactive warm spotlight glow
  const spotX = isVertical ? width * 0.5 : width * 0.27;
  const spotY = isVertical ? height * 0.34 : height * 0.48;
  const spotAlpha = isHostSpeaking
    ? 0.22 + voiceEnergy * 0.14
    : isGuestSpeaking
      ? 0.22 + voiceEnergy * 0.16
      : 0.15;
  const spotGrad = ctx.createRadialGradient(spotX, spotY, 30, spotX, spotY, width * 0.56);
  spotGrad.addColorStop(
    0,
    isHostSpeaking ? `rgba(176, 40, 40, ${spotAlpha})` : `rgba(213, 176, 113, ${spotAlpha})`
  );
  spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 0, width, height);

  // Outer editorial hairline frame
  ctx.strokeStyle = 'rgba(214, 188, 140, 0.3)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, width - 44, height - 44);

  // Broadcast "NO AR" studio tag + masthead
  ctx.fillStyle = '#A32020';
  drawRoundedRect(ctx, 48, 46, 78, 28, 4);
  ctx.fill();
  ctx.fillStyle = '#F8F5EF';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NO AR', 87, 65);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#D5B071';
  ctx.font = `600 ${isVertical ? 16 : 15}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('NO SOFÁ DA HISTÓRIA  ·  VIDEOCAST', 140, 65);

  // Episode Title
  ctx.fillStyle = '#F8F5EF';
  ctx.font = `600 ${isVertical ? 33 : 30}px "Fraunces", Georgia, serif`;
  const titleLines = wrapLines(ctx, title || `Entrevista com ${guest.name}`, width - 96, 2);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, 48, 112 + idx * (isVertical ? 40 : 36));
  });

  // Portrait box geometry
  const portraitBox = isVertical
    ? { x: 76, y: 205, w: width - 152, h: 455 }
    : { x: 48, y: 174, w: 424, h: 430 };

  ctx.save();
  drawRoundedRect(ctx, portraitBox.x, portraitBox.y, portraitBox.w, portraitBox.h, 12);
  ctx.clip();

  if (portraitImg) {
    // Subtle Ken Burns + voice-reactive pulse when guest is speaking
    const kenBurns = 1 + (clampedElapsed / Math.max(totalDuration, 1)) * 0.05;
    const voicePulse = isGuestSpeaking ? voiceEnergy * 0.03 : 0;
    const zoom = kenBurns + voicePulse;
    const imgRatio = portraitImg.width / portraitImg.height;
    const boxRatio = portraitBox.w / portraitBox.h;
    let drawW = portraitBox.w * zoom;
    let drawH = portraitBox.h * zoom;
    if (imgRatio > boxRatio) {
      drawW = drawH * imgRatio;
    } else {
      drawH = drawW / imgRatio;
    }
    const offsetX = portraitBox.x + (portraitBox.w - drawW) / 2;
    const offsetY = portraitBox.y + (portraitBox.h - drawH) * 0.24;
    ctx.drawImage(portraitImg, offsetX, offsetY, drawW, drawH);

    // Dim slightly when Host speaks so active speaker contrast is crystal clear
    if (isHostSpeaking) {
      ctx.fillStyle = 'rgba(14, 12, 10, 0.34)';
      ctx.fillRect(portraitBox.x, portraitBox.y, portraitBox.w, portraitBox.h);
    }

    const fade = ctx.createLinearGradient(
      0,
      portraitBox.y + portraitBox.h * 0.56,
      0,
      portraitBox.y + portraitBox.h
    );
    fade.addColorStop(0, 'rgba(18, 15, 13, 0)');
    fade.addColorStop(1, 'rgba(18, 15, 13, 0.88)');
    ctx.fillStyle = fade;
    ctx.fillRect(portraitBox.x, portraitBox.y, portraitBox.w, portraitBox.h);
  } else {
    ctx.fillStyle = guest.archivalTone.bg;
    ctx.fillRect(portraitBox.x, portraitBox.y, portraitBox.w, portraitBox.h);
    const cx = portraitBox.x + portraitBox.w / 2;
    const cy = portraitBox.y + portraitBox.h / 2 - 14;
    const pulseRadius = 86 + (isGuestSpeaking ? voiceEnergy * 14 : 0);
    ctx.strokeStyle = guest.archivalTone.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, pulseRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = guest.archivalTone.ink;
    ctx.font = '600 64px "Fraunces", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(guest.monogram, cx, cy + 22);
    ctx.textAlign = 'left';
  }

  // Guest nameplate inside bottom of portrait
  ctx.fillStyle = '#F8F5EF';
  ctx.font = '600 24px "Fraunces", Georgia, serif';
  ctx.fillText(guest.name, portraitBox.x + 20, portraitBox.y + portraitBox.h - 42);
  ctx.fillStyle = '#E0C79A';
  ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${guest.title} · ${guest.era}`, portraitBox.x + 20, portraitBox.y + portraitBox.h - 18);
  ctx.restore();

  // Voice-reactive border glow on portrait
  ctx.strokeStyle = isGuestSpeaking ? '#E6C27D' : 'rgba(214, 188, 140, 0.32)';
  ctx.lineWidth = isGuestSpeaking ? 3.5 : 1.5;
  drawRoundedRect(ctx, portraitBox.x, portraitBox.y, portraitBox.w, portraitBox.h, 12);
  ctx.stroke();

  // Right / Bottom Stage Panel (Active Speaker + Live Equalizer + Broadcast Subtitles)
  const panel = isVertical
    ? { x: 48, y: 696, w: width - 96, h: 480 }
    : { x: 504, y: 174, w: width - 552, h: 430 };

  // Dual Speaker Indicator Strip
  const pillH = 38;
  const hostPillW = 190;
  ctx.fillStyle = isHostSpeaking ? '#A32020' : 'rgba(248, 245, 239, 0.08)';
  drawRoundedRect(ctx, panel.x, panel.y, hostPillW, pillH, 6);
  ctx.fill();
  ctx.fillStyle = isHostSpeaking ? '#F8F5EF' : '#9B9285';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('APRESENTADOR', panel.x + 16, panel.y + 24);

  const guestPillX = panel.x + hostPillW + 12;
  const guestPillW = Math.min(panel.w - hostPillW - 12, 310);
  ctx.fillStyle = isGuestSpeaking ? '#C8A464' : 'rgba(248, 245, 239, 0.08)';
  drawRoundedRect(ctx, guestPillX, panel.y, guestPillW, pillH, 6);
  ctx.fill();
  ctx.fillStyle = isGuestSpeaking ? '#181614' : '#9B9285';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(guest.name.toUpperCase().slice(0, 26), guestPillX + 16, panel.y + 24);

  // Live audio frequency visualizer bars
  const barCount = isVertical ? 32 : 36;
  const waveY = panel.y + 88;
  const barGap = 6;
  const barW = Math.floor((panel.w - barGap * (barCount - 1)) / barCount);
  for (let b = 0; b < barCount; b++) {
    const rawVal = freqData.length > 0 ? freqData[b % freqData.length] / 255 : 0;
    const barH = Math.max(6, Math.round(rawVal * 56 + (activeRole !== 'idle' ? 7 : 3)));
    ctx.fillStyle = isHostSpeaking ? '#D64545' : '#D5B071';
    drawRoundedRect(
      ctx,
      panel.x + b * (barW + barGap),
      waveY - barH / 2,
      Math.max(4, barW),
      barH,
      3
    );
    ctx.fill();
  }

  // Broadcast Subtitle Box
  const subBoxY = panel.y + 136;
  const subBoxH = panel.h - 146;
  ctx.fillStyle = 'rgba(248, 245, 239, 0.09)';
  drawRoundedRect(ctx, panel.x, subBoxY, panel.w, subBoxH, 10);
  ctx.fill();
  ctx.strokeStyle = isHostSpeaking
    ? 'rgba(214, 69, 69, 0.4)'
    : isGuestSpeaking
      ? 'rgba(213, 176, 113, 0.4)'
      : 'rgba(248, 245, 239, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#F8F5EF';
  ctx.font = `500 ${isVertical ? 30 : 27}px "Plus Jakarta Sans", sans-serif`;
  const subLines = wrapLines(ctx, subtitleText, panel.w - 48, 5);
  const lineHeight = isVertical ? 43 : 39;
  const totalTextH = subLines.length * lineHeight;
  const startTextY = subBoxY + Math.max(44, (subBoxH - totalTextH) / 2 + 24);
  subLines.forEach((line, idx) => {
    ctx.fillText(line, panel.x + 24, startTextY + idx * lineHeight);
  });

  if (isGuestSpeaking && audienceCue) {
    ctx.fillStyle = '#D5B071';
    ctx.font = 'italic 500 16px "Fraunces", Georgia, serif';
    ctx.fillText(`Plateia: ${audienceCue}`, panel.x + 24, subBoxY + subBoxH - 22);
  }

  // Bottom Progress Bar & Clock
  const barY = height - 54;
  const barX = 48;
  const barWidth = width - 170;
  ctx.fillStyle = 'rgba(248, 245, 239, 0.18)';
  drawRoundedRect(ctx, barX, barY, barWidth, 6, 3);
  ctx.fill();

  const progressFrac = Math.min(1, clampedElapsed / Math.max(totalDuration, 0.1));
  ctx.fillStyle = '#A32020';
  drawRoundedRect(ctx, barX, barY, Math.max(8, barWidth * progressFrac), 6, 3);
  ctx.fill();

  ctx.fillStyle = '#DCD4C8';
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${formatClock(clampedElapsed)} / ${formatClock(totalDuration)}`,
    width - 48,
    barY + 7
  );
  ctx.textAlign = 'left';
}

/**
 * Renders an immediate visual preview frame onto the modal canvas so users see
 * the exact videocast layout before starting video recording.
 */
export async function drawVideoPreviewFrame(
  canvas: HTMLCanvasElement,
  options: {
    guest: GuestProfile;
    title: string;
    messages: InterviewMessage[];
    format: VideoFormat;
  }
): Promise<void> {
  const { guest, title, messages, format } = options;
  const width = format === 'vertical' ? 720 : 1280;
  const height = format === 'vertical' ? 1280 : 720;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const portraitImg = guest.portraitUrl ? await loadImage(guest.portraitUrl) : null;
  const sampleMsg =
    messages.find((m) => m.role === 'guest' && m.text.trim()) ??
    messages.find((m) => m.text.trim());
  const previewChunks = sampleMsg
    ? splitSubtitlesForVideo(sampleMsg.text, format === 'vertical' ? 68 : 94)
    : [`“${guest.mainTheme}”`];

  // Decorative preview waveform bars
  const mockFreq = new Uint8Array(64);
  for (let i = 0; i < mockFreq.length; i++) {
    mockFreq[i] = Math.round(70 + Math.sin(i * 0.55) * 55 + Math.cos(i * 0.25) * 45);
  }

  drawStageFrame({
    ctx,
    width,
    height,
    format,
    guest,
    title,
    portraitImg,
    elapsedSec: 6,
    totalDuration: 30,
    activeRole: sampleMsg?.role === 'host' ? 'host' : 'guest',
    subtitleText: previewChunks[0] || guest.mainTheme,
    audienceCue: sampleMsg?.audienceCue,
    freqData: mockFreq,
  });
}

export async function renderInterviewVideo({
  guest,
  title,
  messages,
  format,
  playbackSpeed = 1.15,
  canvas: providedCanvas,
  audioCache,
  fetchTtsDataUrl,
  onProgress,
  signal,
}: RenderInterviewVideoOptions): Promise<VideoExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Este navegador não suporta gravação de vídeo (MediaRecorder).');
  }

  const validMessages = messages.filter((m) => m.text.trim().length > 0);
  if (validMessages.length === 0) {
    throw new Error('Não há falas na entrevista para transformar em vídeo.');
  }

  const safeSpeed = Math.min(1.5, Math.max(0.85, playbackSpeed || 1.15));

  // Initialize & unlock AudioContext immediately inside the click gesture before any async awaits
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }

  try {
    // Step 1: Synthesize all missing audio turns sequentially
    const dataUrls: string[] = [];
    for (let i = 0; i < validMessages.length; i++) {
      if (signal?.aborted) throw new Error('Exportação cancelada.');
      const msg = validMessages[i];
      onProgress({
        phase: 'audio',
        percent: Math.round(((i + 0.2) / validMessages.length) * 45),
        label: `Sintetizando voz ${i + 1} de ${validMessages.length} (${
          msg.role === 'host' ? 'Apresentador' : guest.shortName
        })…`,
      });

      const cached = audioCache.get(msg.id);
      if (cached) {
        dataUrls.push(cached);
      } else {
        const fresh = await fetchTtsDataUrl(msg);
        audioCache.set(msg.id, fresh);
        dataUrls.push(fresh);
      }
    }

    if (signal?.aborted) throw new Error('Exportação cancelada.');

    if (audioCtx.state === 'suspended') {
      await audioCtx.resume().catch(() => {});
    }

    onProgress({
      phase: 'audio',
      percent: 48,
      label: 'Preparando estúdio de vídeo e sincronizando legendas…',
    });

    const buffers: AudioBuffer[] = [];
    for (const url of dataUrls) {
      const ab = await dataUrlToArrayBuffer(url);
      const decoded = await audioCtx.decodeAudioData(ab.slice(0));
      buffers.push(decoded);
    }

    const portraitImg = guest.portraitUrl ? await loadImage(guest.portraitUrl) : null;

    const introDur = 0.5;
    const gapDur = 0.28;
    const outroDur = 0.6;
    const maxCharsPerSub = format === 'vertical' ? 68 : 94;

    interface ScheduledTurn {
      msg: InterviewMessage;
      buffer: AudioBuffer;
      startSec: number;
      endSec: number;
      chunks: string[];
    }

    const timeline: ScheduledTurn[] = [];
    let cursor = introDur;
    for (let i = 0; i < validMessages.length; i++) {
      const dur = buffers[i].duration / safeSpeed;
      timeline.push({
        msg: validMessages[i],
        buffer: buffers[i],
        startSec: cursor,
        endSec: cursor + dur,
        chunks: splitSubtitlesForVideo(validMessages[i].text, maxCharsPerSub),
      });
      cursor += dur + gapDur;
    }
    const totalDuration = cursor + outroDur;

    const width = format === 'vertical' ? 720 : 1280;
    const height = format === 'vertical' ? 1280 : 720;
    const canvas = providedCanvas ?? document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Não foi possível inicializar o canvas de vídeo.');

    const destination = audioCtx.createMediaStreamDestination();
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.76;
    analyser.connect(destination);

    const videoStream = canvas.captureStream(30);
    const combinedStream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...destination.stream.getAudioTracks(),
    ]);

    const mimeType = pickSupportedRecorderMime();
    const recorder = mimeType
      ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 2_800_000 })
      : new MediaRecorder(combinedStream);

    const recordedChunks: Blob[] = [];
    recorder.ondataavailable = (evt) => {
      if (evt.data && evt.data.size > 0) {
        recordedChunks.push(evt.data);
      }
    };

    const recorderStopped = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        resolve(new Blob(recordedChunks, { type: mimeType || 'video/webm' }));
      };
      recorder.onerror = () => reject(new Error('Erro durante a gravação do vídeo.'));
    });

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const activeSources: AudioBufferSourceNode[] = [];

    const audioStartCtxTime = audioCtx.currentTime + 0.1;
    for (const item of timeline) {
      const src = audioCtx.createBufferSource();
      src.buffer = item.buffer;
      src.playbackRate.value = safeSpeed;
      src.connect(analyser);
      src.start(audioStartCtxTime + item.startSec);
      activeSources.push(src);
    }

    recorder.start(250);
    const wallStartMs = performance.now() + 100;

    await new Promise<void>((resolve, reject) => {
      let rafId = 0;
      let timerId = 0;
      let finished = false;

      const cleanup = () => {
        finished = true;
        cancelAnimationFrame(rafId);
        window.clearInterval(timerId);
        signal?.removeEventListener('abort', onAbort);
      };

      const onAbort = () => {
        cleanup();
        activeSources.forEach((s) => {
          try {
            s.stop();
          } catch {
            // ignore
          }
        });
        if (recorder.state !== 'inactive') recorder.stop();
        reject(new Error('Exportação cancelada pelo usuário.'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      const renderTick = () => {
        if (finished) return;
        const audioElapsed = audioCtx.currentTime - audioStartCtxTime;
        const wallElapsed = (performance.now() - wallStartMs) / 1000;
        const elapsed = Math.max(audioElapsed, wallElapsed);
        const clamped = Math.min(totalDuration, Math.max(0, elapsed));
        const activeTurn = timeline.find(
          (t) => clamped >= t.startSec && clamped <= t.endSec + 0.15
        );

        analyser.getByteFrequencyData(freqData);
        // Synthesize gentle reactive movement if browser has no audio hardware analyser output
        let hasSignal = false;
        for (let i = 0; i < 16; i++) {
          if (freqData[i] > 4) {
            hasSignal = true;
            break;
          }
        }
        if (!hasSignal && activeTurn) {
          for (let i = 0; i < freqData.length; i++) {
            freqData[i] = Math.round(
              58 + Math.sin(clamped * 11 + i * 0.48) * 44 + Math.cos(clamped * 6.5 - i * 0.22) * 32
            );
          }
        }

        let subtitleText = `“${guest.mainTheme}”`;
        if (activeTurn && activeTurn.chunks.length > 0) {
          const turnDur = Math.max(0.1, activeTurn.endSec - activeTurn.startSec);
          const turnProgress = Math.min(
            0.999,
            Math.max(0, (clamped - activeTurn.startSec) / turnDur)
          );
          const chunkIdx = Math.floor(turnProgress * activeTurn.chunks.length);
          subtitleText = activeTurn.chunks[chunkIdx] || activeTurn.chunks[0];
        }

        drawStageFrame({
          ctx,
          width,
          height,
          format,
          guest,
          title,
          portraitImg,
          elapsedSec: clamped,
          totalDuration,
          activeRole: activeTurn ? activeTurn.msg.role : 'idle',
          subtitleText,
          audienceCue: activeTurn?.msg.audienceCue,
          freqData,
        });

        const renderPct = Math.min(
          98,
          50 + Math.round((Math.max(0, elapsed) / Math.max(totalDuration, 0.1)) * 48)
        );
        onProgress({
          phase: 'rendering',
          percent: renderPct,
          label: `Gravando videocast com vozes e legendas (${formatClock(elapsed)} / ${formatClock(
            totalDuration
          )})…`,
        });

        if (elapsed >= totalDuration) {
          cleanup();
          resolve();
        }
      };

      const rafLoop = () => {
        if (finished) return;
        renderTick();
        if (!finished) {
          rafId = requestAnimationFrame(rafLoop);
        }
      };

      // Keep frames advancing even when tab/rAF is throttled
      timerId = window.setInterval(renderTick, 120);
      rafId = requestAnimationFrame(rafLoop);
    });

    onProgress({
      phase: 'finalizing',
      percent: 99,
      label: 'Finalizando arquivo de vídeo para download…',
    });

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }

    const blob = await recorderStopped;
    const url = URL.createObjectURL(blob);
    const filename = `no-sofa-da-historia-${slugifyFilename(guest.name)}-${format}.webm`;

    onProgress({
      phase: 'finalizing',
      percent: 100,
      label: 'Videocast pronto para assistir e baixar!',
    });

    return {
      blob,
      url,
      filename,
      durationSec: Math.round(totalDuration),
    };
  } finally {
    await audioCtx.close().catch(() => {});
  }
}
