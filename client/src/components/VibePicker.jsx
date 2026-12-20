import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { moodPresets } from '../utils/themes';

const CUSTOM_VIBE_EMOJIS = ['✨', '😎', '🚀', '🎵', '📚', '🍕', '🌙', '💪'];

/**
 * Renders preset vibe pills alongside a custom emoji + text vibe form.
 */
const VibePicker = ({ currentMood = '', onSelectMood, accent = 'emerald' }) => {
  const [customEmoji, setCustomEmoji] = useState('✨');
  const [customText, setCustomText] = useState('');

  const isEmerald = accent === 'emerald';
  const activePillCls = isEmerald
    ? 'bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm shadow-emerald-500/30'
    : 'bg-neo-primary text-black border-neo-primary shadow-sm';
  const idlePillCls = isEmerald
    ? 'bg-neo-surface/85 border-neo-border text-neo-text-dim hover:border-emerald-400/50 hover:text-neo-text'
    : 'bg-neo-bg/70 text-neo-text border-neo-border hover:border-neo-primary/50';
  const submitBtnCls = isEmerald
    ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
    : 'bg-neo-primary hover:opacity-90 text-black';
  const emojiActiveCls = isEmerald
    ? 'bg-emerald-400 text-slate-950 border-emerald-400'
    : 'bg-neo-primary text-black border-neo-primary';

  const handleSaveCustom = (e) => {
    e.preventDefault();
    const trimmed = customText.trim();
    if (!trimmed) return;
    const prefix = customEmoji ? `${customEmoji} ` : '';
    onSelectMood(`${prefix}${trimmed}`.slice(0, 32));
    setCustomText('');
  };

  return (
    <div className="space-y-2.5 w-full">
      <div className="flex flex-wrap gap-1.5">
        {moodPresets.map((m) => {
          const val = m.emoji ? `${m.emoji} ${m.label}` : '';
          const active = (currentMood || '') === val;
          return (
            <motion.button
              key={m.id}
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => onSelectMood(val)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                active ? activePillCls : idlePillCls
              }`}
            >
              {m.emoji ? `${m.emoji} ${m.label}` : m.label}
            </motion.button>
          );
        })}
      </div>

      {/* Custom Vibe Creator */}
      <form onSubmit={handleSaveCustom} className="pt-2 border-t border-neo-border/60 space-y-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {CUSTOM_VIBE_EMOJIS.map((em) => {
            const selected = customEmoji === em;
            return (
              <button
                key={em}
                type="button"
                onClick={() => setCustomEmoji(selected ? '' : em)}
                className={`w-7 h-7 rounded-full text-sm flex items-center justify-center border flex-shrink-0 transition-transform active:scale-90 ${
                  selected
                    ? emojiActiveCls
                    : 'bg-neo-surface/75 border-neo-border hover:border-neo-primary/50'
                }`}
                title={selected ? 'Remove emoji prefix' : `Use ${em}`}
              >
                {em}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={customText}
            onChange={(e) => setCustomText(e.target.value.slice(0, 26))}
            placeholder="Write your own vibe..."
            className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-neo-surface border border-neo-border text-xs text-neo-text placeholder:text-neo-text-dim outline-none focus:border-neo-primary"
          />
          <motion.button
            type="submit"
            disabled={!customText.trim()}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1 flex-shrink-0 disabled:opacity-40 transition-colors ${submitBtnCls}`}
          >
            <Check size={12} />
            <span>Set</span>
          </motion.button>
        </div>
      </form>
    </div>
  );
};

export default VibePicker;
