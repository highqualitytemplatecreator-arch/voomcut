import {useEffect, useRef, useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Film,
  HardDrive,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Loader2,
  Plus,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {ArrayBufferTarget, Muxer} from 'mp4-muxer';
import type {
  AspectRatio,
  CanvasFrameSettings,
  CreatorProfile,
  ExportBitrateMbps,
  ExportFormat,
  ExportFps,
  ExportResolution,
  MediaAsset,
  TimelineClip,
  TrackAudioSettings,
  TrackId,
  WatermarkMode,
} from '../types/editor';
import {
  proAudioEngine,
  renderOfflineProjectAudioMix,
} from '../utils/audioEngine';
import {
  type LoadedMediaEntry,
  renderFrameToCanvas,
} from '../utils/canvasRenderer';
import {encodeAnimatedGif} from '../utils/gifEncoder';
import {triggerExportSuccessHaptic} from '../utils/haptics';
import {
  hasNativeVideoExporter,
  runNativeVideoExport,
  saveAndShareExport,
} from '../utils/nativeExport';
import {resolveFullResolutionMediaCache} from '../utils/proxyEngine';
import {
  clampExportFps,
  estimateExportSizeMb,
  evaluateSpeedRampRate,
  formatTimecode,
  getCanvasDimensions,
  getProjectDuration,
  getRecommendedBitrateMbps,
  getSpeedRampedSourceOffset,
} from '../utils/timecode';
import {
  drawVoomcutCornerWatermark,
  getWatermarkLabel,
  hasCornerWatermark,
  hasEndingOutro,
  renderVoomcutOutroFrame,
  VOOMCUT_OUTRO_DURATION,
} from '../utils/watermark';
import {getShareRowSocialTargets} from '../utils/socialLinks';
import {SocialPlatformIcon} from './SocialLinkBadges';

interface ExportModalProps {
  projectName: string;
  aspectRatio: AspectRatio;
  resolution: ExportResolution;
  fps: ExportFps;
  initialFormat?: ExportFormat;
  aiUltraHd?: boolean;
  bitrateMbps?: ExportBitrateMbps;
  watermarkMode?: WatermarkMode;
  clips: TimelineClip[];
  mediaLibrary?: MediaAsset[];
  playhead: number;
  canvasFrame?: CanvasFrameSettings;
  trackSettings?: Partial<Record<TrackId, TrackAudioSettings>>;
  mediaCache: Map<string, LoadedMediaEntry>;
  creatorProfile?: CreatorProfile;
  onOpenManageAccounts?: () => void;
  onChangeConfig: (
    resolution: ExportResolution,
    fps: ExportFps,
    extra?: {bitrateMbps?: ExportBitrateMbps; aiUltraHd?: boolean}
  ) => void;
  onChangeWatermarkMode?: (mode: WatermarkMode) => void;
  onOpenPostTemplate?: () => void;
  onExportComplete?: (format: ExportFormat | 'png') => void;
  onClose: () => void;
}

function pickSupportedVideoMime(hasAudioTrack: boolean): {
  mimeType: string | undefined;
  ext: 'mp4' | 'webm';
} {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return {mimeType: undefined, ext: 'webm'};
  }
  const candidates: {mimeType: string; ext: 'mp4' | 'webm'}[] = hasAudioTrack
    ? [
        {mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4'},
        {mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm'},
        {mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm'},
        {mimeType: 'video/mp4', ext: 'mp4'},
        {mimeType: 'video/webm', ext: 'webm'},
      ]
    : [
        {mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4'},
        {mimeType: 'video/mp4', ext: 'mp4'},
        {mimeType: 'video/webm;codecs=vp9', ext: 'webm'},
        {mimeType: 'video/webm;codecs=vp8', ext: 'webm'},
        {mimeType: 'video/webm', ext: 'webm'},
      ];
  for (const c of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    } catch {
      // Ignore malformed probe
    }
  }
  return {mimeType: undefined, ext: 'webm'};
}

async function probeWebCodecsMp4Support(
  width: number,
  height: number,
  fps: number,
  bitrate: number,
  needsAudio: boolean
): Promise<{
  supported: boolean;
  videoCodec: string;
  audioCodec?: 'aac' | 'opus';
  audioCodecString?: string;
}> {
  if (
    typeof VideoEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined'
  ) {
    return {supported: false, videoCodec: ''};
  }

  const videoCandidates = [
    'avc1.64002a',
    'avc1.640028',
    'avc1.4d002a',
    'avc1.42001f',
    'avc1.42E01E',
  ];
  let matchedVideoCodec = '';
  for (const codec of videoCandidates) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (res.supported) {
        matchedVideoCodec = codec;
        break;
      }
    } catch {
      // Try next profile
    }
  }
  if (!matchedVideoCodec) {
    return {supported: false, videoCodec: ''};
  }

  if (!needsAudio) {
    return {supported: true, videoCodec: matchedVideoCodec};
  }

  if (
    typeof AudioEncoder === 'undefined' ||
    typeof AudioData === 'undefined'
  ) {
    return {supported: false, videoCodec: matchedVideoCodec};
  }

  const audioOptions: {
    muxerCodec: 'aac' | 'opus';
    webCodecsString: string;
  }[] = [
    {muxerCodec: 'aac', webCodecsString: 'mp4a.40.2'},
    {muxerCodec: 'opus', webCodecsString: 'opus'},
  ];

  for (const opt of audioOptions) {
    try {
      const res = await AudioEncoder.isConfigSupported({
        codec: opt.webCodecsString,
        sampleRate: 48000,
        numberOfChannels: 2,
        bitrate: 128_000,
      });
      if (res.supported) {
        return {
          supported: true,
          videoCodec: matchedVideoCodec,
          audioCodec: opt.muxerCodec,
          audioCodecString: opt.webCodecsString,
        };
      }
    } catch {
      // Try next
    }
  }

  return {supported: false, videoCodec: matchedVideoCodec};
}

export function ExportModal({
  projectName,
  aspectRatio,
  resolution,
  fps,
  initialFormat = 'video',
  aiUltraHd = false,
  bitrateMbps = 10,
  watermarkMode = 'outro',
  clips,
  mediaLibrary = [],
  playhead,
  canvasFrame,
  trackSettings,
  mediaCache,
  creatorProfile,
  onOpenManageAccounts,
  onChangeConfig,
  onChangeWatermarkMode,
  onOpenPostTemplate,
  onExportComplete,
  onClose,
}: ExportModalProps) {
  const [exportFormat, setExportFormat] = useState<'video' | 'gif'>(initialFormat);
  const [gifQuality, setGifQuality] = useState<'360p' | '480p'>('360p');
  const [gifFps, setGifFps] = useState<12 | 15 | 24>(15);
  const [activeWatermarkMode, setActiveWatermarkMode] =
    useState<WatermarkMode>(watermarkMode);
  const lastActiveWatermarkRef = useRef<Exclude<WatermarkMode, 'none'>>(
    watermarkMode !== 'none' ? watermarkMode : 'outro'
  );
  const [previewCardTab, setPreviewCardTab] = useState<'frame' | 'ending'>('frame');
  const endingPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [renderMeta, setRenderMeta] = useState<{
    frame: number;
    totalFrames: number;
    etaSec: number | null;
  } | null>(null);
  const [customFpsInput, setCustomFpsInput] = useState<string>(String(fps));
  const [showCustomFpsInput, setShowCustomFpsInput] = useState<boolean>(
    ![24, 25, 30, 48, 50, 60].includes(fps)
  );
  const [stageLabel, setStageLabel] = useState('Preparing export...');
  const [engineBadge, setEngineBadge] = useState<string>('Checking engine...');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [previewThumbDataUrl, setPreviewThumbDataUrl] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const lastExportRef = useRef<{blob: Blob; filename: string} | null>(null);

  useEffect(() => {
    setCustomFpsInput(String(fps));
    if (![24, 25, 30, 48, 50, 60].includes(fps)) {
      setShowCustomFpsInput(true);
    }
  }, [fps]);

  useEffect(() => {
    setActiveWatermarkMode(watermarkMode);
    if (watermarkMode !== 'none') {
      lastActiveWatermarkRef.current = watermarkMode;
    }
  }, [watermarkMode]);

  const updateWatermark = (next: WatermarkMode) => {
    setActiveWatermarkMode(next);
    if (next !== 'none') {
      lastActiveWatermarkRef.current = next;
    } else if (previewCardTab === 'ending') {
      setPreviewCardTab('frame');
    }
    onChangeWatermarkMode?.(next);
  };

  const safeFps = clampExportFps(fps);
  const rawDims = getCanvasDimensions(aspectRatio, resolution);
  // H.264 / MP4 requires even width & height
  const dims = {
    width: Math.max(16, Math.floor(rawDims.width / 2) * 2),
    height: Math.max(16, Math.floor(rawDims.height / 2) * 2),
  };
  const gifMaxEdge = gifQuality === '480p' ? 480 : 360;
  const gifScale = Math.min(1, gifMaxEdge / Math.max(dims.width, dims.height));
  const gifDims = {
    width: Math.max(16, Math.floor((dims.width * gifScale) / 2) * 2),
    height: Math.max(16, Math.floor((dims.height * gifScale) / 2) * 2),
  };
  const totalDuration = Math.max(1, getProjectDuration(clips));
  const outroEnabled = hasEndingOutro(activeWatermarkMode) && clips.length > 0;
  const outroSeconds = outroEnabled ? VOOMCUT_OUTRO_DURATION : 0;
  const exportDuration = totalDuration + outroSeconds;
  const expectedTotalFrames = Math.max(1, Math.ceil(exportDuration * safeFps));
  const recommendedBitrate = getRecommendedBitrateMbps(resolution, safeFps);
  const safeBaseName =
    projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'voomcut_export';

  const anyAudibleClips = clips.some(
    (c) => (c.type === 'video' || c.type === 'audio') && !c.muted && c.volume > 0
  );

  const estimatedSizeLabel = `~${estimateExportSizeMb({
    durationSec: totalDuration,
    format: exportFormat,
    resolution,
    fps,
    bitrateMbps,
    aiUltraHd,
    watermarkMode: activeWatermarkMode,
    gifQuality,
    gifFps,
  }).toFixed(1)} MB`;

  useEffect(() => {
    try {
      const maxEdge = 480;
      const scale = Math.min(1, maxEdge / Math.max(dims.width, dims.height));
      const pw = Math.max(16, Math.round(dims.width * scale));
      const ph = Math.max(16, Math.round(dims.height * scale));
      const previewCanvas = document.createElement('canvas');
      previewCanvas.width = pw;
      previewCanvas.height = ph;
      const ctx = previewCanvas.getContext('2d');
      if (!ctx) return;
      renderFrameToCanvas(ctx, pw, ph, clips, playhead, mediaCache, {
        showSafeZones: false,
        aspectRatio,
        selectedClipId: null,
        canvasFrame,
        preferProxy: false,
      });
      setPreviewThumbDataUrl(previewCanvas.toDataURL('image/jpeg', 0.88));
    } catch {
      const fallbackAsset = mediaLibrary.find(
        (m) => m.thumbnailUrl || m.presetUrl
      );
      if (fallbackAsset) {
        setPreviewThumbDataUrl(
          fallbackAsset.thumbnailUrl || fallbackAsset.presetUrl || null
        );
      }
    }
  }, [aspectRatio, canvasFrame, clips, dims.height, dims.width, mediaCache, mediaLibrary, playhead]);

  useEffect(() => {
    if (previewCardTab !== 'ending' || !hasEndingOutro(activeWatermarkMode)) return;
    const canvas = endingPreviewCanvasRef.current;
    if (!canvas) return;
    const maxEdge = 360;
    const scale = Math.min(1, maxEdge / Math.max(dims.width, dims.height));
    canvas.width = Math.max(64, Math.round(dims.width * scale));
    canvas.height = Math.max(64, Math.round(dims.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startMs = performance.now();
    const renderLoop = (now: number) => {
      const elapsedSec = ((now - startMs) / 1000) % VOOMCUT_OUTRO_DURATION;
      renderVoomcutOutroFrame(ctx, canvas.width, canvas.height, elapsedSec);
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [previewCardTab, activeWatermarkMode, dims.width, dims.height]);

  useEffect(() => {
    let active = true;
    const detect = async () => {
      if (hasNativeVideoExporter()) {
        if (active) setEngineBadge('Native Hardware MP4');
        return;
      }
      const bitrate = Math.max(2_000_000, bitrateMbps * 1_000_000);
      const probe = await probeWebCodecsMp4Support(
        dims.width,
        dims.height,
        fps,
        bitrate,
        anyAudibleClips
      );
      if (!active) return;
      if (probe.supported) {
        setEngineBadge(
          Capacitor.isNativePlatform()
            ? 'Mobile WebCodecs MP4'
            : 'WebCodecs H.264 MP4'
        );
      } else {
        setEngineBadge('Browser Stream Export');
      }
    };
    void detect();
    return () => {
      active = false;
    };
  }, [dims.width, dims.height, fps, bitrateMbps, anyAudibleClips]);

  const handleExportPng = async () => {
    setStatusMessage(null);
    setErrorMessage(null);
    let cleanupCache: (() => void) | null = null;
    try {
      const {exportCache, cleanup} = await resolveFullResolutionMediaCache(
        mediaLibrary,
        mediaCache
      );
      cleanupCache = cleanup;
      const offscreen = document.createElement('canvas');
      offscreen.width = dims.width;
      offscreen.height = dims.height;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        setErrorMessage('Canvas 2D context is unavailable for PNG export.');
        return;
      }

      if (playhead > totalDuration && outroEnabled) {
        renderVoomcutOutroFrame(ctx, dims.width, dims.height, playhead - totalDuration);
      } else {
        if (aiUltraHd) {
          ctx.save();
          ctx.filter = 'contrast(1.06) saturate(1.05) brightness(1.01)';
        }
        renderFrameToCanvas(ctx, dims.width, dims.height, clips, playhead, exportCache, {
          showSafeZones: false,
          aspectRatio,
          selectedClipId: null,
          canvasFrame,
          preferProxy: false,
        });
        if (aiUltraHd) {
          ctx.restore();
        }
        drawVoomcutCornerWatermark(ctx, dims.width, dims.height, activeWatermarkMode);
      }

      await new Promise<void>((resolve, reject) => {
        try {
          offscreen.toBlob((blob) => {
            if (!blob) {
              reject(new Error('Unable to encode PNG frame (media may be cross-origin restricted).'));
              return;
            }
            void saveAndShareExport(blob, `${safeBaseName}_frame.png`)
              .then((mode) => {
                triggerExportSuccessHaptic();
                onExportComplete?.('png');
                setStatusMessage(
                  mode === 'shared'
                    ? `Saved full-res PNG & opened share sheet (${dims.width}×${dims.height}).`
                    : `Saved full-res ${dims.width}×${dims.height} PNG frame.`
                );
                resolve();
              })
              .catch(reject);
          }, 'image/png');
        } catch (err) {
          reject(err);
        }
      });
    } catch {
      setErrorMessage(
        'Unable to save this frame right now. Please check permissions and try again.'
      );
    } finally {
      cleanupCache?.();
    }
  };

  const runWebCodecsMp4Export = async (
    exportCache: Map<string, LoadedMediaEntry>,
    videoCodec: string,
    audioCodec: 'aac' | 'opus' | undefined,
    audioCodecString: string | undefined,
    bitrate: number
  ): Promise<Blob | null> => {
    setStageLabel('Mixing full-res audio & encoding H.264 MP4...');

    const mediaUrls = new Map<string, string>();
    exportCache.forEach((entry, id) => {
      if (entry.url) mediaUrls.set(id, entry.url);
    });

    const mixedAudio = audioCodec
      ? await renderOfflineProjectAudioMix(
          clips,
          totalDuration,
          trackSettings,
          mediaUrls,
          48000
        )
      : null;

    const audioSampleRate = mixedAudio?.sampleRate || 48000;
    const audioChannels = Math.min(2, Math.max(1, mixedAudio?.numberOfChannels || 2));

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width: dims.width,
        height: dims.height,
      },
      ...(mixedAudio && audioCodec
        ? {
            audio: {
              codec: audioCodec,
              numberOfChannels: audioChannels,
              sampleRate: audioSampleRate,
            },
          }
        : {}),
      fastStart: 'in-memory',
    });

    let encodeError: Error | null = null;

    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });

    videoEncoder.configure({
      codec: videoCodec,
      width: dims.width,
      height: dims.height,
      bitrate,
      framerate: fps,
    });

    let audioEncoder: AudioEncoder | null = null;
    if (mixedAudio && audioCodec && audioCodecString) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          muxer.addAudioChunk(chunk, meta);
        },
        error: (err) => {
          encodeError = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure({
        codec: audioCodecString,
        sampleRate: audioSampleRate,
        numberOfChannels: audioChannels,
        bitrate: 128_000,
      });

      const ch0 = mixedAudio.getChannelData(0);
      const ch1 =
        audioChannels > 1 && mixedAudio.numberOfChannels > 1
          ? mixedAudio.getChannelData(1)
          : ch0;
      const chunkFrames = 4096;
      for (let offset = 0; offset < mixedAudio.length; offset += chunkFrames) {
        if (cancelRef.current || encodeError) break;
        const frames = Math.min(chunkFrames, mixedAudio.length - offset);
        const planar = new Float32Array(frames * audioChannels);
        planar.set(ch0.subarray(offset, offset + frames), 0);
        if (audioChannels > 1) {
          planar.set(ch1.subarray(offset, offset + frames), frames);
        }
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: audioSampleRate,
          numberOfFrames: frames,
          numberOfChannels: audioChannels,
          timestamp: Math.round((offset / audioSampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }
      await audioEncoder.flush();
      audioEncoder.close();
    }

    const offscreen = document.createElement('canvas');
    offscreen.width = dims.width;
    offscreen.height = dims.height;
    const ctx = offscreen.getContext('2d');
    if (!ctx) {
      videoEncoder.close();
      return null;
    }

    const totalFrames = Math.max(1, Math.ceil(exportDuration * safeFps));
    const frameDurUs = Math.round((1 / safeFps) * 1_000_000);
    const encodeStartMs = performance.now();

    for (let i = 0; i < totalFrames; i++) {
      if (cancelRef.current || encodeError) break;
      const t = Math.min(exportDuration, i / safeFps);
      const isOutroFrame = outroEnabled && t > totalDuration;

      if (!isOutroFrame) {
        // Seek full-resolution videos deterministically for this frame
        const seekPromises: Promise<void>[] = [];
        for (const clip of clips) {
          if (
            clip.type === 'video' &&
            clip.mediaId &&
            t >= clip.startTime &&
            t <= clip.startTime + clip.duration
          ) {
            const entry = exportCache.get(clip.mediaId);
            const video = entry?.video;
            if (!video) continue;

            const localT = Math.max(0, t - clip.startTime);
            const elapsedInClip = getSpeedRampedSourceOffset(clip, localT);
            const totalSpanInClip = getSpeedRampedSourceOffset(clip, clip.duration);
            const rawTarget = clip.reversed
              ? clip.sourceStart + totalSpanInClip - elapsedInClip
              : clip.sourceStart + elapsedInClip;
            const targetTime = Math.min(
              Math.max(0, (video.duration || clip.sourceDuration) - 0.01),
              Math.max(0, rawTarget)
            );

            if (Math.abs(video.currentTime - targetTime) > 0.012) {
              seekPromises.push(
                new Promise<void>((res) => {
                  const onSeeked = () => {
                    video.removeEventListener('seeked', onSeeked);
                    res();
                  };
                  video.addEventListener('seeked', onSeeked);
                  video.currentTime = targetTime;
                  setTimeout(() => {
                    video.removeEventListener('seeked', onSeeked);
                    res();
                  }, 85);
                })
              );
            }
          }
        }
        if (seekPromises.length > 0) {
          await Promise.all(seekPromises);
        }

        if (aiUltraHd) {
          ctx.save();
          ctx.filter = 'contrast(1.06) saturate(1.05) brightness(1.01)';
        }
        renderFrameToCanvas(ctx, dims.width, dims.height, clips, t, exportCache, {
          showSafeZones: false,
          aspectRatio,
          selectedClipId: null,
          canvasFrame,
          preferProxy: false,
        });
        if (aiUltraHd) {
          ctx.restore();
        }
        drawVoomcutCornerWatermark(ctx, dims.width, dims.height, activeWatermarkMode);
      } else {
        renderVoomcutOutroFrame(ctx, dims.width, dims.height, t - totalDuration);
      }

      const vFrame = new VideoFrame(offscreen, {
        timestamp: Math.round((i / safeFps) * 1_000_000),
        duration: frameDurUs,
      });
      videoEncoder.encode(vFrame, {
        keyFrame: i % Math.max(12, Math.round(safeFps * 2)) === 0,
      });
      vFrame.close();

      if (i % 3 === 0 || i === totalFrames - 1) {
        const done = i + 1;
        const elapsedSec = (performance.now() - encodeStartMs) / 1000;
        const rate = done / Math.max(0.1, elapsedSec);
        const etaSec = done >= 3 ? Math.max(0, Math.round((totalFrames - done) / rate)) : null;
        setRenderMeta({frame: done, totalFrames, etaSec});
        setProgress(Math.min(98, Math.round((done / totalFrames) * 98)));
        await new Promise<void>((r) => setTimeout(r, 0));
      }
      if (videoEncoder.encodeQueueSize > 8) {
        await videoEncoder.flush();
      }
    }

    if (cancelRef.current || encodeError) {
      try {
        videoEncoder.close();
      } catch {
        // Ignore
      }
      return null;
    }

    setStageLabel('Finalizing MP4 container...');
    await videoEncoder.flush();
    videoEncoder.close();
    muxer.finalize();

    return new Blob([target.buffer], {type: 'video/mp4'});
  };

  const runMediaRecorderExport = async (
    exportCache: Map<string, LoadedMediaEntry>,
    bitrate: number
  ): Promise<{blob: Blob; ext: 'mp4' | 'webm'} | null> => {
    if (typeof MediaRecorder === 'undefined') return null;

    setStageLabel('Rendering timeline stream...');
    proAudioEngine.resume();
    const audioStream = proAudioEngine.startExportAudioStream();
    const audioTracks = audioStream?.getAudioTracks() ?? [];
    const {mimeType, ext} = pickSupportedVideoMime(audioTracks.length > 0);

    const offscreen = document.createElement('canvas');
    offscreen.width = dims.width;
    offscreen.height = dims.height;
    const ctx = offscreen.getContext('2d');
    if (!ctx) {
      proAudioEngine.stopExportAudioStream();
      return null;
    }

    const canvasStream = offscreen.captureStream(fps);
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);

    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond: bitrate,
      ...(mimeType ? {mimeType} : {}),
    };
    const recorder = new MediaRecorder(combinedStream, recorderOptions);
    const resolvedMime = recorder.mimeType || mimeType || 'video/webm';
    const resolvedExt: 'mp4' | 'webm' = resolvedMime.includes('mp4') ? 'mp4' : ext;

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    const anySoloActive =
      clips.some((c) => Boolean(c.solo)) ||
      Object.values(trackSettings ?? {}).some((ts) => Boolean(ts?.solo));

    recorder.start(100);
    const startPerf = performance.now();

    const syncExportMedia = async (t: number) => {
      const promises: Promise<void>[] = [];
      const activeIds = new Set<string>();

      for (const clip of clips) {
        if (
          (clip.type === 'video' || clip.type === 'audio') &&
          clip.mediaId &&
          t >= clip.startTime &&
          t <= clip.startTime + clip.duration
        ) {
          const entry = exportCache.get(clip.mediaId);
          const el = clip.type === 'video' ? entry?.video : entry?.audio;
          if (!el) continue;

          activeIds.add(clip.mediaId);
          const rateFactor = proAudioEngine.syncElementChain(
            el,
            clip,
            t,
            trackSettings,
            anySoloActive,
            clips,
            mediaLibrary
          );
          const localTimelineTime = Math.max(0, t - clip.startTime);
          const elapsedInClip = getSpeedRampedSourceOffset(
            clip,
            localTimelineTime
          );
          const totalSpanInClip = getSpeedRampedSourceOffset(
            clip,
            clip.duration
          );
          const rawTarget = clip.reversed
            ? clip.sourceStart + totalSpanInClip - elapsedInClip
            : clip.sourceStart + elapsedInClip;
          const targetTime = Math.min(
            el.duration || clip.sourceDuration,
            Math.max(0, rawTarget)
          );
          const instantSpeed = evaluateSpeedRampRate(clip, localTimelineTime);
          const pitchLocked = clip.pitchLocked ?? true;
          el.preservesPitch = pitchLocked;
          (el as unknown as {webkitPreservesPitch?: boolean}).webkitPreservesPitch =
            pitchLocked;
          el.playbackRate = Math.max(0.25, Math.min(4, instantSpeed * rateFactor));

          if (clip.reversed) {
            if (!el.paused) el.pause();
            if (Math.abs(el.currentTime - targetTime) > 0.06) {
              el.currentTime = targetTime;
            }
          } else {
            if (Math.abs(el.currentTime - targetTime) > 0.25) {
              if (clip.type === 'video') {
                promises.push(
                  new Promise<void>((res) => {
                    const onSeeked = () => {
                      el.removeEventListener('seeked', onSeeked);
                      res();
                    };
                    el.addEventListener('seeked', onSeeked);
                    el.currentTime = targetTime;
                    setTimeout(res, 100);
                  })
                );
              } else {
                el.currentTime = targetTime;
              }
            }
            if (el.paused) {
              el.play().catch(() => {});
            }
          }
        }
      }

      exportCache.forEach((entry, id) => {
        if (!activeIds.has(id)) {
          if (entry.video && !entry.video.paused) entry.video.pause();
          if (entry.audio && !entry.audio.paused) entry.audio.pause();
        }
      });

      if (promises.length > 0) {
        await Promise.all(promises);
      }
    };

    try {
      while (!cancelRef.current) {
        const elapsed = (performance.now() - startPerf) / 1000;
        const t = Math.min(exportDuration, elapsed);
        if (outroEnabled && t > totalDuration) {
          exportCache.forEach((entry) => {
            if (entry.video && !entry.video.paused) entry.video.pause();
            if (entry.audio && !entry.audio.paused) entry.audio.pause();
          });
          renderVoomcutOutroFrame(ctx, dims.width, dims.height, t - totalDuration);
        } else {
          await syncExportMedia(t);
          if (aiUltraHd) {
            ctx.save();
            ctx.filter = 'contrast(1.06) saturate(1.05) brightness(1.01)';
          }
          renderFrameToCanvas(ctx, dims.width, dims.height, clips, t, exportCache, {
            showSafeZones: false,
            aspectRatio,
            selectedClipId: null,
            canvasFrame,
            preferProxy: false,
          });
          if (aiUltraHd) {
            ctx.restore();
          }
          drawVoomcutCornerWatermark(ctx, dims.width, dims.height, activeWatermarkMode);
        }
        setProgress(Math.min(99, Math.round((t / exportDuration) * 100)));

        if (elapsed >= exportDuration) {
          break;
        }
        await new Promise<void>((r) => requestAnimationFrame(() => r()));
      }
    } finally {
      exportCache.forEach((entry) => {
        entry.video?.pause();
        entry.audio?.pause();
      });
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      await donePromise;
      combinedStream.getTracks().forEach((tr) => tr.stop());
      proAudioEngine.stopExportAudioStream();
    }

    if (cancelRef.current || chunks.length === 0) return null;
    return {blob: new Blob(chunks, {type: resolvedMime}), ext: resolvedExt};
  };

  const handleExportVideo = async () => {
    cancelRef.current = false;
    setIsExporting(true);
    setProgress(0);
    setRenderMeta({frame: 0, totalFrames: expectedTotalFrames, etaSec: null});
    setStatusMessage(null);
    setErrorMessage(null);
    setStageLabel('Loading full-resolution source assets...');

    let cleanupCache: (() => void) | null = null;
    try {
      // 1. Capacitor Native Hardware Export Hook (if registered by iOS/Android plugin)
      if (hasNativeVideoExporter()) {
        try {
          setStageLabel('Rendering on native device hardware...');
          const nativeRes = await runNativeVideoExport({
            projectName,
            aspectRatio,
            resolution,
            fps,
            clips,
            totalDuration: exportDuration,
            onProgress: (pct) => setProgress(Math.max(0, Math.min(100, pct))),
          });
          if (nativeRes && !cancelRef.current) {
            setProgress(100);
            triggerExportSuccessHaptic();
            onExportComplete?.('video');
            setStatusMessage(
              `Exported via ${nativeRes.engineLabel}: ${nativeRes.filename}`
            );
            return;
          }
        } catch {
          // Fall through cleanly to WebCodecs MP4
        }
      }

      const bitrate = Math.max(2_000_000, bitrateMbps * 1_000_000);

      const {exportCache, cleanup} = await resolveFullResolutionMediaCache(
        mediaLibrary,
        mediaCache
      );
      cleanupCache = cleanup;

      const probe = await probeWebCodecsMp4Support(
        dims.width,
        dims.height,
        fps,
        bitrate,
        anyAudibleClips
      );

      let outputBlob: Blob | null = null;
      let outputExt: 'mp4' | 'webm' = 'mp4';

      if (probe.supported) {
        try {
          outputBlob = await runWebCodecsMp4Export(
            exportCache,
            probe.videoCodec,
            probe.audioCodec,
            probe.audioCodecString,
            bitrate
          );
        } catch {
          outputBlob = null;
        }
      }

      if (!outputBlob && !cancelRef.current) {
        const recResult = await runMediaRecorderExport(exportCache, bitrate);
        if (recResult) {
          outputBlob = recResult.blob;
          outputExt = recResult.ext;
        }
      }

      if (cancelRef.current) {
        setStatusMessage('Export cancelled.');
      } else if (outputBlob) {
        const filename = `${safeBaseName}_${resolution}.${outputExt}`;
        lastExportRef.current = {blob: outputBlob, filename};
        const mode = await saveAndShareExport(outputBlob, filename);
        setProgress(100);
        triggerExportSuccessHaptic();
        onExportComplete?.('video');
        setStatusMessage(
          mode === 'shared'
            ? `Exported & shared full-res ${dims.width}×${dims.height} @ ${fps}fps (${outputExt.toUpperCase()}).`
            : `Exported full-res ${dims.width}×${dims.height} @ ${fps}fps (${outputExt.toUpperCase()}).`
        );
      } else {
        setErrorMessage(
          'Video export is unavailable in this browser. Try PNG frame export.'
        );
      }
    } catch {
      setErrorMessage(
        'Unable to save video right now. Try lowering resolution or saving a frame instead.'
      );
    } finally {
      cleanupCache?.();
      setIsExporting(false);
    }
  };

  const handleExportGif = async () => {
    cancelRef.current = false;
    setIsExporting(true);
    setProgress(0);
    setStatusMessage(null);
    setErrorMessage(null);
    setStageLabel('Capturing frames for animated GIF...');

    try {
      const offscreen = document.createElement('canvas');
      offscreen.width = gifDims.width;
      offscreen.height = gifDims.height;
      const ctx = offscreen.getContext('2d', {willReadFrequently: true});
      if (!ctx) {
        setErrorMessage('Canvas 2D context is unavailable for GIF export.');
        return;
      }

      const rawTotalFrames = Math.max(1, Math.round(exportDuration * gifFps));
      const totalFrames = Math.min(200, rawTotalFrames);
      const stepSec = exportDuration / totalFrames;
      const delayMs = Math.max(30, Math.round(stepSec * 1000));
      const gifFrames: {rgba: Uint8ClampedArray; delayMs: number}[] = [];

      for (let i = 0; i < totalFrames; i++) {
        if (cancelRef.current) break;
        const t = Math.min(exportDuration, i * stepSec);
        const isOutroFrame = outroEnabled && t > totalDuration;

        if (!isOutroFrame) {
          const seekPromises: Promise<void>[] = [];
          for (const clip of clips) {
            if (
              clip.type === 'video' &&
              clip.mediaId &&
              t >= clip.startTime &&
              t <= clip.startTime + clip.duration
            ) {
              const entry = mediaCache.get(clip.mediaId);
              const video = entry?.proxyVideo ?? entry?.video;
              if (!video) continue;

              const localT = Math.max(0, t - clip.startTime);
              const elapsedInClip = getSpeedRampedSourceOffset(clip, localT);
              const totalSpanInClip = getSpeedRampedSourceOffset(clip, clip.duration);
              const rawTarget = clip.reversed
                ? clip.sourceStart + totalSpanInClip - elapsedInClip
                : clip.sourceStart + elapsedInClip;
              const targetTime = Math.min(
                Math.max(0, (video.duration || clip.sourceDuration) - 0.01),
                Math.max(0, rawTarget)
              );

              if (Math.abs(video.currentTime - targetTime) > 0.025) {
                seekPromises.push(
                  new Promise<void>((res) => {
                    const onSeeked = () => {
                      video.removeEventListener('seeked', onSeeked);
                      res();
                    };
                    video.addEventListener('seeked', onSeeked);
                    video.currentTime = targetTime;
                    setTimeout(() => {
                      video.removeEventListener('seeked', onSeeked);
                      res();
                    }, 140);
                  })
                );
              }
            }
          }
          if (seekPromises.length > 0) {
            await Promise.all(seekPromises);
          }

          renderFrameToCanvas(ctx, gifDims.width, gifDims.height, clips, t, mediaCache, {
            showSafeZones: false,
            aspectRatio,
            selectedClipId: null,
            canvasFrame,
            preferProxy: true,
          });
          drawVoomcutCornerWatermark(ctx, gifDims.width, gifDims.height, activeWatermarkMode);
        } else {
          renderVoomcutOutroFrame(ctx, gifDims.width, gifDims.height, t - totalDuration);
        }

        gifFrames.push({
          rgba: ctx.getImageData(0, 0, gifDims.width, gifDims.height).data,
          delayMs,
        });

        if (i % 3 === 0 || i === totalFrames - 1) {
          setProgress(Math.min(78, Math.round(((i + 1) / totalFrames) * 78)));
          await new Promise<void>((r) => setTimeout(r, 0));
        }
      }

      if (cancelRef.current) {
        setStatusMessage('GIF export cancelled.');
        return;
      }

      setStageLabel('Quantizing & encoding GIF...');
      setProgress(86);
      await new Promise<void>((r) => setTimeout(r, 10));

      const gifBlob = encodeAnimatedGif(gifDims.width, gifDims.height, gifFrames);
      const filename = `${safeBaseName}_${gifQuality}.gif`;
      lastExportRef.current = {blob: gifBlob, filename};
      const mode = await saveAndShareExport(gifBlob, filename);
      setProgress(100);
      triggerExportSuccessHaptic();
      onExportComplete?.('gif');
      setStatusMessage(
        mode === 'shared'
          ? `Exported & shared ${gifDims.width}×${gifDims.height} animated GIF (${gifFrames.length} frames).`
          : `Exported ${gifDims.width}×${gifDims.height} animated GIF (${gifFrames.length} frames).`
      );
    } catch {
      setErrorMessage(
        'Unable to save animated GIF right now. Please try again.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0B0F] text-white flex flex-col pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      {/* Clean Full-Screen Top Bar */}
      <header className="h-13 px-3 sm:px-5 border-b border-white/10 bg-[#0B0B0F]/95 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (isExporting) {
                cancelRef.current = true;
              } else {
                onClose();
              }
            }}
            aria-label={isExporting ? "Cancel export" : "Back to editor"}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white/80 hover:text-white hover:bg-[#14141C] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </button>
          <h2
            id="export-modal-title"
            className="text-sm sm:text-base font-semibold text-white truncate"
          >
            Export
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#14141C] border border-white/10 text-[11px] font-mono-tabular font-medium text-[#FF85C0]">
            {exportFormat === 'gif'
              ? `${gifDims.width}×${gifDims.height} · ${gifFps}fps`
              : `${dims.width}×${dims.height} · ${safeFps}fps`}
          </span>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Close export screen"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-white/65 hover:text-white hover:bg-[#14141C] disabled:opacity-40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Center: Preview + Video/GIF Tabs + Quality + Dynamic Share Row */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-start px-4 py-3 overflow-y-auto voomcut-scroll gap-3">
        <div
          className="relative rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/15 max-h-[38dvh] max-w-full flex items-center justify-center shrink-0"
          style={{aspectRatio: aspectRatio.replace(":", "/")}}
        >
          {previewThumbDataUrl ? (
            <img
              src={previewThumbDataUrl}
              alt={`${projectName} preview`}
              className="w-full h-full object-contain block"
            />
          ) : (
            <div className="w-56 h-80 flex flex-col items-center justify-center gap-2.5 bg-[#14141C] text-white/75">
              <Film className="w-9 h-9 text-[#FF2E93]" />
              <span className="text-xs font-medium">Preview Ready</span>
            </div>
          )}

          {hasCornerWatermark(activeWatermarkMode) && (
            <div className="pointer-events-none absolute right-2.5 bottom-2.5 px-2 py-0.5 rounded-full bg-black/75 border border-white/20 backdrop-blur-sm flex items-center gap-1 shadow">
              <span className="w-3 h-3 rounded-[4px] bg-gradient-to-br from-[#FF6B00] to-[#FF2E93] text-[8px] font-extrabold text-white flex items-center justify-center leading-none">
                V
              </span>
              <span className="text-[9.5px] font-semibold text-white/95">
                VoomCut
              </span>
            </div>
          )}

          {isExporting && (
            <div className="absolute inset-0 bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 px-4 text-center">
              <Loader2 className="w-7 h-7 text-[#FF6B00] animate-spin" />
              <span className="text-lg font-mono-tabular font-bold text-white">
                {Math.round(progress)}%
              </span>
              <span className="text-[11px] text-white/80 max-w-[200px] truncate">
                {stageLabel}
              </span>
            </div>
          )}
        </div>

        {/* Compact Status / Progress / Friendly Error */}
        <div className="w-full max-w-md space-y-2">
          {isExporting && (
            <div className="space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] transition-[width] duration-150"
                  style={{width: `${Math.min(100, Math.max(2, progress))}%`}}
                />
              </div>
              {renderMeta && (
                <div className="flex items-center justify-between text-[10.5px] font-mono-tabular text-white/55">
                  <span>
                    Frame {renderMeta.frame}/{renderMeta.totalFrames}
                  </span>
                  {renderMeta.etaSec !== null && (
                    <span>~{Math.max(1, Math.round(renderMeta.etaSec))}s left</span>
                  )}
                </div>
              )}
            </div>
          )}

          {!isExporting && statusMessage && (
            <div className="rounded-xl bg-[#14141C] border border-[#FF2E93]/40 px-3 py-2 flex items-center gap-2 text-xs text-white">
              <CheckCircle2 className="w-4 h-4 text-[#FF6B00] shrink-0" />
              <span className="truncate">{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="rounded-xl bg-[#14141C] border border-[#FF2E93]/60 px-3 py-2 text-xs text-[#FF85C0] text-center">
              {errorMessage}
            </div>
          )}
        </div>

        {/* Video / GIF Tabs + Quality Picker */}
        <div className="w-full max-w-md rounded-2xl bg-[#14141C] border border-white/10 p-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-[#0B0B0F] border border-white/10 p-0.5">
              {(['video', 'gif'] as const).map((fmt) => {
                const active = exportFormat === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setExportFormat(fmt)}
                    className={`h-7 px-3.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-[#FF2E93] text-white shadow-sm shadow-[#FF2E93]/30'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    {fmt === 'gif' ? 'GIF' : 'video'}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] font-mono-tabular text-white/65">
              Est. {estimatedSizeLabel}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-white/85">Quality</span>
              <span className="font-mono-tabular text-[#FF85C0]">
                {exportFormat === 'gif'
                  ? `${gifQuality} · ${gifFps}fps`
                  : `${resolution.toUpperCase()} · ${safeFps}fps`}
              </span>
            </div>

            {exportFormat === 'video' ? (
              <div className="space-y-1.5">
                <div className="grid grid-cols-4 gap-1.5">
                  {(['720p', '1080p', '2k', '4k'] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      disabled={isExporting}
                      onClick={() => onChangeConfig(res, safeFps)}
                      className={`h-8 rounded-lg border text-[11px] font-semibold uppercase transition-colors cursor-pointer disabled:opacity-50 ${
                        resolution === res
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                          : 'bg-[#0B0B0F] border-white/10 text-white/65 hover:text-white'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([24, 30, 60] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      disabled={isExporting}
                      onClick={() => onChangeConfig(resolution, f)}
                      className={`h-7 rounded-lg border text-[10.5px] font-mono-tabular font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        safeFps === f
                          ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-white'
                          : 'bg-[#0B0B0F] border-white/10 text-white/60 hover:text-white'
                      }`}
                    >
                      {f} fps
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {(['360p', '480p'] as const).map((gq) => (
                  <button
                    key={gq}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setGifQuality(gq)}
                    className={`h-8 rounded-lg border text-[11px] font-semibold uppercase transition-colors cursor-pointer disabled:opacity-50 ${
                      gifQuality === gq
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FF85C0]'
                        : 'bg-[#0B0B0F] border-white/10 text-white/65 hover:text-white'
                    }`}
                  >
                    {gq} · {gifFps}fps
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Dynamic Share To Row — strictly active linked platforms */}
        {(() => {
          const activeSocials = getShareRowSocialTargets(creatorProfile?.socialLinks);
          return (
            <div className="w-full max-w-md rounded-2xl bg-[#14141C] border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-white/85 flex items-center gap-1.5">
                  <Share2 className="w-3.5 h-3.5 text-[#FF2E93]" />
                  <span>Share to</span>
                </span>
                {onOpenManageAccounts && activeSocials.length > 0 && (
                  <button
                    type="button"
                    onClick={onOpenManageAccounts}
                    className="text-[10.5px] font-semibold text-[#FF85C0] hover:underline cursor-pointer"
                  >
                    + Link
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {activeSocials.map((item) => (
                  <button
                    key={item.platform}
                    type="button"
                    onClick={() => {
                      try {
                        window.open(item.url, '_blank', 'noopener,noreferrer');
                        setStatusMessage(`Opened ${item.label} (${item.handle}).`);
                      } catch {
                        setErrorMessage('network unstable please try again later');
                      }
                    }}
                    className="flex flex-col items-center gap-1 min-w-[54px] shrink-0 group cursor-pointer"
                    aria-label={`Share to ${item.label}`}
                  >
                    <div className="p-1 rounded-xl bg-[#0B0B0F] border border-white/10 group-hover:border-[#FF2E93] transition-colors">
                      <SocialPlatformIcon platform={item.platform} size={28} />
                    </div>
                    <span className="text-[10px] font-medium text-white/80 truncate max-w-[58px]">
                      {item.label}
                    </span>
                  </button>
                ))}

                {activeSocials.length === 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenManageAccounts) {
                        onOpenManageAccounts();
                      } else {
                        setStatusMessage('Link accounts in Settings -> Manage accounts.');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#0B0B0F] border border-dashed border-[#FF2E93]/50 hover:border-[#FF2E93] text-xs font-semibold text-[#FF85C0] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Link</span>
                  </button>
                )}
              </div>

              {activeSocials.length < 2 && (
                <p className="text-[10.5px] text-white/55 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-[#FF6B00] shrink-0" />
                  <span>
                    Tip: Link Prelisco, TikTok, YouTube, Facebook &amp; Instagram in Manage accounts for instant sharing.
                  </span>
                </p>
              )}
            </div>
          );
        })()}
      </main>

      {/* Bottom Sticky Actions: Post as template + Save */}
      <footer className="px-4 sm:px-6 py-3.5 border-t border-white/10 bg-[#0B0B0F] shrink-0">
        <div className="max-w-md mx-auto flex items-center gap-2.5">
          {onOpenPostTemplate && (
            <button
              type="button"
              disabled={isExporting}
              onClick={onOpenPostTemplate}
              className="flex-1 h-11 rounded-xl bg-[#14141C] border border-[#FF2E93]/50 hover:border-[#FF2E93] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer touch-manipulation"
            >
              <LayoutTemplate className="w-4 h-4 text-[#FF85C0] shrink-0" />
              <span className="truncate">Post as template</span>
            </button>
          )}

          <button
            type="button"
            disabled={isExporting || clips.length === 0}
            onClick={() => {
              if (isExporting) return;
              if (exportFormat === 'gif') {
                void handleExportGif();
              } else {
                void handleExportVideo();
              }
            }}
            className="flex-1 h-11 rounded-xl bg-gradient-to-r from-[#FF6B00] to-[#FF2E93] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-[#FF2E93]/25 disabled:opacity-45 cursor-pointer touch-manipulation"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 shrink-0" />
                <span>{exportFormat === 'gif' ? 'Save GIF' : 'Save'}</span>
              </>
            )}
          </button>
        </div>

        {isExporting && (
          <button
            type="button"
            onClick={() => {
              cancelRef.current = true;
            }}
            className="mt-2 mx-auto h-8 px-4 rounded-lg text-xs font-medium text-[#FF85C0] hover:bg-[#14141C] flex items-center justify-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cancel</span>
          </button>
        )}
      </footer>
    </div>
  );
}
