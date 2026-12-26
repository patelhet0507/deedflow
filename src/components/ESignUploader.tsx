import React, { useEffect, useRef, useState } from 'react';
import { PenTool, Trash2, Upload } from 'lucide-react';
import { InfoHint } from './HelpTooltip';
import { GLOSSARY } from '../shared/glossary';
import { NoticeModal } from './ui.tsx';

const MAX_W = 480;
const MAX_H = 160;

async function fileToNormalizedPngDataUrl(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
    throw new Error('Please choose a PNG, JPG, or WebP image file.');
  }
  if (file.size > 4 * 1024 * 1024) {
    throw new Error('Image is too large (max 4 MB). Please pick a smaller image.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load that image file. Try another PNG or JPG.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, MAX_W / Math.max(1, img.width), MAX_H / Math.max(1, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process image in this browser.');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const out = canvas.toDataURL('image/png');
  if (out.length > 340_000) {
    return canvas.toDataURL('image/jpeg', 0.85);
  }
  return out;
}

export function ESignUploader({
  value,
  onChange,
  label = 'E-Signature',
  required = false,
  compact = false,
  idPrefix = 'esign',
}: {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  label?: string;
  required?: boolean;
  compact?: boolean;
  idPrefix?: string;
}) {
  const [mode, setMode] = useState<'upload' | 'draw'>('upload');
  const [error, setError] = useState('');
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (mode === 'draw' && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }
      setHasStroke(false);
    }
  }, [mode]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try {
      const dataUrl = await fileToNormalizedPngDataUrl(file);
      onChange(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read image.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCanvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
    setIsDrawing(true);
    setHasStroke(true);
    setError('');
  };

  const moveStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endStroke = () => {
    if (!isDrawing || !canvasRef.current) return;
    setIsDrawing(false);
    const dataUrl = canvasRef.current.toDataURL('image/png');
    onChange(dataUrl);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    setHasStroke(false);
    onChange(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
          {label}
          {required ? <span className="text-rose-600">*</span> : null}
          <InfoHint tip={GLOSSARY.esign} />
        </span>
        <div className="inline-flex rounded border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => { setMode('upload'); setError(''); }}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition-colors ${
              mode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Upload className="h-3 w-3" />
            Upload
          </button>
          <button
            type="button"
            onClick={() => { setMode('draw'); setError(''); }}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition-colors ${
              mode === 'draw' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PenTool className="h-3 w-3" />
            Draw
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <div
          className={`rounded-md border border-dashed border-slate-300 bg-slate-50/70 ${
            compact ? 'p-2.5' : 'p-3'
          }`}
          title={GLOSSARY.phEsignUpload}
        >
          <input
            ref={fileRef}
            id={`${idPrefix}-file`}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-file`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
            >
              <Upload className="h-3.5 w-3.5 text-[#1E3A5F]" />
              {value ? 'Replace Signature Image' : 'Choose Signature Image'}
            </label>
            <span className="text-[11px] text-slate-500">PNG, JPG, or WebP (resized automatically)</span>
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="overflow-hidden rounded-md border border-slate-300 bg-white" title={GLOSSARY.phEsignUpload}>
            <canvas
              ref={canvasRef}
              width={440}
              height={130}
              onPointerDown={startStroke}
              onPointerMove={moveStroke}
              onPointerUp={endStroke}
              onPointerCancel={endStroke}
              className="block w-full touch-none cursor-crosshair"
              style={{ height: compact ? 96 : 112 }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>{hasStroke ? 'Signature captured — saved automatically.' : 'Sign inside the box with your mouse or finger.'}</span>
            <button
              type="button"
              onClick={clearCanvas}
              className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-rose-700"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          </div>
        </div>
      )}

      {value ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-slate-200 bg-white px-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-emerald-700">Ready to stamp on completed stages</p>
            <div className="mt-1 flex h-12 items-center border-b border-dashed border-slate-300 bg-white px-1">
              <img
                src={value}
                alt="Your e-signature preview"
                className="max-h-10 max-w-[220px] object-contain"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="shrink-0 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-rose-700"
          >
            Remove
          </button>
        </div>
      ) : null}

      {error ? (
        <NoticeModal
          tone="error"
          title="Signature Upload Error"
          message={error}
          onClose={() => setError('')}
        />
      ) : null}
    </div>
  );
}
