import React, { useEffect, useRef, useState } from 'react';
import { 
  FileText, 
  X, 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  ChevronLeft, 
  ChevronRight, 
  Maximize2, 
  AlertCircle,
  Loader2,
  Image as ImageIcon
} from 'lucide-react';

interface ResumePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  resumeUrl: string;
  applicantName: string;
  email: string;
  phone?: string;
  opportunity: string;
}

// Convert Base64 string to Uint8Array safely for PDF.js
function base64ToUint8Array(base64: string): Uint8Array {
  const cleanBase64 = base64.includes(';base64,') ? base64.split(';base64,')[1] : base64;
  const binaryString = atob(cleanBase64.replace(/-/g, '+').replace(/_/g, '/'));
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Dynamically load PDF.js from official CDN
function loadPdfJs(): Promise<any> {
  if ((window as any).pdfjsLib) {
    return Promise.resolve((window as any).pdfjsLib);
  }
  return new Promise((resolve, reject) => {
    const existing = document.getElementById('pdfjs-script') as HTMLScriptElement | null;
    if (existing) {
      if ((window as any).pdfjsLib) {
        resolve((window as any).pdfjsLib);
      } else {
        existing.addEventListener('load', () => resolve((window as any).pdfjsLib));
        existing.addEventListener('error', () => reject(new Error('Failed to load PDF.js script')));
      }
      return;
    }

    const script = document.createElement('script');
    script.id = 'pdfjs-script';
    script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    script.onload = () => {
      const lib = (window as any).pdfjsLib;
      if (lib) {
        lib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        resolve(lib);
      } else {
        reject(new Error('PDF.js library missing on window'));
      }
    };
    script.onerror = () => reject(new Error('Failed to load PDF.js from CDN'));
    document.head.appendChild(script);
  });
}

export default function ResumePreviewModal({
  isOpen,
  onClose,
  resumeUrl,
  applicantName,
  email,
  phone,
  opportunity
}: ResumePreviewModalProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // PDF state
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [scale, setScale] = useState(1.2);
  const [rotation, setRotation] = useState(0);
  
  // Image zoom state
  const [imageZoom, setImageZoom] = useState(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<any>(null);

  // Detect file type
  const isDataUri = resumeUrl?.startsWith('data:');
  const isOffline = resumeUrl?.startsWith('attached_offline:');
  
  let fileType: 'IMAGE' | 'PDF' | 'DOC' | 'OFFLINE' = 'PDF';
  if (isOffline) {
    fileType = 'OFFLINE';
  } else if (
    resumeUrl?.startsWith('data:image/') || 
    /\.(png|jpe?g|webp|gif|svg|bmp)(\?.*)?$/i.test(resumeUrl || '')
  ) {
    fileType = 'IMAGE';
  } else if (/\.(docx?|rtf|txt)(\?.*)?$/i.test(resumeUrl || '')) {
    fileType = 'DOC';
  } else if (isDataUri && resumeUrl?.includes(';base64,')) {
    const b64 = resumeUrl.split(';base64,')[1]?.substring(0, 30).toLowerCase() || '';
    if (b64.startsWith('ivborw0') || b64.startsWith('/9j/')) {
      fileType = 'IMAGE';
    } else {
      fileType = 'PDF';
    }
  }

  // Keyboard close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Load PDF when modal opens or url changes
  useEffect(() => {
    if (!isOpen || !resumeUrl || fileType !== 'PDF') {
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError(null);
    setPageNum(1);
    setPdfDoc(null);

    loadPdfJs()
      .then(async (pdfjs) => {
        if (!isMounted) return;

        let loadingTask: any;

        if (isDataUri) {
          try {
            const dataBytes = base64ToUint8Array(resumeUrl);
            loadingTask = pdfjs.getDocument({ data: dataBytes });
          } catch (b64Err) {
            console.error('Base64 decode error:', b64Err);
            throw new Error('Unable to decode document content.');
          }
        } else {
          // Fetch bytes first to avoid browser auto-downloads or CORS/attachment headers
          try {
            const res = await fetch(resumeUrl);
            const arrayBuffer = await res.arrayBuffer();
            loadingTask = pdfjs.getDocument({ data: arrayBuffer });
          } catch (fetchErr) {
            console.warn('Direct fetch failed, falling back to URL loadingTask:', fetchErr);
            loadingTask = pdfjs.getDocument({ url: resumeUrl });
          }
        }

        const pdf = await loadingTask.promise;
        if (!isMounted) return;
        setPdfDoc(pdf);
        setNumPages(pdf.numPages);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load PDF inside modal:', err);
        if (isMounted) {
          setError('Could not render document canvas. You can switch to the embedded viewer.');
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, resumeUrl, fileType]);

  // Render canvas whenever pageNum, scale, rotation, or pdfDoc changes
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current || fileType !== 'PDF') return;

    let isCancelled = false;

    pdfDoc.getPage(pageNum).then((page: any) => {
      if (isCancelled || !canvasRef.current) return;

      const canvas = canvasRef.current;
      const context = canvas.getContext('2d');
      if (!context) return;

      // Cancel previous in-flight render task if any
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }

      const viewport = page.getViewport({ scale, rotation });
      const pixelRatio = window.devicePixelRatio || 1;

      canvas.width = Math.floor(viewport.width * pixelRatio);
      canvas.height = Math.floor(viewport.height * pixelRatio);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

      const renderContext = {
        canvasContext: context,
        viewport: viewport
      };

      const task = page.render(renderContext);
      renderTaskRef.current = task;

      task.promise.catch((err: any) => {
        if (err?.name !== 'RenderingCancelledException') {
          console.error('Render error:', err);
        }
      });
    });

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
    };
  }, [pdfDoc, pageNum, scale, rotation, fileType]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[99999] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in select-none"
      onClick={onClose}
    >
      <div 
        className="bg-[var(--bg-primary)] border border-[var(--border-strong)] rounded-2xl w-full max-w-5xl h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="px-6 py-3.5 border-b border-[var(--border-strong)] flex items-center justify-between bg-[var(--surface-secondary)] flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--color-brand)]/10 text-[var(--color-brand)] flex items-center justify-center">
              {fileType === 'IMAGE' ? <ImageIcon size={20} /> : <FileText size={20} />}
            </div>
            <div>
              <h3 className="font-bold text-base text-[var(--text-primary)] leading-tight">
                {applicantName} — Resume
              </h3>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {email} {phone && `• ${phone}`} • <span className="font-semibold text-[var(--color-brand)]">{opportunity}</span>
              </p>
            </div>
          </div>

          {/* Controls Bar */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* PDF Controls */}
            {fileType === 'PDF' && numPages > 0 && (
              <>
                <div className="flex items-center bg-[var(--surface-tertiary)] border border-[var(--border-strong)] rounded-lg px-2 py-1 gap-1 text-xs font-bold text-[var(--text-primary)]">
                  <button
                    type="button"
                    disabled={pageNum <= 1}
                    onClick={() => setPageNum(p => Math.max(1, p - 1))}
                    className="p-1 hover:text-[var(--color-brand)] disabled:opacity-30 disabled:hover:text-inherit cursor-pointer"
                    title="Previous Page"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="px-1">{pageNum} / {numPages}</span>
                  <button
                    type="button"
                    disabled={pageNum >= numPages}
                    onClick={() => setPageNum(p => Math.min(numPages, p + 1))}
                    className="p-1 hover:text-[var(--color-brand)] disabled:opacity-30 disabled:hover:text-inherit cursor-pointer"
                    title="Next Page"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>

                <div className="flex items-center bg-[var(--surface-tertiary)] border border-[var(--border-strong)] rounded-lg px-1 py-1 gap-0.5 text-xs font-bold text-[var(--text-primary)]">
                  <button
                    type="button"
                    onClick={() => setScale(s => Math.max(0.6, s - 0.2))}
                    className="p-1 hover:text-[var(--color-brand)] cursor-pointer"
                    title="Zoom Out"
                  >
                    <ZoomOut size={16} />
                  </button>
                  <span className="px-1 text-[11px]">{Math.round(scale * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setScale(s => Math.min(2.5, s + 0.2))}
                    className="p-1 hover:text-[var(--color-brand)] cursor-pointer"
                    title="Zoom In"
                  >
                    <ZoomIn size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotation(r => (r + 90) % 360)}
                    className="p-1 hover:text-[var(--color-brand)] border-l border-[var(--border-strong)] ml-1 pl-1 cursor-pointer"
                    title="Rotate"
                  >
                    <RotateCw size={14} />
                  </button>
                </div>
              </>
            )}

            {/* Image Zoom Controls */}
            {fileType === 'IMAGE' && (
              <div className="flex items-center bg-[var(--surface-tertiary)] border border-[var(--border-strong)] rounded-lg px-1 py-1 gap-0.5 text-xs font-bold text-[var(--text-primary)]">
                <button
                  type="button"
                  onClick={() => setImageZoom(z => Math.max(0.5, z - 0.2))}
                  className="p-1 hover:text-[var(--color-brand)] cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut size={16} />
                </button>
                <span className="px-1 text-[11px]">{Math.round(imageZoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setImageZoom(z => Math.min(3, z + 0.2))}
                  className="p-1 hover:text-[var(--color-brand)] cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn size={16} />
                </button>
              </div>
            )}

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[var(--surface-tertiary)] hover:bg-red-500/10 hover:text-red-500 text-[var(--text-secondary)] border border-[var(--border-strong)] transition-colors cursor-pointer"
              title="Close Preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Viewer Body */}
        <div className="flex-1 w-full bg-neutral-900 overflow-auto flex items-center justify-center p-4 relative">
          
          {loading && (
            <div className="flex flex-col items-center justify-center text-white/70 gap-3">
              <Loader2 size={36} className="animate-spin text-[var(--color-brand)]" />
              <p className="text-sm font-semibold">Rendering document preview...</p>
            </div>
          )}

          {error && (
            <div className="max-w-md p-6 bg-red-950/40 border border-red-500/30 rounded-xl text-center text-red-200">
              <AlertCircle size={36} className="mx-auto mb-2 text-red-400" />
              <h4 className="font-bold text-base mb-1">Preview Notice</h4>
              <p className="text-xs text-red-300 mb-4">{error}</p>
              {!isDataUri && (
                <iframe
                  src={`https://docs.google.com/viewer?embedded=true&url=${encodeURIComponent(resumeUrl)}`}
                  className="w-full h-80 rounded-lg border border-white/10"
                  title="Document Preview Fallback"
                />
              )}
            </div>
          )}

          {/* CASE 1: Offline submission note */}
          {!loading && !error && fileType === 'OFFLINE' && (
            <div className="max-w-md p-8 bg-[var(--surface-secondary)] border border-[var(--border-strong)] rounded-2xl text-center text-[var(--text-primary)]">
              <FileText size={48} className="mx-auto mb-3 text-[var(--color-brand)]" />
              <h4 className="font-bold text-lg mb-1">Resume Attached Offline</h4>
              <p className="text-xs text-[var(--text-secondary)] mb-4">
                The candidate submitted file: <span className="font-mono font-bold text-[var(--text-primary)]">{resumeUrl.replace('attached_offline:', '')}</span>
              </p>
              <div className="text-left bg-[var(--surface-tertiary)] p-3 rounded-lg text-xs space-y-1">
                <div><strong>Candidate:</strong> {applicantName}</div>
                <div><strong>Email:</strong> {email}</div>
                {phone && <div><strong>Phone:</strong> {phone}</div>}
              </div>
            </div>
          )}

          {/* CASE 2: Image Resume (Zero download, direct display) */}
          {!loading && !error && fileType === 'IMAGE' && (
            <div className="w-full h-full flex items-center justify-center overflow-auto">
              <img 
                src={resumeUrl} 
                alt={`Resume - ${applicantName}`}
                style={{ transform: `scale(${imageZoom})`, transition: 'transform 0.15s ease-out' }}
                className="max-h-full max-w-full object-contain rounded-lg shadow-2xl origin-center"
              />
            </div>
          )}

          {/* CASE 3: Word Document (Rendered via Google Docs Viewer embedded) */}
          {!loading && !error && fileType === 'DOC' && (
            <div className="w-full h-full">
              <iframe
                src={`https://docs.google.com/viewer?embedded=true&url=${encodeURIComponent(resumeUrl)}`}
                className="w-full h-full rounded-xl border border-[var(--border-strong)] bg-white shadow-inner"
                title={`Resume - ${applicantName}`}
              />
            </div>
          )}

          {/* CASE 4: PDF Resume (Rendered on HTML5 Canvas - 100% Download-Free) */}
          {!loading && !error && fileType === 'PDF' && (
            <div className="flex flex-col items-center justify-center min-h-full py-4">
              <canvas 
                ref={canvasRef} 
                className="rounded-lg shadow-2xl bg-white transition-transform duration-100"
              />
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
