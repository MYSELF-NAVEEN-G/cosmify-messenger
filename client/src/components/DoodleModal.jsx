import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Undo2, Trash2, Send, Paintbrush, Sun, Moon } from 'lucide-react';

const BRUSH_COLORS = [
  '#ffffff',
  '#00e5ff',
  '#39ff14',
  '#ffcb05',
  '#ff4d8d',
  '#ff6b00',
  '#a855f7',
  '#111827'
];

const BRUSH_SIZES = [
  { id: 'sm', label: 'S', size: 3 },
  { id: 'md', label: 'M', size: 7 },
  { id: 'lg', label: 'L', size: 14 }
];

const DoodleModal = ({ isOpen, onClose, onSendDoodle }) => {
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const lastPosRef = useRef(null);
  const historyRef = useRef([]);

  const [color, setColor] = useState('#00e5ff');
  const [brushSize, setBrushSize] = useState(7);
  const [lightPaper, setLightPaper] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [sending, setSending] = useState(false);

  const fillCanvasBg = useCallback((isLight) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = isLight ? '#fefce8' : '#0b1020';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    historyRef.current = [ctx.getImageData(0, 0, canvas.width, canvas.height)];
    setHasStrokes(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      fillCanvasBg(lightPaper);
    }, 30);
    return () => clearTimeout(timer);
  }, [isOpen, lightPaper, fillCanvasBg]);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(e.pointerId);
    const pt = getPoint(e);
    isDrawingRef.current = true;
    lastPosRef.current = pt;

    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, brushSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    setHasStrokes(true);
  };

  const handlePointerMove = (e) => {
    if (!isDrawingRef.current || !lastPosRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pt = getPoint(e);

    ctx.beginPath();
    ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    lastPosRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPosRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    historyRef.current = [
      ...historyRef.current.slice(-15),
      ctx.getImageData(0, 0, canvas.width, canvas.height)
    ];
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length <= 1) return;
    historyRef.current.pop();
    const prev = historyRef.current[historyRef.current.length - 1];
    const ctx = canvas.getContext('2d');
    ctx.putImageData(prev, 0, 0);
    setHasStrokes(historyRef.current.length > 1);
  };

  const handleSend = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokes || sending) return;
    setSending(true);
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        const file = new File([blob], `doodle_${Date.now()}.png`, { type: 'image/png' });
        await onSendDoodle(file);
        onClose();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center p-3 md:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            initial={{ scale: 0.93, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.93, opacity: 0, y: 16 }}
            className="relative w-full max-w-md bg-neo-surface border border-neo-border rounded-[28px] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 flex items-center justify-between border-b border-neo-border">
              <div className="flex items-center gap-2.5">
                <Paintbrush size={18} className="text-neo-primary" />
                <div>
                  <h3 className="text-base font-black uppercase italic tracking-tight text-neo-text">
                    Sketch &amp; Doodle
                  </h3>
                  <p className="text-[10px] text-neo-text-dim">Draw with neon or crayon ink</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = !lightPaper;
                    setLightPaper(next);
                    setColor(next ? '#111827' : '#00e5ff');
                  }}
                  title={lightPaper ? 'Switch to Dark Canvas' : 'Switch to Light Paper'}
                  className="neo-btn-icon !p-2"
                >
                  {lightPaper ? <Moon size={16} /> : <Sun size={16} />}
                </button>
                <button type="button" onClick={onClose} className="neo-btn-icon !p-2">
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Canvas */}
            <div className="p-3 bg-neo-bg/60">
              <canvas
                ref={canvasRef}
                width={520}
                height={420}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="w-full aspect-[520/420] rounded-2xl border border-neo-border touch-none cursor-crosshair shadow-inner"
              />
            </div>

            {/* Brush Tools */}
            <div className="px-4 py-3 space-y-3 border-t border-neo-border bg-neo-surface">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                  {BRUSH_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-6 h-6 rounded-full border-2 flex-shrink-0 transition-transform ${
                        color === c ? 'border-neo-primary scale-115' : 'border-white/20'
                      }`}
                      style={{ background: c }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  {BRUSH_SIZES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBrushSize(b.size)}
                      className={`w-7 h-7 rounded-lg text-[10px] font-black transition-all border ${
                        brushSize === b.size
                          ? 'bg-neo-primary text-black border-neo-primary'
                          : 'bg-neo-bg text-neo-text-dim border-neo-border'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleUndo}
                  className="px-3 py-2.5 rounded-2xl border border-neo-border text-xs font-bold text-neo-text-dim hover:text-neo-text flex items-center gap-1.5"
                >
                  <Undo2 size={14} /> Undo
                </button>
                <button
                  type="button"
                  onClick={() => fillCanvasBg(lightPaper)}
                  className="px-3 py-2.5 rounded-2xl border border-neo-border text-xs font-bold text-neo-text-dim hover:text-neo-pink flex items-center gap-1.5"
                >
                  <Trash2 size={14} /> Clear
                </button>
                <button
                  type="button"
                  disabled={!hasStrokes || sending}
                  onClick={handleSend}
                  className="flex-1 py-2.5 rounded-2xl bg-neo-primary text-black text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-40 shadow-lg shadow-neo-primary/20"
                >
                  <Send size={14} /> {sending ? 'Sending...' : 'Send Doodle'}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default DoodleModal;
