import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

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

const EmojiPicker = ({ isOpen, onClose, onSelect }) => {
  const [activeTab, setActiveTab] = useState('smileys');
  const [recent, setRecent] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cosmify_recent_emojis') || '[]');
    } catch {
      return [];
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

  const handlePick = (emoji) => {
    onSelect(emoji);
    setRecent((prev) => {
      const next = [emoji, ...prev.filter((e) => e !== emoji)].slice(0, 16);
      try {
        localStorage.setItem('cosmify_recent_emojis', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const currentCategory = CATEGORIES.find((c) => c.id === activeTab) || CATEGORIES[0];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={containerRef}
          initial={{ opacity: 0, y: 12, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.95 }}
          transition={{ duration: 0.15 }}
          className="absolute bottom-full left-0 mb-3 w-72 sm:w-80 bg-neo-surface border border-neo-border rounded-3xl shadow-2xl overflow-hidden z-50"
        >
          {/* Category Tabs */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-neo-border bg-neo-bg/40">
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

          <div className="p-3 max-h-56 overflow-y-auto custom-scrollbar space-y-3">
            {recent.length > 0 && activeTab === 'smileys' && (
              <div>
                <p className="text-[9px] font-black uppercase tracking-widest text-neo-text-dim mb-1.5 px-1">Recent</p>
                <div className="grid grid-cols-8 gap-1">
                  {recent.map((emoji, idx) => (
                    <button
                      key={`recent-${idx}`}
                      type="button"
                      onClick={() => handlePick(emoji)}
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
                    onClick={() => handlePick(emoji)}
                    className="h-8 rounded-lg hover:bg-neo-text/10 flex items-center justify-center text-lg transition-transform active:scale-90"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default EmojiPicker;
