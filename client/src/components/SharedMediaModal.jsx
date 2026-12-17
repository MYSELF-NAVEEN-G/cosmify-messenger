import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Image as ImageIcon, Link2, Star, ExternalLink, ArrowUpRight } from 'lucide-react';

const SharedMediaModal = ({
  isOpen,
  onClose,
  messages = [],
  currentUserId,
  onJumpToMessage
}) => {
  const [tab, setTab] = useState('media'); // 'media' | 'links' | 'starred'

  const mediaMessages = useMemo(
    () => messages.filter((m) => (m.type === 'image' || m.imageUrl) && (m.imageUrl || m.mediaUrl)).reverse(),
    [messages]
  );

  const linkItems = useMemo(() => {
    const items = [];
    const regex = /https?:\/\/[^\s<>"{}|\\^`[\]]+/g;
    messages.forEach((m) => {
      if (typeof m.text !== 'string') return;
      const matches = m.text.match(regex);
      if (matches) {
        matches.forEach((url) => {
          items.push({ id: `${m._id}_${url}`, msgId: m._id, url, text: m.text });
        });
      }
    });
    return items.reverse();
  }, [messages]);

  const starredMessages = useMemo(
    () => messages.filter((m) => Array.isArray(m.starredBy) && m.starredBy.includes(currentUserId)).reverse(),
    [messages, currentUserId]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[115] flex items-center justify-center p-3 md:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
          />

          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 16 }}
            className="relative w-full max-w-lg max-h-[82dvh] flex flex-col bg-neo-surface border border-neo-border rounded-3xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 flex items-center justify-between border-b border-neo-border">
              <div>
                <h3 className="text-base font-black uppercase italic tracking-tight text-neo-text">
                  Shared Hub
                </h3>
                <p className="text-[11px] text-neo-text-dim">Photos, links &amp; starred messages</p>
              </div>
              <button type="button" onClick={onClose} className="neo-btn-icon !p-2">
                <X size={18} />
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-2.5 border-b border-neo-border bg-neo-bg/40">
              {[
                { id: 'media', label: `Photos (${mediaMessages.length})`, icon: ImageIcon },
                { id: 'links', label: `Links (${linkItems.length})`, icon: Link2 },
                { id: 'starred', label: `Starred (${starredMessages.length})`, icon: Star }
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`py-2 px-2 rounded-2xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all ${
                      active ? 'bg-neo-primary text-black' : 'text-neo-text-dim hover:text-neo-text bg-neo-surface/60'
                    }`}
                  >
                    <Icon size={13} />
                    <span className="truncate">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Content */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 custom-scrollbar">
              {tab === 'media' && (
                mediaMessages.length > 0 ? (
                  <div className="grid grid-cols-3 gap-2">
                    {mediaMessages.map((m) => (
                      <button
                        key={m._id}
                        type="button"
                        onClick={() => {
                          onJumpToMessage?.(m._id);
                          onClose();
                        }}
                        className="aspect-square rounded-2xl overflow-hidden border border-neo-border hover:border-neo-primary transition-all bg-black/30 group relative"
                      >
                        <img
                          src={m.imageUrl || m.mediaUrl}
                          alt="Shared media"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="py-14 text-center text-neo-text-dim text-xs">
                    No photos shared in this chat yet.
                  </div>
                )
              )}

              {tab === 'links' && (
                linkItems.length > 0 ? (
                  <div className="space-y-2.5">
                    {linkItems.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-2xl bg-neo-bg/60 border border-neo-border flex items-center justify-between gap-3"
                      >
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 min-w-0 text-xs font-medium text-neo-cyan hover:underline truncate flex items-center gap-2"
                        >
                          <ExternalLink size={14} className="flex-shrink-0" />
                          <span className="truncate">{item.url}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToMessage?.(item.msgId);
                            onClose();
                          }}
                          className="px-2.5 py-1 rounded-xl bg-neo-surface border border-neo-border text-[10px] font-bold text-neo-text-dim hover:text-neo-primary flex items-center gap-1 flex-shrink-0"
                        >
                          Jump <ArrowUpRight size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-14 text-center text-neo-text-dim text-xs">
                    No links shared in this chat yet.
                  </div>
                )
              )}

              {tab === 'starred' && (
                starredMessages.length > 0 ? (
                  <div className="space-y-2.5">
                    {starredMessages.map((m) => (
                      <button
                        key={m._id}
                        type="button"
                        onClick={() => {
                          onJumpToMessage?.(m._id);
                          onClose();
                        }}
                        className="w-full p-3 rounded-2xl bg-neo-bg/60 border border-neo-border hover:border-neo-primary/50 text-left transition-all flex items-start justify-between gap-3"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-400 mb-1">
                            <Star size={11} className="fill-amber-400" />
                            <span>Starred Message</span>
                          </div>
                          <p className="text-xs text-neo-text line-clamp-2 break-words">
                            {m.poll?.question
                              ? `📊 Poll: ${m.poll.question}`
                              : (m.type === 'image' || m.imageUrl)
                              ? '📷 Photo'
                              : (m.type === 'sticker' || m.stickerUrl)
                              ? '🎨 Sticker'
                              : (m.type === 'audio' || m.audioUrl)
                              ? '🎤 Voice Message'
                              : m.text}
                          </p>
                        </div>
                        <ArrowUpRight size={16} className="text-neo-text-dim flex-shrink-0 mt-1" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="py-14 text-center text-neo-text-dim text-xs">
                    Tap any message and press ⭐ Star to bookmark it here.
                  </div>
                )
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default SharedMediaModal;
