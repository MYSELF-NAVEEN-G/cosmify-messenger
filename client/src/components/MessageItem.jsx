import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useChat } from '../context/ChatContext';
import { Check, CheckCheck, Clock, X, Reply, Copy, Trash2, Play, Pause } from 'lucide-react';

const formatDuration = (secs) => {
  const s = Math.max(0, Math.round(secs || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
};

const highlightText = (text, query) => {
  if (!query || !query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    regex.test(part) ? (
      <mark key={idx} className="bg-amber-400/40 text-inherit rounded px-0.5">
        {part}
      </mark>
    ) : (
      part
    )
  );
};

const MessageItem = ({
  message,
  isOwn,
  isGroup,
  searchQuery,
  isHighlightedMatch,
  onReply,
  onDelete,
  onScrollToMessage
}) => {
  const { user } = useChat();
  const [lightbox, setLightbox] = useState(false);
  const [copied, setCopied] = useState(false);

  // Audio player state
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioDuration, setAudioDuration] = useState(message.audioDuration || 0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => {
      if (audio.duration && !Number.isNaN(audio.duration)) {
        setAudioProgress((audio.currentTime / audio.duration) * 100);
      }
    };
    const onMeta = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setAudioDuration(audio.duration);
      }
    };
    const onEnd = () => {
      setIsPlaying(false);
      setAudioProgress(0);
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnd);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnd);
    };
  }, [message.audioUrl]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => setIsPlaying(true)).catch(console.error);
    }
  };

  const handleCopy = () => {
    if (!message.text) return;
    navigator.clipboard.writeText(message.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const parsedDate = message.createdAt ? new Date(message.createdAt) : new Date();
  const time = !Number.isNaN(parsedDate.getTime())
    ? parsedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '';

  const senderNameColor = user?.nameColor || 'var(--color-neo-secondary)';

  const isStickerOnly = Boolean(message.stickerUrl && !message.text && !message.imageUrl && !message.audioUrl);

  return (
    <>
      <motion.div
        id={`msg-${message._id}`}
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', damping: 18, stiffness: 160 }}
        className={`flex w-full mb-2 md:mb-3 group relative ${isOwn ? 'justify-end pl-6 md:pl-24' : 'justify-start pr-6 md:pr-24'}`}
      >
        <div
          className={`relative max-w-[82%] md:max-w-2xl transition-all duration-200 ${
            isStickerOnly
              ? `px-1 py-1 ${isHighlightedMatch ? 'ring-2 ring-amber-400 rounded-2xl' : ''} ${isOwn ? 'ml-auto' : ''}`
              : `px-4 md:px-5 py-3 shadow-sm border ${
                  isHighlightedMatch
                    ? 'ring-2 ring-amber-400 border-amber-400'
                    : isOwn
                    ? 'ml-auto border-transparent'
                    : 'border-neo-border'
                }`
          }`}
          style={
            isStickerOnly
              ? { color: 'var(--color-neo-text)' }
              : {
                  background: isOwn ? 'var(--color-neo-msg-own)' : 'var(--color-neo-msg-other)',
                  color: 'var(--color-neo-text)',
                  borderRadius: `${user?.messageCorners ?? 16}px`,
                  borderBottomRightRadius: isOwn ? '4px' : `${user?.messageCorners ?? 16}px`,
                  borderBottomLeftRadius: !isOwn ? '4px' : `${user?.messageCorners ?? 16}px`
                }
          }
        >
          {/* Quick Action Pills on Hover */}
          <div
            className={`absolute top-1.5 ${
              isOwn ? '-left-20 md:-left-24' : '-right-16 md:-right-20'
            } flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity z-20`}
          >
            {onReply && (
              <button
                type="button"
                onClick={() => onReply(message)}
                title="Reply"
                className="p-1.5 rounded-full bg-neo-surface/90 border border-neo-border text-neo-text-dim hover:text-neo-primary shadow-md"
              >
                <Reply size={13} />
              </button>
            )}
            {message.text && (
              <button
                type="button"
                onClick={handleCopy}
                title={copied ? 'Copied!' : 'Copy'}
                className="p-1.5 rounded-full bg-neo-surface/90 border border-neo-border text-neo-text-dim hover:text-neo-primary shadow-md"
              >
                {copied ? <Check size={13} className="text-neo-primary" /> : <Copy size={13} />}
              </button>
            )}
            {isOwn && onDelete && message.status !== 'sending' && (
              <button
                type="button"
                onClick={() => onDelete(message)}
                title="Delete message"
                className="p-1.5 rounded-full bg-neo-surface/90 border border-neo-border text-neo-text-dim hover:text-neo-pink shadow-md"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>

          {/* Sender Name (shown in groups or incoming messages) */}
          {(!isOwn && (isGroup || message.senderName)) && (
            <div className="flex items-center gap-2 mb-1.5">
              <span
                className="text-[10px] font-black uppercase tracking-[0.18em] transition-colors"
                style={{ color: senderNameColor }}
              >
                {message.senderName || 'Cosmify User'}
              </span>
            </div>
          )}

          {/* Quoted Reply Block */}
          {message.replyTo && (
            <button
              type="button"
              onClick={() => onScrollToMessage?.(message.replyTo._id)}
              className="w-full text-left mb-2.5 pl-3 pr-2.5 py-1.5 rounded-xl bg-black/20 border-l-2 border-neo-primary hover:bg-black/30 transition-colors"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-neo-primary truncate">
                {message.replyTo.senderName || 'Message'}
              </p>
              <p className="text-xs opacity-75 truncate">
                {message.replyTo.text || (message.replyTo.stickerUrl ? '✨ Sticker' : message.replyTo.imageUrl ? '📷 Photo' : message.replyTo.audioUrl ? '🎤 Voice message' : 'Message')}
              </p>
            </button>
          )}

          {/* Sticker Attachment */}
          {message.stickerUrl && (
            <div className="my-0.5">
              <img
                src={message.stickerUrl}
                alt="Sticker"
                className="w-36 h-36 md:w-44 md:h-44 object-contain select-none drop-shadow-md"
              />
            </div>
          )}

          {/* Image Attachment */}
          {message.imageUrl && (
            <div className="mb-2 -mx-1">
              <img
                src={message.imageUrl}
                alt="Shared image"
                onClick={() => setLightbox(true)}
                className="w-full max-w-[280px] rounded-xl object-cover cursor-zoom-in hover:opacity-95 transition-opacity"
                style={{ borderRadius: `${Math.max(8, (user?.messageCorners ?? 16) - 4)}px` }}
              />
            </div>
          )}

          {/* Voice / Audio Message */}
          {message.audioUrl && (
            <div className="flex items-center gap-3 min-w-[210px] sm:min-w-[240px] py-1">
              <audio ref={audioRef} src={message.audioUrl} preload="metadata" />
              <button
                type="button"
                onClick={togglePlay}
                className="w-9 h-9 rounded-full bg-neo-primary text-black flex items-center justify-center flex-shrink-0 hover:scale-105 active:scale-95 transition-transform"
              >
                {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
              </button>
              <div className="flex-1 space-y-1.5">
                <div
                  className="h-1.5 bg-neo-text/20 rounded-full overflow-hidden cursor-pointer"
                  onClick={(e) => {
                    const audio = audioRef.current;
                    if (!audio || !audio.duration) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    audio.currentTime = pct * audio.duration;
                  }}
                >
                  <div
                    className="h-full bg-neo-primary rounded-full transition-all duration-100"
                    style={{ width: `${audioProgress}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] font-mono opacity-70">
                  <span>Voice note</span>
                  <span>{formatDuration(audioDuration)}</span>
                </div>
              </div>
            </div>
          )}

          {/* Text Content */}
          {message.text && (
            <p className="text-[14px] md:text-[15px] leading-relaxed font-light tracking-wide whitespace-pre-wrap break-words">
              {highlightText(message.text, searchQuery)}
            </p>
          )}

          {/* Timestamp & Status */}
          <div className={`${isStickerOnly ? 'mt-1 inline-flex float-right px-2 py-0.5 rounded-full bg-neo-surface/80 border border-neo-border' : 'mt-2 flex opacity-65'} items-center justify-end gap-2`}>
            <span className="text-[9px] font-bold tracking-widest text-neo-text-dim uppercase">
              {time}
            </span>
            {isOwn && (
              <span className="transition-all duration-300">
                {message.status === 'sending' ? (
                  <Clock size={10} className="animate-spin text-neo-primary" />
                ) : message.status === 'seen' ? (
                  <CheckCheck size={12} className="text-neo-cyan" />
                ) : (
                  <Check size={12} className="text-neo-text-dim" />
                )}
              </span>
            )}
          </div>
        </div>
      </motion.div>

      {/* Lightbox */}
      <AnimatePresence>
        {lightbox && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightbox(false)}
            className="fixed inset-0 z-[200] bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
          >
            <button
              type="button"
              onClick={() => setLightbox(false)}
              className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 transition-colors"
            >
              <X size={24} />
            </button>
            <motion.img
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.8 }}
              src={message.imageUrl}
              alt="Full size"
              className="max-w-full max-h-full rounded-2xl object-contain shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default MessageItem;
