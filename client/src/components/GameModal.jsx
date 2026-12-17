import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Gamepad2,
  Swords,
  Grid3X3,
  CircleDot,
  Sparkles,
  Flame,
  SpellCheck
} from 'lucide-react';

const GameModal = ({ isOpen, onClose, onStartGame }) => {
  const [customWord, setCustomWord] = useState('');

  const games = [
    {
      id: 'c4',
      title: 'Connect 4 Arena',
      subtitle: '7×6 falling disc strategy (🔴 vs 🟡)',
      icon: CircleDot,
      accent: 'text-amber-400',
      badge: 'Strategy'
    },
    {
      id: 'ttt',
      title: 'Tic-Tac-Toe Duel',
      subtitle: 'Classic 3×3 X & O battle inside chat',
      icon: Grid3X3,
      accent: 'text-neo-cyan',
      badge: '2 Players'
    },
    {
      id: 'rps',
      title: 'Rock Paper Scissors',
      subtitle: 'Secretly lock moves — reveals when both pick!',
      icon: Swords,
      accent: 'text-neo-primary',
      badge: 'Quick Clash'
    },
    {
      id: 'memory',
      title: 'Cosmic Memory Flip',
      subtitle: '4×3 emoji pair matching — highest score wins!',
      icon: Sparkles,
      accent: 'text-neo-purple',
      badge: 'Brain'
    },
    {
      id: 'tod',
      title: 'Truth or Dare',
      subtitle: 'Draw fun prompts & dare your friend live',
      icon: Flame,
      accent: 'text-neo-pink',
      badge: 'Party'
    }
  ];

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
            <div className="px-5 py-4 flex items-center justify-between border-b border-neo-border flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <Gamepad2 size={18} className="text-neo-primary" />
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
              {games.map((g) => {
                const Icon = g.icon;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      onStartGame(g.id);
                      onClose();
                    }}
                    className="w-full p-3.5 rounded-2xl bg-neo-bg/60 border border-neo-border hover:border-neo-primary/60 text-left flex items-center gap-3.5 transition-all group"
                  >
                    <div className="w-10 h-10 rounded-2xl bg-neo-surface border border-neo-border flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                      <Icon size={19} className={g.accent} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-neo-text truncate">{g.title}</p>
                        <span className="px-2 py-0.5 rounded-full bg-neo-primary/15 text-neo-primary text-[9px] font-black uppercase">
                          {g.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-neo-text-dim mt-0.5 truncate">{g.subtitle}</p>
                    </div>
                  </button>
                );
              })}

              {/* Word Guess / Hangman Launcher */}
              <form
                onSubmit={handleLaunchHangman}
                className="p-3.5 rounded-2xl bg-neo-bg/60 border border-neo-border space-y-2.5"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-neo-surface border border-neo-border flex items-center justify-center flex-shrink-0">
                    <SpellCheck size={19} className="text-emerald-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-neo-text">Word Guess Duel</p>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 text-emerald-400 text-[9px] font-black uppercase">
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
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-neo-surface border border-neo-border text-xs text-neo-text placeholder:text-neo-text-dim outline-none focus:border-neo-primary uppercase"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-neo-primary text-black text-xs font-black uppercase tracking-wider flex-shrink-0 hover:opacity-90"
                  >
                    Start
                  </button>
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
