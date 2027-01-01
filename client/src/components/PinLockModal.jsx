import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, ShieldCheck, Delete, X, LogOut } from 'lucide-react';
import { hashPin, verifyPin } from '../utils/pinLock';

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9']
];

const getInitialPhase = (mode) => {
  if (mode === 'setup') return 'new';
  if (mode === 'change' || mode === 'disable') return 'verify_current';
  return 'enter';
};

const PinLockModal = ({
  isOpen,
  mode = 'enter', // 'enter' | 'setup' | 'change' | 'disable'
  title,
  subtitle,
  storedHash = '',
  userId = '',
  closable = true,
  onClose,
  onVerified,
  onSavePin,
  onLogout
}) => {
  const [phase, setPhase] = useState(() => getInitialPhase(mode));
  const [digits, setDigits] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPhase(getInitialPhase(mode));
      setDigits('');
      setFirstPin('');
      setError('');
      setSaving(false);
    }
  }, [isOpen, mode]);

  const triggerError = useCallback((message) => {
    setError(message);
    setDigits('');
    setShakeKey((k) => k + 1);
  }, []);

  const handleCompleteDigits = useCallback(
    async (completed) => {
      if (saving) return;

      if (phase === 'enter') {
        if (verifyPin(completed, storedHash, userId)) {
          setError('');
          setDigits('');
          onVerified?.();
        } else {
          triggerError('Incorrect PIN. Try again.');
        }
        return;
      }

      if (phase === 'verify_current') {
        if (!verifyPin(completed, storedHash, userId)) {
          triggerError('Current PIN is incorrect.');
          return;
        }
        setError('');
        setDigits('');
        if (mode === 'disable') {
          setSaving(true);
          try {
            await onSavePin?.('');
            onClose?.();
          } finally {
            setSaving(false);
          }
        } else {
          setPhase('new');
        }
        return;
      }

      if (phase === 'new') {
        setError('');
        setFirstPin(completed);
        setDigits('');
        setPhase('confirm');
        return;
      }

      if (phase === 'confirm') {
        if (completed !== firstPin) {
          triggerError('PINs did not match. Re-enter confirm PIN.');
          return;
        }
        setError('');
        setSaving(true);
        try {
          const nextHash = hashPin(completed, userId);
          await onSavePin?.(nextHash);
          onClose?.();
        } finally {
          setSaving(false);
        }
      }
    },
    [phase, storedHash, userId, mode, firstPin, saving, onVerified, onSavePin, onClose, triggerError]
  );

  const pushDigit = useCallback(
    (d) => {
      if (saving || digits.length >= 4) return;
      const next = `${digits}${d}`;
      setError('');
      setDigits(next);
      if (next.length === 4) {
        setTimeout(() => {
          handleCompleteDigits(next);
        }, 90);
      }
    },
    [digits, saving, handleCompleteDigits]
  );

  const popDigit = useCallback(() => {
    if (saving || digits.length === 0) return;
    setError('');
    setDigits((prev) => prev.slice(0, -1));
  }, [digits.length, saving]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        popDigit();
      } else if (e.key === 'Escape' && closable && !saving) {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, pushDigit, popDigit, closable, saving, onClose]);

  const resolvedHeading = (() => {
    if (title) return title;
    if (phase === 'verify_current') {
      return mode === 'disable' ? 'Remove PIN Lock' : 'Change Cosmify PIN';
    }
    if (phase === 'new') return 'Create 4-Digit PIN';
    if (phase === 'confirm') return 'Confirm 4-Digit PIN';
    return 'Cosmify Locked';
  })();

  const resolvedSubtitle = (() => {
    if (phase === 'verify_current') return 'Enter your current 4-digit PIN';
    if (phase === 'new') return 'Choose a 4-digit PIN for App & Chat Lock';
    if (phase === 'confirm') return 'Re-enter your 4-digit PIN to confirm';
    return subtitle || 'Enter your 4-digit PIN to continue';
  })();

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[220] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => closable && !saving && onClose?.()}
            className="absolute inset-0 bg-black/85 backdrop-blur-xl"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 16 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-xs rounded-[32px] bg-neo-surface border border-neo-border shadow-[0_24px_80px_rgba(0,0,0,0.85)] p-6 text-center space-y-5"
          >
            {closable && (
              <button
                type="button"
                disabled={saving}
                onClick={() => onClose?.()}
                className="absolute top-4 right-4 p-2 rounded-full text-neo-text-dim hover:text-neo-text hover:bg-neo-text/10 transition-colors"
                title="Cancel"
              >
                <X size={18} />
              </button>
            )}

            <div className="flex flex-col items-center gap-2 pt-1">
              <div className="w-14 h-14 rounded-2xl bg-neo-primary/15 border border-neo-primary/40 flex items-center justify-center text-neo-primary shadow-lg shadow-neo-primary/20">
                {phase === 'confirm' ? <ShieldCheck size={26} /> : <Lock size={26} />}
              </div>
              <h3 className="text-lg font-black tracking-tight text-neo-text">{resolvedHeading}</h3>
              <p className="text-xs text-neo-text-dim leading-snug">{resolvedSubtitle}</p>
            </div>

            {/* 4-Dot PIN Indicator */}
            <motion.div
              key={shakeKey}
              animate={error ? { x: [-9, 9, -7, 7, -3, 3, 0] } : { x: 0 }}
              transition={{ duration: 0.35 }}
              className="flex items-center justify-center gap-4 py-2"
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < digits.length;
                return (
                  <div
                    key={idx}
                    className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                      error
                        ? 'border-rose-400 bg-rose-500/30'
                        : filled
                          ? 'border-neo-primary bg-neo-primary scale-110 shadow-[0_0_12px_rgba(0,255,213,0.45)]'
                          : 'border-neo-border bg-neo-bg/60'
                    }`}
                  />
                );
              })}
            </motion.div>

            <div className="min-h-[18px]">
              {error ? (
                <p className="text-[11px] font-bold text-rose-400">{error}</p>
              ) : saving ? (
                <p className="text-[11px] font-bold text-neo-primary">Saving PIN...</p>
              ) : null}
            </div>

            {/* 0-9 Keypad */}
            <div className="grid grid-cols-3 gap-2.5 max-w-[230px] mx-auto">
              {KEYPAD_ROWS.flat().map((num) => (
                <button
                  key={num}
                  type="button"
                  disabled={saving}
                  onClick={() => pushDigit(num)}
                  className="h-12 rounded-2xl bg-neo-bg/80 hover:bg-neo-primary/15 active:scale-95 border border-neo-border hover:border-neo-primary/40 text-lg font-black text-neo-text transition-all"
                >
                  {num}
                </button>
              ))}
              {phase === 'confirm' ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setPhase('new');
                    setFirstPin('');
                    setDigits('');
                    setError('');
                  }}
                  className="h-12 rounded-2xl bg-neo-bg/40 hover:bg-neo-bg/80 border border-neo-border/60 text-[10px] font-black uppercase tracking-wider text-neo-text-dim hover:text-neo-text transition-all"
                >
                  Reset
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() => pushDigit('0')}
                className="h-12 rounded-2xl bg-neo-bg/80 hover:bg-neo-primary/15 active:scale-95 border border-neo-border hover:border-neo-primary/40 text-lg font-black text-neo-text transition-all"
              >
                0
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={popDigit}
                className="h-12 rounded-2xl bg-neo-bg/60 hover:bg-rose-500/15 active:scale-95 border border-neo-border text-neo-text-dim hover:text-rose-400 flex items-center justify-center transition-all"
                title="Backspace"
              >
                <Delete size={19} />
              </button>
            </div>

            {onLogout && !closable && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-neo-text-dim hover:text-rose-400 transition-colors pt-1"
              >
                <LogOut size={13} />
                <span>Forgot PIN? Sign out</span>
              </button>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default PinLockModal;
