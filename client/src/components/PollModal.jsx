import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Trash2, BarChart2 } from 'lucide-react';

const PollModal = ({ isOpen, onClose, onCreatePoll }) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setQuestion('');
      setOptions(['', '']);
      setAllowMultiple(false);
      setError('');
    }
  }, [isOpen]);

  const handleAddOption = () => {
    if (options.length >= 5) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (idx) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanQ = question.trim();
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);

    if (!cleanQ) {
      setError('Please enter a poll question.');
      return;
    }
    if (cleanOpts.length < 2) {
      setError('Add at least 2 non-empty options.');
      return;
    }

    onCreatePoll({
      question: cleanQ,
      allowMultiple,
      options: cleanOpts.map((text, idx) => ({
        id: `opt_${idx}_${Date.now()}`,
        text,
        votes: []
      }))
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[210] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-md"
          />

          <motion.form
            onSubmit={handleSubmit}
            initial={{ scale: 0.92, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0, y: 12 }}
            className="relative w-full max-w-md rounded-[32px] bg-neo-surface border border-neo-border p-6 shadow-2xl space-y-5 z-10"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-neo-primary/15 text-neo-primary">
                  <BarChart2 size={18} />
                </div>
                <h3 className="text-lg font-black uppercase italic tracking-tight text-neo-text">
                  Create Poll
                </h3>
              </div>
              <button type="button" onClick={onClose} className="neo-btn-icon !p-1.5">
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neo-text-dim ml-1">
                Question
              </label>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                maxLength={140}
                placeholder="Ask something..."
                autoFocus
                className="w-full bg-neo-bg border border-neo-border focus:border-neo-primary rounded-2xl px-4 py-3 text-sm text-neo-text outline-none transition-colors"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase tracking-[0.2em] text-neo-text-dim ml-1">
                  Options ({options.length}/5)
                </label>
                {options.length < 5 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="text-[10px] font-black uppercase tracking-wider text-neo-primary flex items-center gap-1 hover:opacity-80"
                  >
                    <Plus size={12} /> Add Option
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-52 overflow-y-auto custom-scrollbar pr-1">
                {options.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOptions((prev) => prev.map((item, i) => (i === idx ? val : item)));
                      }}
                      maxLength={80}
                      placeholder={`Option ${idx + 1}`}
                      className="flex-1 bg-neo-bg border border-neo-border focus:border-neo-primary rounded-xl px-3.5 py-2.5 text-sm text-neo-text outline-none transition-colors"
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        className="p-2 rounded-xl text-neo-text-dim hover:text-neo-pink transition-colors"
                        title="Remove option"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAllowMultiple((prev) => !prev)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-neo-bg/60 border border-neo-border text-left"
            >
              <span className="text-xs font-semibold text-neo-text">Allow multiple answers</span>
              <div className={`w-10 h-5 rounded-full transition-colors p-0.5 ${allowMultiple ? 'bg-neo-primary' : 'bg-neo-border'}`}>
                <div className={`w-4 h-4 rounded-full bg-white transition-transform ${allowMultiple ? 'translate-x-5' : 'translate-x-0'}`} />
              </div>
            </button>

            {error && (
              <p className="text-xs font-bold text-neo-pink text-center">{error}</p>
            )}

            <button
              type="submit"
              className="w-full py-3.5 rounded-2xl bg-neo-primary text-black text-xs font-black uppercase tracking-[0.2em] hover:opacity-90 transition-opacity"
            >
              Send Poll
            </button>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
};

export default PollModal;
