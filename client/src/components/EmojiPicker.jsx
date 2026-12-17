import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Smile, Sticker, Clock, Trash2 } from 'lucide-react';
import { stickerPacks } from '../utils/stickers';

const CATEGORIES = [
  {
    id: 'smileys',
    label: '😀',
    title: 'Smileys',
    emojis: ['😀', '😃', '😄', '😁', '😅', '😂', '🤣', '😊', '😇', '🙂', '😉', '😍', '🥰', '😘', '😋', '😜', '🤪', '😎', '🤩', '🥳', '😏', '😔', '😢', '😭', '😤', '🤯', '😱', '😴', '🤔', '🤫']
  },
  {
    id: 'gestures',
    label: '👍',
    title: 'Gestures',
    emojis: ['👍', '👎', '👌', '✌️', '🤞', '🤟', '🤘', '👏', '🙌', '🤝', '🙏', '💪', '👋', '🤚', '✋', '🫶', '🫵', '☝️', '👇', '👉']
  },
  {
    id: 'hearts',
    label: '❤️',
    title: 'Hearts',
    emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💖', '💘', '💝', '🔥', '✨', '💫', '⭐', '🌟', '💯', '💥', '🎉', '🎊']
  },
  {
    id: 'cosmic',
    label: '🚀',
    title: 'Cosmic & Tech',
    emojis: ['🚀', '🛸', '🌌', '🪐', '🌙', '☄️', '⚡', '🔮', '🎧', '🎮', '📱', '💻', '📷', '🎵', '🎶', '☕', '🍕', '🍔', '🍿', '🏆']
  }
];

const EmojiPicker = ({ isOpen, mode = 'emojis', onModeChange, onClose, onSelect, onSelectSticker }) => {
  const [activeTab, setActiveTab] = useState('smileys');
  const [recentEmojis, setRecentEmojis] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cosmify_recent_emojis') || '[]');
    } catch {
      return [];
    }
  });
  const [recentStickers, setRecentStickers] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cosmify_recent_stickers') || '[]');
    } catch {
      return [];
    }
  });
  const [activePackId, setActivePackId] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('cosmify_recent_stickers') || '[]');
      return saved.length > 0 ? 'recent' : (stickerPacks[0]?.id || 'pack-1');
    } catch {
      return stickerPacks[0]?.id || 'pack-1';
    }
  });
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen, onClose]);

  const handlePickEmoji = (emoji) => {
    onSelect(emoji);
    setRecentEmojis((prev) => {
      const next = [emoji, ...prev.filter((e) => e !== emoji)].slice(0, 16);
      try {
        localStorage.setItem('cosmify_recent_emojis', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handlePickSticker = (stickerUrl) => {
    onSelectSticker?.(stickerUrl);
    setRecentStickers((prev) => {
      const next = [stickerUrl, ...prev.filter((s) => s !== stickerUrl)].slice(0, 20);
      try {
        localStorage.setItem('cosmify_recent_stickers', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const clearRecentStickers = () => {
    setRecentStickers([]);
    try {
      localStorage.removeItem('cosmify_recent_stickers');
    } catch {
      // ignore
    }
  };

  const currentCategory = CATEGORIES.find((c) => c.id === activeTab) || CATEGORIES[0];
  const currentPack = stickerPacks.find((p) => p.id === activePackId) || stickerPacks[0];
  const isRecentView = activePackId === 'recent';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={containerRef}
          initial={{ opacity: 0, y: 12, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.95 }}
          transition={{ duration: 0.15 }}
          className="absolute bottom-full left-0 mb-3 w-[min(21rem,calc(100vw-1.5rem))] bg-neo-surface border border-neo-border rounded-3xl shadow-2xl overflow-hidden z-50"
        >
          {/* Mode Switcher: Emojis | Stickers */}
          <div className="grid grid-cols-2 p-1.5 gap-1 border-b border-neo-border bg-neo-bg/60">
            <button
              type="button"
              onClick={() => onModeChange?.('emojis')}
              className={`py-1.5 rounded-2xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                mode === 'emojis'
                  ? 'bg-neo-primary text-black'
                  : 'text-neo-text-dim hover:text-neo-text'
              }`}
            >
              <Smile size={14} /> Emojis
            </button>
            <button
              type="button"
              onClick={() => onModeChange?.('stickers')}
              className={`py-1.5 rounded-2xl text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all ${
                mode === 'stickers'
                  ? 'bg-neo-primary text-black'
                  : 'text-neo-text-dim hover:text-neo-text'
              }`}
            >
              <Sticker size={14} /> Stickers
            </button>
          </div>

          {mode === 'emojis' ? (
            <>
              <div className="flex items-center justify-between px-3 py-2 border-b border-neo-border bg-neo-bg/30">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveTab(cat.id)}
                    title={cat.title}
                    className={`px-3 py-1.5 rounded-xl text-base transition-all ${
                      activeTab === cat.id
                        ? 'bg-neo-primary/20 scale-105'
                        : 'opacity-60 hover:opacity-100 hover:bg-neo-text/5'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="p-3 max-h-60 overflow-y-auto custom-scrollbar space-y-3">
                {recentEmojis.length > 0 && activeTab === 'smileys' && (
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-widest text-neo-text-dim mb-1.5 px-1">Recent</p>
                    <div className="grid grid-cols-8 gap-1">
                      {recentEmojis.map((emoji, idx) => (
                        <button
                          key={`recent-${idx}`}
                          type="button"
                          onClick={() => handlePickEmoji(emoji)}
                          className="h-8 rounded-lg hover:bg-neo-text/10 flex items-center justify-center text-lg transition-transform active:scale-90"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest text-neo-text-dim mb-1.5 px-1">{currentCategory.title}</p>
                  <div className="grid grid-cols-8 gap-1">
                    {currentCategory.emojis.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handlePickEmoji(emoji)}
                        className="h-8 rounded-lg hover:bg-neo-text/10 flex items-center justify-center text-lg transition-transform active:scale-90"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Sticker Pack Tray Tabs (Recently Used + Packs) */}
              <div className="flex items-center gap-1.5 px-3 py-2 border-b border-neo-border bg-neo-bg/30 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setActivePackId('recent')}
                  title="Recently Used Stickers"
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-all flex-shrink-0 ${
                    isRecentView
                      ? 'bg-neo-primary/15 border-neo-primary/40 text-neo-primary'
                      : 'border-transparent text-neo-text-dim hover:text-neo-text'
                  }`}
                >
                  <Clock size={15} />
                  <span className="text-[10px] font-bold uppercase tracking-wider">Recent</span>
                </button>
                {stickerPacks.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => setActivePackId(pack.id)}
                    title={pack.name}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-xl border transition-all flex-shrink-0 ${
                      activePackId === pack.id
                        ? 'bg-neo-primary/15 border-neo-primary/40 text-neo-text'
                        : 'border-transparent opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={pack.trayIcon} alt={pack.name} className="w-6 h-6 object-contain rounded" />
                    <span className="text-[10px] font-bold uppercase tracking-wider">{pack.name}</span>
                  </button>
                ))}
              </div>

              <div className="p-3 max-h-64 overflow-y-auto custom-scrollbar space-y-3">
                {isRecentView ? (
                  <div>
                    <div className="flex items-center justify-between mb-2 px-1">
                      <p className="text-[9px] font-black uppercase tracking-widest text-neo-text-dim">
                        Recently Used ({recentStickers.length})
                      </p>
                      {recentStickers.length > 0 && (
                        <button
                          type="button"
                          onClick={clearRecentStickers}
                          className="text-[9px] font-bold uppercase tracking-wider text-neo-pink hover:opacity-80 flex items-center gap-1"
                        >
                          <Trash2 size={10} /> Clear
                        </button>
                      )}
                    </div>
                    {recentStickers.length > 0 ? (
                      <div className="grid grid-cols-4 gap-2">
                        {recentStickers.map((url, idx) => (
                          <button
                            key={`recent-stk-${idx}`}
                            type="button"
                            onClick={() => handlePickSticker(url)}
                            className="aspect-square rounded-2xl p-1.5 hover:bg-neo-text/10 flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
                          >
                            <img src={url} alt="Sticker" loading="lazy" className="w-full h-full object-contain" />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="py-10 text-center space-y-2 opacity-60">
                        <Clock size={26} className="mx-auto text-neo-text-dim" />
                        <p className="text-[11px] font-bold uppercase tracking-wider text-neo-text-dim">No recent stickers yet</p>
                        <p className="text-[10px] text-neo-text-dim">Pick a pack above to send your first sticker.</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    {recentStickers.length > 0 && (
                      <div>
                        <p className="text-[9px] font-black uppercase tracking-widest text-neo-text-dim mb-1.5 px-1">Recently Used</p>
                        <div className="grid grid-cols-4 gap-2">
                          {recentStickers.slice(0, 8).map((url, idx) => (
                            <button
                              key={`sub-recent-${idx}`}
                              type="button"
                              onClick={() => handlePickSticker(url)}
                              className="aspect-square rounded-2xl p-1.5 hover:bg-neo-text/10 flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
                            >
                              <img src={url} alt="Sticker" loading="lazy" className="w-full h-full object-contain" />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <p className="text-[9px] font-black uppercase tracking-widest text-neo-text-dim mb-1.5 px-1">
                        {currentPack?.name} ({currentPack?.stickers?.length || 0})
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {currentPack?.stickers?.map((url) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => handlePickSticker(url)}
                            className="aspect-square rounded-2xl p-1.5 hover:bg-neo-text/10 flex items-center justify-center transition-transform hover:scale-105 active:scale-95"
                          >
                            <img src={url} alt="Sticker" loading="lazy" className="w-full h-full object-contain" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default EmojiPicker;
