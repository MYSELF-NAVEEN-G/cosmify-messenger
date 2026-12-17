import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useChat } from '../context/ChatContext';
import {
  Check,
  CheckCheck,
  Clock,
  X,
  Reply,
  Copy,
  Trash2,
  Play,
  Pause,
  Pencil,
  Pin,
  Forward,
  BarChart2,
  Star
} from 'lucide-react';

const QUICK_REACTIONS = ['❤️', '😂', '👍', '🔥', '😮', '😢'];

const formatDuration = (secs) => {
  const s = Math.max(0, Math.round(secs || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
};

const renderHighlightedSegment = (text, query, keyPrefix) => {
  if (!query || !query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    regex.test(part) ? (
      <mark key={`${keyPrefix}-${idx}`} className="bg-amber-400/40 text-inherit rounded px-0.5">
        {part}
      </mark>
    ) : (
      part
    )
  );
};

const SpoilerSpan = ({ children }) => {
  const [revealed, setRevealed] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setRevealed((r) => !r);
      }}
      title={revealed ? 'Click to hide spoiler' : 'Spoiler — click to reveal'}
      className={`inline px-1.5 py-0.5 rounded-md transition-all cursor-pointer select-text ${
        revealed
          ? 'bg-black/20 text-inherit'
          : 'bg-neo-text/20 text-transparent blur-[4px] hover:bg-neo-text/30 select-none'
      }`}
    >
      {children}
    </button>
  );
};

const TOKEN_REGEX = /(https?:\/\/[^\s]+|\|\|[^|\n]+\|\||`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/gi;

const renderFormattedText = (text, query) => {
  const segments = text.split(TOKEN_REGEX);
  return segments.map((seg, idx) => {
    if (!seg) return null;
    if (/^https?:\/\/[^\s]+$/i.test(seg)) {
      return (
        <a
          key={`link-${idx}`}
          href={seg}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="underline decoration-neo-primary/60 text-neo-cyan hover:opacity-80 break-all"
        >
          {renderHighlightedSegment(seg, query, `l-${idx}`)}
        </a>
      );
    }
    if (seg.startsWith('||') && seg.endsWith('||') && seg.length > 4) {
      return (
        <SpoilerSpan key={`sp-${idx}`}>
          {renderHighlightedSegment(seg.slice(2, -2), query, `sp-${idx}`)}
        </SpoilerSpan>
      );
    }
    if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
      return (
        <code
          key={`code-${idx}`}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-black/30 font-mono text-[12px] text-neo-cyan border border-white/10"
        >
          {renderHighlightedSegment(seg.slice(1, -1), query, `cd-${idx}`)}
        </code>
      );
    }
    if (
      (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) ||
      (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2)
    ) {
      const inner = seg.startsWith('**') ? seg.slice(2, -2) : seg.slice(1, -1);
      return (
        <strong key={`b-${idx}`} className="font-bold">
          {renderHighlightedSegment(inner, query, `b-${idx}`)}
        </strong>
      );
    }
    if (seg.startsWith('_') && seg.endsWith('_') && seg.length > 2) {
      return (
        <em key={`i-${idx}`} className="italic">
          {renderHighlightedSegment(seg.slice(1, -1), query, `i-${idx}`)}
        </em>
      );
    }
    if (seg.startsWith('~') && seg.endsWith('~') && seg.length > 2) {
      return (
        <s key={`s-${idx}`} className="line-through opacity-75">
          {renderHighlightedSegment(seg.slice(1, -1), query, `s-${idx}`)}
        </s>
      );
    }
    return <span key={`txt-${idx}`}>{renderHighlightedSegment(seg, query, `t-${idx}`)}</span>;
  });
};

const MessageItem = ({
  message,
  isOwn,
  isGroup,
  isPinned,
  searchQuery,
  isHighlightedMatch,
  onReply,
  onEdit,
  onPin,
  onStar,
  onForward,
  onReact,
  onVotePoll,
  onDelete,
  onScrollToMessage
}) => {
  const { user } = useChat();
  const [lightbox, setLightbox] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [swipeX, setSwipeX] = useState(0);
  const bubbleRef = useRef(null);
  const touchStartRef = useRef(null);

  useEffect(() => {
    if (!showActions) return;
    const handleOutside = (e) => {
      if (bubbleRef.current && !bubbleRef.current.contains(e.target)) {
        setShowActions(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [showActions]);

  const handleTouchStart = (e) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      swiping: false
    };
  };

  const handleTouchMove = (e) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - touchStartRef.current.x;
    const dy = e.touches[0].clientY - touchStartRef.current.y;

    if (!touchStartRef.current.swiping && Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
      touchStartRef.current = null;
      setSwipeX(0);
      return;
    }

    if (dx > 8 && dx > Math.abs(dy)) {
      touchStartRef.current.swiping = true;
      setSwipeX(Math.min(68, dx * 0.75));
    }
  };

  const handleTouchEnd = () => {
    if (swipeX >= 46 && onReply) {
      onReply(message);
      setShowActions(false);
    }
    touchStartRef.current = null;
    setSwipeX(0);
  };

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
  const isStickerOnly = Boolean(message.stickerUrl && !message.text && !message.imageUrl && !message.audioUrl && !message.poll);

  const reactionEntries = Object.entries(message.reactions || {}).filter(
    ([, users]) => Array.isArray(users) && users.length > 0
  );

  // Poll vote tally
  const totalPollVotes = message.poll
    ? new Set(message.poll.options.flatMap((o) => o.votes || [])).size
    : 0;

  return (
    <>
      <motion.div
        id={`msg-${message._id}`}
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', damping: 18, stiffness: 160 }}
        className={`flex w-full mb-2.5 md:mb-3 group relative ${isOwn ? 'justify-end pl-6 md:pl-24' : 'justify-start pr-6 md:pr-24'}`}
      >
        {swipeX > 10 && (
          <div
            className="absolute left-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-neo-primary/20 border border-neo-primary/40 flex items-center justify-center text-neo-primary transition-opacity"
            style={{ opacity: Math.min(1, swipeX / 46) }}
          >
            <Reply size={15} />
          </div>
        )}

        <div className={`flex flex-col max-w-[82%] md:max-w-2xl ${isOwn ? 'items-end ml-auto' : 'items-start'}`}>
          <div
            ref={bubbleRef}
            onClick={(e) => {
              if (e.target.closest('button, a, audio, [data-lightbox-img]')) return;
              setShowActions((prev) => !prev);
            }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            className={`relative w-full transition-all duration-200 select-text ${
              isStickerOnly
                ? `px-1.5 py-1 ${isHighlightedMatch ? 'ring-2 ring-amber-400 rounded-2xl' : ''}`
                : `px-4 md:px-5 py-3 shadow-sm border ${
                    isHighlightedMatch
                      ? 'ring-2 ring-amber-400 border-amber-400'
                      : showActions
                      ? 'border-neo-primary/60'
                      : isOwn
                      ? 'border-transparent'
                      : 'border-neo-border'
                  }`
            }`}
            style={{
              transform: swipeX ? `translateX(${swipeX}px)` : undefined,
              transition: swipeX ? 'none' : 'transform 0.2s ease',
              ...(isStickerOnly
                ? { color: 'var(--color-neo-text)' }
                : {
                    background: isOwn ? 'var(--color-neo-msg-own)' : 'var(--color-neo-msg-other)',
                    color: 'var(--color-neo-text)',
                    borderRadius: `${user?.messageCorners ?? 16}px`,
                    borderBottomRightRadius: isOwn ? '4px' : `${user?.messageCorners ?? 16}px`,
                    borderBottomLeftRadius: !isOwn ? '4px' : `${user?.messageCorners ?? 16}px`
                  })
            }}
          >
            {/* Floating Action + Reaction Bar (Tap on mobile + Hover/Tap on desktop) */}
            {message.status !== 'sending' && (
              <div
                className={`absolute top-full mt-1.5 ${
                  isOwn ? 'right-0' : 'left-0'
                } flex flex-col gap-1.5 transition-all z-30 ${
                  showActions
                    ? 'opacity-100 pointer-events-auto scale-100'
                    : 'opacity-0 pointer-events-none scale-95 md:group-hover:opacity-100 md:group-hover:pointer-events-auto md:group-hover:scale-100 md:focus-within:opacity-100 md:focus-within:pointer-events-auto'
                }`}
              >
                <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-neo-surface/95 backdrop-blur-md border border-neo-border shadow-xl">
                  {onReact && QUICK_REACTIONS.map((emoji) => {
                    const reacted = message.reactions?.[emoji]?.includes(user?._id);
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onReact(message, emoji);
                          setShowActions(false);
                        }}
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-sm hover:scale-125 transition-transform ${
                          reacted ? 'bg-neo-primary/25 ring-1 ring-neo-primary/60' : 'hover:bg-neo-text/10'
                        }`}
                      >
                        {emoji}
                      </button>
                    );
                  })}

                  <div className="w-px h-4 bg-neo-border mx-0.5" />

                  {onReply && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReply(message);
                        setShowActions(false);
                      }}
                      title="Reply"
                      className="p-1.5 rounded-full text-neo-text-dim hover:text-neo-primary hover:bg-neo-text/10 transition-colors"
                    >
                      <Reply size={13} />
                    </button>
                  )}

                  {onForward && !message.poll && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onForward(message);
                        setShowActions(false);
                      }}
                      title="Forward"
                      className="p-1.5 rounded-full text-neo-text-dim hover:text-neo-primary hover:bg-neo-text/10 transition-colors"
                    >
                      <Forward size={13} />
                    </button>
                  )}

                  {onPin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPin(message);
                        setShowActions(false);
                      }}
                      title={isPinned ? 'Unpin' : 'Pin'}
                      className={`p-1.5 rounded-full hover:bg-neo-text/10 transition-colors ${isPinned ? 'text-neo-primary' : 'text-neo-text-dim hover:text-neo-primary'}`}
                    >
                      <Pin size={13} />
                    </button>
                  )}

                  {onStar && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStar(message);
                        setShowActions(false);
                      }}
                      title={message.starredBy?.includes(user?._id) ? 'Unstar' : 'Star'}
                      className={`p-1.5 rounded-full hover:bg-neo-text/10 transition-colors ${
                        message.starredBy?.includes(user?._id)
                          ? 'text-amber-400'
                          : 'text-neo-text-dim hover:text-amber-400'
                      }`}
                    >
                      <Star size={13} className={message.starredBy?.includes(user?._id) ? 'fill-amber-400' : ''} />
                    </button>
                  )}

                  {isOwn && message.text && onEdit && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(message);
                        setShowActions(false);
                      }}
                      title="Edit"
                      className="p-1.5 rounded-full text-neo-text-dim hover:text-neo-primary hover:bg-neo-text/10 transition-colors"
                    >
                      <Pencil size={13} />
                    </button>
                  )}

                  {message.text && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopy();
                        setShowActions(false);
                      }}
                      title={copied ? 'Copied!' : 'Copy'}
                      className="p-1.5 rounded-full text-neo-text-dim hover:text-neo-primary hover:bg-neo-text/10 transition-colors"
                    >
                      {copied ? <Check size={13} className="text-neo-primary" /> : <Copy size={13} />}
                    </button>
                  )}

                  {isOwn && onDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowActions(false);
                        onDelete(message);
                      }}
                      title="Delete"
                      className="p-1.5 rounded-full text-neo-text-dim hover:text-neo-pink hover:bg-neo-pink/10 transition-colors"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Forwarded Indicator */}
            {message.forwarded && (
              <div className="flex items-center gap-1 text-[10px] italic opacity-60 mb-1">
                <Forward size={11} />
                <span>Forwarded</span>
              </div>
            )}

            {/* Sender Name */}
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

            {/* Interactive Poll Card */}
            {message.poll && (
              <div className="min-w-[230px] sm:min-w-[270px] space-y-3 py-0.5">
                <div className="flex items-start gap-2">
                  <BarChart2 size={16} className="text-neo-primary flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold leading-snug">{message.poll.question}</p>
                    <p className="text-[10px] opacity-60 uppercase tracking-wider mt-0.5">
                      {message.poll.allowMultiple ? 'Multiple choices' : 'Single choice'} · {totalPollVotes} {totalPollVotes === 1 ? 'vote' : 'votes'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {message.poll.options.map((opt) => {
                    const count = opt.votes?.length || 0;
                    const pct = totalPollVotes > 0 ? Math.round((count / totalPollVotes) * 100) : 0;
                    const voted = opt.votes?.includes(user?._id);

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onVotePoll?.(message, opt.id);
                        }}
                        className={`w-full relative overflow-hidden rounded-xl border px-3 py-2 text-left transition-all ${
                          voted
                            ? 'border-neo-primary bg-neo-primary/15'
                            : 'border-neo-border bg-black/15 hover:bg-black/25'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 bg-neo-primary/20 transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium flex items-center gap-1.5 min-w-0">
                            {voted && <Check size={12} className="text-neo-primary flex-shrink-0" />}
                            <span className="truncate">{opt.text}</span>
                          </span>
                          <span className="font-mono text-[10px] opacity-75 flex-shrink-0">
                            {count} ({pct}%)
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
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
                  data-lightbox-img="true"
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
                {renderFormattedText(message.text, searchQuery)}
              </p>
            )}

            {/* Timestamp & Status */}
            <div className={isStickerOnly ? `mt-1 flex ${isOwn ? 'justify-end' : 'justify-start'}` : 'mt-2 flex items-center justify-end gap-2 opacity-65'}>
              <div className={isStickerOnly ? 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-neo-surface/85 border border-neo-border' : 'inline-flex items-center gap-1.5'}>
                {message.starredBy?.includes(user?._id) && (
                  <Star size={10} className="fill-amber-400 text-amber-400" />
                )}
                {isPinned && <Pin size={10} className="text-neo-primary" />}
                {message.edited && (
                  <span className="text-[9px] italic opacity-75">edited</span>
                )}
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
          </div>

          {/* Emoji Reaction Pills */}
          {reactionEntries.length > 0 && (
            <div className={`flex flex-wrap gap-1 mt-1 ${isOwn ? 'justify-end' : 'justify-start'}`}>
              {reactionEntries.map(([emoji, users]) => {
                const iReacted = users.includes(user?._id);
                return (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onReact?.(message, emoji)}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border shadow-sm transition-transform active:scale-90 ${
                      iReacted
                        ? 'bg-neo-primary/20 border-neo-primary/50 text-neo-text'
                        : 'bg-neo-surface border-neo-border text-neo-text-dim hover:text-neo-text'
                    }`}
                  >
                    <span>{emoji}</span>
                    {users.length > 1 && <span className="text-[10px] font-bold">{users.length}</span>}
                  </button>
                );
              })}
            </div>
          )}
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
