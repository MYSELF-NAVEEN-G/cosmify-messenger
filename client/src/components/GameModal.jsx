import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Gamepad2,
  Swords,
  Grid3X3,
  Sparkles,
  Flame,
  SpellCheck,
  Puzzle,
  Zap,
  Scale,
  Hash
} from 'lucide-react';
import { ARCADE_GAMES } from '../utils/games';

const GAME_ICON_MAP = {
  quiz: {
    icon: Puzzle,
    accent: 'text-slate-950',
    iconBg: 'bg-amber-400 border-amber-300',
    cardCls: 'bg-amber-500/15 border-amber-400/50 hover:border-amber-400 hover:bg-amber-500/20',
    badgeCls: 'bg-amber-400 text-slate-950'
  },
  math: {
    icon: Zap,
    accent: 'text-slate-950',
    iconBg: 'bg-cyan-400 border-cyan-300',
    cardCls: 'bg-cyan-500/15 border-cyan-400/50 hover:border-cyan-400 hover:bg-cyan-500/20',
    badgeCls: 'bg-cyan-400 text-slate-950'
  },
  wyr: {
    icon: Scale,
    accent: 'text-white',
    iconBg: 'bg-violet-500 border-violet-400',
    cardCls: 'bg-violet-500/15 border-violet-400/50 hover:border-violet-400 hover:bg-violet-500/20',
    badgeCls: 'bg-violet-500 text-white'
  },
  guess: {
    icon: Hash,
    accent: 'text-slate-950',
    iconBg: 'bg-emerald-400 border-emerald-300',
    cardCls: 'bg-emerald-500/15 border-emerald-400/50 hover:border-emerald-400 hover:bg-emerald-500/20',
    badgeCls: 'bg-emerald-400 text-slate-950'
  },
  ttt: {
    icon: Grid3X3,
    accent: 'text-white',
    iconBg: 'bg-sky-500 border-sky-400',
    cardCls: 'bg-sky-500/15 border-sky-400/50 hover:border-sky-400 hover:bg-sky-500/20',
    badgeCls: 'bg-sky-500 text-white'
  },
  rps: {
    icon: Swords,
    accent: 'text-white',
    iconBg: 'bg-rose-500 border-rose-400',
    cardCls: 'bg-rose-500/15 border-rose-400/50 hover:border-rose-400 hover:bg-rose-500/20',
    badgeCls: 'bg-rose-500 text-white'
  },
  memory: {
    icon: Sparkles,
    accent: 'text-white',
    iconBg: 'bg-fuchsia-500 border-fuchsia-400',
    cardCls: 'bg-fuchsia-500/15 border-fuchsia-400/50 hover:border-fuchsia-400 hover:bg-fuchsia-500/20',
    badgeCls: 'bg-fuchsia-500 text-white'
  },
  tod: {
    icon: Flame,
    accent: 'text-white',
    iconBg: 'bg-pink-500 border-pink-400',
    cardCls: 'bg-pink-500/15 border-pink-400/50 hover:border-pink-400 hover:bg-pink-500/20',
    badgeCls: 'bg-pink-500 text-white'
  }
};

const GameModal = ({ isOpen, onClose, onStartGame }) => {
  const [customWord, setCustomWord] = useState('');

  const handleLaunchHangman = (e) => {
    e.preventDefault();
    const cleaned = customWord.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 12);
    onStartGame('hangman', { customWord: cleaned });
    setCustomWord('');
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 md:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            initial={{ scale: 0.92, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0, y: 16 }}
            className="relative w-full max-w-md max-h-[85dvh] flex flex-col bg-neo-surface border border-neo-border rounded-[28px] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 flex items-center justify-between border-b border-neo-border bg-neo-surface flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-500 flex items-center justify-center text-white shadow">
                  <Gamepad2 size={17} />
                </div>
                <div>
                  <h3 className="text-base font-black uppercase italic tracking-tight text-neo-text">
                    Cosmify Arcade
                  </h3>
                  <p className="text-[10px] text-neo-text-dim">Live multiplayer mini-games in chat</p>
                </div>
              </div>
              <button type="button" onClick={onClose} className="neo-btn-icon !p-2">
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5 custom-scrollbar">
              {ARCADE_GAMES.filter((g) => g.id !== 'hangman').map((g, idx) => {
                const cfg = GAME_ICON_MAP[g.id] || {
                  icon: Gamepad2,
                  accent: 'text-black',
                  iconBg: 'bg-neo-primary border-neo-primary',
                  cardCls: 'bg-neo-bg/60 border-neo-border hover:border-neo-primary/60',
                  badgeCls: 'bg-neo-primary text-black'
                };
                const Icon = cfg.icon;
                return (
                  <motion.button
                    key={g.id}
                    type="button"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 26, delay: idx * 0.03 }}
                    whileHover={{ x: 4, scale: 1.01 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      onStartGame(g.id);
                      onClose();
                    }}
                    className={`w-full p-3.5 rounded-2xl border text-left flex items-center gap-3.5 transition-all group shadow-sm ${cfg.cardCls}`}
                  >
                    <div className={`w-10 h-10 rounded-2xl border flex items-center justify-center flex-shrink-0 group-hover:scale-110 transition-transform ${cfg.iconBg}`}>
                      <Icon size={19} className={cfg.accent} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-neo-text truncate">{g.title}</p>
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${cfg.badgeCls}`}>
                          {g.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-neo-text-dim mt-0.5 truncate">{g.desc}</p>
                    </div>
                  </motion.button>
                );
              })}

              {/* Word Guess / Hangman Launcher */}
              <form
                onSubmit={handleLaunchHangman}
                className="p-3.5 rounded-2xl bg-lime-500/15 border border-lime-400/50 space-y-2.5"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-lime-400 border border-lime-300 flex items-center justify-center flex-shrink-0">
                    <SpellCheck size={19} className="text-slate-950" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-neo-text">Word Guess Duel</p>
                      <span className="px-2 py-0.5 rounded-full bg-lime-400 text-slate-950 text-[9px] font-black uppercase">
                        Puzzle
                      </span>
                    </div>
                    <p className="text-[11px] text-neo-text-dim">Leave blank for random anime/cosmic word</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customWord}
                    onChange={(e) => setCustomWord(e.target.value.replace(/[^a-zA-Z]/g, '').slice(0, 12))}
                    placeholder="Optional secret word (e.g. PIKACHU)..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-neo-surface border border-neo-border text-xs text-neo-text placeholder:text-neo-text-dim outline-none focus:border-lime-400 uppercase"
                  />
                  <motion.button
                    type="submit"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.94 }}
                    className="px-3.5 py-2 rounded-xl bg-lime-400 text-slate-950 text-xs font-black uppercase tracking-wider flex-shrink-0 shadow"
                  >
                    Start
                  </motion.button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default GameModal;
