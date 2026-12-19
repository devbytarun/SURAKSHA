import React, { useRef, useState } from 'react';
import { Camera, Upload, ScanFace, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  buildDemoPortraitSvg,
  extractFaceDescriptorFromDataUrl,
  extractFaceDescriptorFromFile,
} from '../../lib/faceRecognition.ts';
import { Button } from '../ui/Button.tsx';
import { Badge } from '../ui/Badge.tsx';

export interface FacePhotoValue {
  dataUrl: string | null;
  descriptor: number[];
  quality: number | null;
  consentGranted: boolean;
}

interface FacePhotoUploadProps {
  value: FacePhotoValue;
  onChange: (next: FacePhotoValue) => void;
  title?: string;
  subtitle?: string;
  sampleLabel?: string;
}

export const FacePhotoUpload: React.FC<FacePhotoUploadProps> = ({
  value,
  onChange,
  title = 'Face Recognition Portrait (MILAN Media)',
  subtitle = 'Upload or capture a clear front-facing photo to generate a 64-D facial signature for Command & Reviewer cross-matching.',
  sampleLabel = 'Load Sample Portrait',
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const extracted = await extractFaceDescriptorFromFile(file);
      onChange({
        dataUrl: extracted.compressedDataUrl,
        descriptor: extracted.descriptor,
        quality: extracted.quality,
        consentGranted: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setProcessing(false);
    }
  };

  const handleStartCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is unavailable in this browser. Please upload a photo file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setError('Camera permission denied or no camera device detected.');
    }
  };

  const handleCaptureSnapshot = async () => {
    if (!videoRef.current) return;
    setProcessing(true);
    setError(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 240;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      const vw = videoRef.current.videoWidth || 240;
      const vh = videoRef.current.videoHeight || 240;
      const size = Math.min(vw, vh);
      const sx = Math.max(0, Math.floor((vw - size) / 2));
      const sy = Math.max(0, Math.floor((vh - size) / 2));
      ctx.drawImage(videoRef.current, sx, sy, size, size, 0, 0, 240, 240);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      stopCamera();
      const extracted = await extractFaceDescriptorFromDataUrl(dataUrl);
      onChange({
        dataUrl: extracted.compressedDataUrl,
        descriptor: extracted.descriptor,
        quality: extracted.quality,
        consentGranted: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Capture failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleLoadSamplePortrait = async () => {
    setError(null);
    setProcessing(true);
    try {
      const svgUrl = buildDemoPortraitSvg('FACE-ID', '#1d3310', '#b91c1c', '#1c1917');
      const extracted = await extractFaceDescriptorFromDataUrl(svgUrl);
      onChange({
        dataUrl: extracted.compressedDataUrl,
        descriptor: extracted.descriptor,
        quality: extracted.quality,
        consentGranted: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate sample portrait.');
    } finally {
      setProcessing(false);
    }
  };

  const handleClear = () => {
    stopCamera();
    if (fileInputRef.current) fileInputRef.current.value = '';
    onChange({ dataUrl: null, descriptor: [], quality: null, consentGranted: false });
  };

  return (
    <div className="p-4 rounded-xl bg-[#f6f7f5] border border-[#dadcd2] space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#141812]">
            <ScanFace className="w-4 h-4 text-[#1d3310]" aria-hidden="true" />
            <span>{title}</span>
          </div>
          <p className="text-[11px] text-[#586056] leading-relaxed">{subtitle}</p>
        </div>
        {value.descriptor.length > 0 && (
          <Badge variant="verified" size="sm">
            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
            <span>64-D Vector · {value.quality ?? 85}%</span>
          </Badge>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="p-2.5 rounded-lg bg-[#fdf0f0] border border-[#ebc2c2] text-[11px] text-[#a32424] flex items-center gap-2"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {cameraActive && (
        <div className="space-y-2">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            aria-label="Live camera preview for face capture"
            className="w-44 h-44 rounded-xl object-cover border border-[#1d3310] bg-black"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="brand" size="sm" onClick={handleCaptureSnapshot}>
              Capture Frame
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={stopCamera}>
              Cancel Camera
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
        {value.dataUrl ? (
          <img
            src={value.dataUrl}
            alt="Uploaded subject face portrait preview"
            width={80}
            height={80}
            className="w-20 h-20 rounded-xl object-cover border border-[#dadcd2] bg-white shrink-0"
          />
        ) : (
          <div className="w-20 h-20 rounded-xl border border-dashed border-[#bfc3b6] bg-white flex flex-col items-center justify-center text-[10px] text-[#646a63] shrink-0">
            <ScanFace className="w-5 h-5 mb-1 text-[#7c8479]" aria-hidden="true" />
            <span>No Photo</span>
          </div>
        )}

        <div className="space-y-2 flex-1 min-w-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload face recognition portrait"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              isLoading={processing}
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<Upload className="w-3.5 h-3.5" />}
            >
              Upload Photo
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleStartCamera}
              leftIcon={<Camera className="w-3.5 h-3.5" />}
            >
              Camera
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleLoadSamplePortrait}
            >
              {sampleLabel}
            </Button>
            {value.dataUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClear}
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Remove
              </Button>
            )}
          </div>

          {value.dataUrl && (
            <label className="flex items-start gap-2 text-[11px] text-[#363c34] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={value.consentGranted}
                onChange={(e) => onChange({ ...value, consentGranted: e.target.checked })}
                className="mt-0.5 rounded border-[#bfc3b6] accent-[#1d3310]"
              />
              <span>
                Confirm dignity &amp; privacy consent to store encrypted private face media for Reviewer/Command matching.
              </span>
            </label>
          )}
        </div>
      </div>
    </div>
  );
};
