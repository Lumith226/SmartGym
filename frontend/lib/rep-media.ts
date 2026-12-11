// A small still of each wrong rep, kept by Progress with the AI session (ADR 0036). Illustration only.

export type RepImage = { rep: number; jpegBase64: string };

const WIDTH = 360;
const MAX_BYTES = 45000;
export const MAX_IMAGES = 20;

/** A frame drawn small, with the skeleton on top when its keypoints are known. */
export function drawFrame(video: HTMLVideoElement, target?: HTMLCanvasElement, points?: number[][], pairs?: readonly (readonly [number, number])[], mirrored = false) {
  if (!video.videoWidth) return null;
  const canvas = target ?? document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = Math.round(WIDTH * video.videoHeight / video.videoWidth);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.save();
  if (mirrored) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  if (points?.length && pairs) {
    ctx.strokeStyle = ctx.fillStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    for (const [a, b] of pairs) {
      if (!points[a] || !points[b] || Math.min(points[a][2], points[b][2]) < 0.25) continue;
      ctx.beginPath();
      ctx.moveTo(points[a][0] * canvas.width, points[a][1] * canvas.height);
      ctx.lineTo(points[b][0] * canvas.width, points[b][1] * canvas.height);
      ctx.stroke();
    }
  }
  ctx.restore();
  return canvas;
}

/** Base64 JPEG within the server's size limit, or null when the frame cannot be made small enough. */
export function toJpeg(canvas: HTMLCanvasElement) {
  for (const quality of [0.7, 0.55, 0.4, 0.25]) {
    const base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
    if (base64.length * 0.75 <= MAX_BYTES - 3) return base64;
  }
  return null;
}

/** Frames of an uploaded video file at the given seconds, read off screen. */
export async function framesFromFile(file: Blob, wanted: { rep: number; seconds: number }[]): Promise<RepImage[]> {
  if (!wanted.length) return [];
  const video = document.createElement('video');
  const url = URL.createObjectURL(file);
  const once = (name: string) => new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('video timeout')), 8000);
    video.addEventListener(name, () => { clearTimeout(timer); resolve(); }, { once: true });
  });
  const images: RepImage[] = [];
  try {
    video.muted = true;
    video.preload = 'auto';
    const loaded = once('loadeddata');
    video.src = url;
    await loaded;
    for (const { rep, seconds } of wanted.slice(0, MAX_IMAGES)) {
      const seeked = once('seeked');
      video.currentTime = Math.max(0.01, Math.min(seconds, (video.duration || seconds) - 0.05));
      await seeked;
      const canvas = drawFrame(video);
      const jpegBase64 = canvas && toJpeg(canvas);
      if (jpegBase64) images.push({ rep, jpegBase64 });
    }
  } catch {
    // The result is already saved; a missing picture is not worth an error.
  } finally {
    video.removeAttribute('src');
    URL.revokeObjectURL(url);
  }
  return images;
}

export async function uploadRepImages(logId: string, images: RepImage[], keepalive = false) {
  let failed = 0;
  for (const { rep, jpegBase64 } of images.slice(0, MAX_IMAGES)) {
    try {
      const response = await fetch(`/api/v1/progress/logs/${logId}/rep-images/${rep}`, {
        method: 'PUT', keepalive, cache: 'no-store', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-SmartGym-CSRF': '1' },
        body: JSON.stringify({ jpegBase64 }),
      });
      if (!response.ok) failed++;
    } catch { failed++; }
  }
  return failed;
}
