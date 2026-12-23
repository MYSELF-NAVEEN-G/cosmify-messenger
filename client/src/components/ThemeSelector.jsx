import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check, Sparkles } from 'lucide-react';
import { themes } from '../utils/themes';
import { useChat } from '../context/ChatContext';
import WallpaperPicker from './WallpaperPicker';

const ThemeEmblem = ({ theme }) => {
  const { id, primary: color = '#ffffff', bgImage, name } = theme || {};
  if (bgImage) {
    return (
      <img
        src={bgImage}
        alt={name || id}
        className="w-full h-full object-cover object-top"
      />
    );
  }
  switch (id) {
    case 'pokemon':
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
          <circle cx="18" cy="18" r="14" stroke={color} strokeWidth="2.2" />
          <path d="M4 18h9a5 5 0 0 0 10 0h9" stroke={color} strokeWidth="2.2" />
          <circle cx="18" cy="18" r="3" fill="#ef4444" stroke={color} strokeWidth="1.5" />
        </svg>
      );
    case 'ben10':
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
          <circle cx="18" cy="18" r="14" stroke="#39ff14" strokeWidth="2.2" />
          <path d="M10 10l8 8 8-8M10 26l8-8 8 8" stroke="#39ff14" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'dragon-booster':
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
          <path d="M18 4l9 13-9 15-9-15z" stroke="#f59e0b" strokeWidth="2.2" fill="rgba(255,69,0,0.25)" />
          <circle cx="18" cy="17" r="3" fill="#38bdf8" />
        </svg>
      );
    case 'doraemon':
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
          <circle cx="18" cy="18" r="12" fill="#facc15" stroke="#0c2d48" strokeWidth="2" />
          <line x1="6" y1="18" x2="30" y2="18" stroke="#0c2d48" strokeWidth="2" />
          <circle cx="18" cy="23" r="2.2" fill="#e11d48" />
        </svg>
      );
    case 'shinchan':
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
          <polygon
            points="18,4 22,13 32,14 25,21 27,31 18,26 9,31 11,21 4,14 14,13"
            fill="#facc15"
            stroke="#dc2626"
            strokeWidth="2"
          />
        </svg>
      );
    case 'naruto':
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
          <path
            d="M18 11a7 7 0 1 1-7 7c0-6 6-11 12-11s10 5 10 11-5 13-15 13"
            stroke="#ff6b00"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'dbz':
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
          <circle cx="18" cy="18" r="13" fill="rgba(250,204,21,0.2)" stroke="#facc15" strokeWidth="2.2" />
          <circle cx="14" cy="14" r="2" fill="#f97316" />
          <circle cx="22" cy="14" r="2" fill="#f97316" />
          <circle cx="14" cy="22" r="2" fill="#f97316" />
          <circle cx="22" cy="22" r="2" fill="#f97316" />
        </svg>
      );
    case 'spiderman':
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
          <polygon points="18,5 28,11 31,21 24,30 12,30 5,21 8,11" stroke="#ff1e42" strokeWidth="2" />
          <path d="M18 5v25M6 15l24 6M30 15L6 21" stroke="#00e5ff" strokeWidth="1.4" />
        </svg>
      );
    default:
      return <Sparkles size={20} style={{ color }} />;
  }
};

const HIDDEN_THEME_CATEGORIES = new Set(['avengers', 'classic']);

const ThemeSelector = ({ isOpen, onClose, currentTheme, onSelectTheme }) => {
  const { user, updateSettings } = useChat();
  const [filter, setFilter] = useState('all'); // 'all' | 'bts' | 'celeb' | 'anime' | 'wallpapers'

  const visibleThemes = themes.filter((t) => !HIDDEN_THEME_CATEGORIES.has(t.category));
  const filteredThemes = visibleThemes.filter((t) => filter === 'all' || t.category === filter);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 md:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            initial={{ scale: 0.92, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0, y: 20 }}
            className="relative w-full max-w-2xl max-h-[88dvh] flex flex-col neo-glass rounded-[32px] overflow-hidden border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.8)]"
          >
            {/* Header */}
            <div className="px-6 md:px-8 py-5 flex items-center justify-between border-b border-neo-border flex-shrink-0">
              <div>
                <h3 className="text-lg md:text-xl font-black uppercase italic tracking-tight text-neo-text">
                  Cosmify Themes
                </h3>
                <p className="text-[11px] text-neo-text-dim">
                  BTS ARMY, celebs & cartoon/anime hero wallpapers
                </p>
              </div>
              <button type="button" onClick={onClose} className="neo-btn-icon !p-2">
                <X size={20} />
              </button>
            </div>

            {/* Category Filter Tabs */}
            <div className="px-6 md:px-8 pt-3 pb-2 border-b border-neo-border bg-neo-bg/40 flex-shrink-0 space-y-1.5">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar touch-pan-x">
                {[
                  { id: 'all', label: `All (${visibleThemes.length})` },
                  { id: 'bts', label: 'BTS ARMY 💜' },
                  { id: 'celeb', label: 'Celebs & Dhoni ⭐' },
                  { id: 'anime', label: 'Hero & Anime' },
                  { id: 'wallpapers', label: 'Wallpaper & Photo' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider whitespace-nowrap transition-all border ${
                      filter === tab.id
                        ? 'bg-neo-primary text-black border-neo-primary'
                        : 'bg-neo-surface text-neo-text-dim border-neo-border hover:text-neo-text'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-neo-text-dim/80 text-right">
                ← Swipe to left for more
              </p>
            </div>

            {filter === 'wallpapers' ? (
              <div className="flex-1 min-h-0 overflow-y-auto p-5 md:p-6 custom-scrollbar">
                <WallpaperPicker user={user} updateSettings={updateSettings} />
              </div>
            ) : (
            <div className="flex-1 min-h-0 overflow-y-auto p-5 md:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 custom-scrollbar">
              {filteredThemes.map((theme) => {
                const isSelected = currentTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectTheme(theme.id)}
                    className={`relative group rounded-3xl overflow-hidden p-4 border-2 text-left transition-all duration-200 flex flex-col justify-between min-h-[138px] ${
                      isSelected
                        ? 'border-neo-cyan ring-2 ring-neo-cyan/30 scale-[0.99]'
                        : 'border-neo-border hover:border-neo-primary/60'
                    }`}
                    style={
                      theme.bgImage
                        ? { backgroundImage: `url("${theme.bgImage}")`, backgroundSize: 'cover', backgroundPosition: 'center top' }
                        : { background: theme.preview }
                    }
                  >
                    {theme.bgImage && (
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/55 pointer-events-none" />
                    )}
                    {/* Top Row: Emblem + Selection Check */}
                    <div className="flex items-start justify-between gap-2 relative z-10">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-2xl bg-black/25 backdrop-blur-sm border border-white/15 flex items-center justify-center flex-shrink-0 overflow-hidden">
                          <ThemeEmblem theme={theme} />
                        </div>
                        <div className="min-w-0">
                          <p
                            className="text-sm font-black tracking-tight truncate"
                            style={{ color: theme.type === 'light' ? '#0f172a' : '#ffffff' }}
                          >
                            {theme.name}
                          </p>
                          <p
                            className="text-[10px] font-medium truncate opacity-80"
                            style={{ color: theme.type === 'light' ? '#334155' : '#e2e8f0' }}
                          >
                            {theme.tagline}
                          </p>
                        </div>
                      </div>

                      {isSelected && (
                        <div className="w-6 h-6 rounded-full bg-neo-cyan flex items-center justify-center shadow-lg flex-shrink-0">
                          <Check size={14} className="text-black" />
                        </div>
                      )}
                    </div>

                    {/* Mini Live Chat Bubbles Preview */}
                    <div className="mt-3 space-y-1.5 relative z-10 pointer-events-none">
                      <div className="flex justify-start">
                        <span
                          className="px-2.5 py-1 rounded-xl rounded-bl-sm text-[10px] font-semibold shadow-sm border border-black/10"
                          style={{ background: theme.msgOther, color: theme.text }}
                        >
                          Hey! Ready?
                        </span>
                      </div>
                      <div className="flex justify-end">
                        <span
                          className="px-2.5 py-1 rounded-xl rounded-br-sm text-[10px] font-semibold shadow-sm"
                          style={{
                            background: theme.msgOwn,
                            color: theme.type === 'light' ? theme.text : '#ffffff',
                            borderLeft: `3px solid ${theme.primary}`
                          }}
                        >
                          Let&apos;s go! ⚡
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            )}

            {/* Footer */}
            <div className="px-6 py-4 text-center text-neo-text-dim border-t border-neo-border bg-neo-bg/40 flex-shrink-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em]">
                Tip: Keep Chat Wallpaper on &quot;Theme Artwork&quot; for matching hero backdrops
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default ThemeSelector;
