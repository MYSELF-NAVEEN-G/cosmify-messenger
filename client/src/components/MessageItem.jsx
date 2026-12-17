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
  Star,
  Ghost,
  Gamepad2,
  Sparkles,
  RotateCcw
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
  onGameMove,
  onGhostExpire,
  onTriggerEffect,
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
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  // Ghost secret message state
  const [ghostRevealed, setGhostRevealed] = useState(false);
  const [ghostCountdown, setGhostCountdown] = useState(null);

  useEffect(() => {
    if (!ghostRevealed || !message.ghostSeconds || message.ghostVanished) return;
    setGhostCountdown(message.ghostSeconds);
    const interval = setInterval(() => {
      setGhostCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(interval);
          onGhostExpire?.(message);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [ghostRevealed, message, onGhostExpire]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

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
    audio.playbackRate = playbackSpeed;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().then(() => setIsPlaying(true)).catch(console.error);
    }
  };

  const cycleSpeed = (e) => {
    e.stopPropagation();
    const speeds = [1, 1.5, 2];
    const next = speeds[(speeds.indexOf(playbackSpeed) + 1) % speeds.length];
    setPlaybackSpeed(next);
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
  const isStickerOnly = Boolean(message.stickerUrl && !message.text && !message.imageUrl && !message.audioUrl && !message.poll && !message.game);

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

        <div className={`flex items-end gap-2 max-w-[88%] md:max-w-2xl min-w-0 ${isOwn ? 'ml-auto flex-row-reverse' : ''}`}>
          {!isOwn && (
            <img
              src={
                message.senderAvatar ||
                `https://api.dicebear.com/7.x/avataaars/svg?seed=${message.senderName || 'user'}`
              }
              alt=""
              className="w-7 h-7 rounded-full object-cover border border-neo-border flex-shrink-0 mb-1 hidden sm:block"
            />
          )}

          <div className={`flex flex-col flex-1 min-w-0 ${isOwn ? 'items-end' : 'items-start'}`}>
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

                  {onForward && !message.poll && !message.game && !message.ghostSeconds && (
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

                  {isOwn && message.text && !message.ghostSeconds && !message.ghostVanished && onEdit && (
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

            {/* Interactive Mini-Game Card */}
            {message.game && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[290px] sm:min-w-[260px] space-y-3 py-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Gamepad2 size={15} className="text-neo-primary" />
                    <span className="text-xs font-black uppercase tracking-wider">
                      {message.game.type === 'ttt'
                        ? 'Tic-Tac-Toe'
                        : message.game.type === 'c4'
                        ? 'Connect 4 Arena'
                        : message.game.type === 'memory'
                        ? 'Cosmic Memory Flip'
                        : message.game.type === 'hangman'
                        ? 'Word Guess Duel'
                        : message.game.type === 'tod'
                        ? 'Truth or Dare'
                        : 'Rock Paper Scissors'}
                    </span>
                  </div>
                  {(message.game.winner || message.game.isDraw) && (
                    <button
                      type="button"
                      onClick={() => onGameMove?.(message, { rematch: true })}
                      className="px-2 py-0.5 rounded-full bg-neo-primary/20 text-neo-primary text-[10px] font-bold flex items-center gap-1 hover:bg-neo-primary/30"
                    >
                      <RotateCcw size={10} /> Rematch
                    </button>
                  )}
                </div>

                {message.game.type === 'ttt' && (
                  <>
                    <div className="grid grid-cols-3 gap-1.5 bg-black/20 p-2 rounded-2xl border border-white/10">
                      {(message.game.board || Array(9).fill('')).map((cell, idx) => {
                        const isWinCell = message.game.winLine?.includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={Boolean(cell || message.game.winner || message.game.isDraw)}
                            onClick={() => onGameMove?.(message, { index: idx })}
                            className={`h-14 rounded-xl font-black text-xl flex items-center justify-center border transition-all ${
                              isWinCell
                                ? 'bg-neo-primary/30 border-neo-primary'
                                : 'bg-neo-surface/70 border-neo-border hover:border-neo-primary/50'
                            } ${cell === 'X' ? 'text-neo-cyan' : 'text-neo-pink'}`}
                          >
                            {cell}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] font-bold text-center opacity-85">
                      {message.game.winner
                        ? `🏆 ${message.game.winnerSymbol} Wins!`
                        : message.game.isDraw
                        ? '🤝 Draw Game!'
                        : message.game.turnUid && message.game.turnUid !== user?._id
                        ? `Waiting for opponent (${message.game.turnSymbol || 'O'})...`
                        : `Your turn (${message.game.turnSymbol || 'X'})`}
                    </p>
                  </>
                )}

                {message.game.type === 'rps' && (() => {
                  const choices = message.game.choices || {};
                  const entries = Object.entries(choices);
                  const myMove = choices[user?._id];
                  const revealed = entries.length >= 2;
                  const moveEmoji = { rock: '🪨', paper: '📄', scissors: '✂️' };

                  let statusText = 'Pick your move secretly!';
                  if (revealed) {
                    if (message.game.isDraw) {
                      statusText = '🤝 Tie! Rematch?';
                    } else if (message.game.winner === user?._id) {
                      statusText = '🏆 You Won!';
                    } else {
                      statusText = `🏆 ${message.game.winnerName || 'Opponent'} Won!`;
                    }
                  } else if (myMove) {
                    statusText = `Locked ${moveEmoji[myMove]} · Waiting for opponent...`;
                  }

                  return (
                    <>
                      {revealed ? (
                        <div className="grid grid-cols-2 gap-2">
                          {entries.map(([uid, mv]) => (
                            <div
                              key={uid}
                              className={`p-2.5 rounded-xl border text-center ${
                                message.game.winner === uid
                                  ? 'border-neo-primary bg-neo-primary/15'
                                  : 'border-neo-border bg-black/20'
                              }`}
                            >
                              <p className="text-2xl">{moveEmoji[mv]}</p>
                              <p className="text-[10px] font-bold truncate mt-1">
                                {uid === user?._id ? 'You' : (message.game.names?.[uid] || 'Opponent')}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5">
                          {[
                            { id: 'rock', emoji: '🪨', label: 'Rock' },
                            { id: 'paper', emoji: '📄', label: 'Paper' },
                            { id: 'scissors', emoji: '✂️', label: 'Scissors' }
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              disabled={Boolean(myMove)}
                              onClick={() => onGameMove?.(message, { rpsMove: opt.id })}
                              className={`py-2.5 px-1.5 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                                myMove === opt.id
                                  ? 'border-neo-primary bg-neo-primary/20'
                                  : 'border-neo-border bg-black/20 hover:border-neo-primary/50 disabled:opacity-40'
                              }`}
                            >
                              <span className="text-xl">{opt.emoji}</span>
                              <span className="text-[10px] font-bold">{opt.label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      <p className="text-[11px] font-bold text-center opacity-85">{statusText}</p>
                    </>
                  );
                })()}

                {message.game.type === 'c4' && (() => {
                  const board = message.game.board || Array(42).fill('');
                  const winSet = new Set(message.game.winCells || []);
                  return (
                    <>
                      <div className="bg-black/25 p-2 rounded-2xl border border-white/10 space-y-1">
                        <div className="grid grid-cols-7 gap-1">
                          {[0, 1, 2, 3, 4, 5, 6].map((col) => {
                            const colFull = Boolean(board[col]);
                            return (
                              <button
                                key={`drop-${col}`}
                                type="button"
                                disabled={colFull || Boolean(message.game.winner || message.game.isDraw)}
                                onClick={() => onGameMove?.(message, { col })}
                                className="py-1 rounded-lg bg-neo-primary/15 hover:bg-neo-primary hover:text-black text-[10px] font-black text-neo-primary disabled:opacity-25 transition-colors"
                              >
                                ↓
                              </button>
                            );
                          })}
                        </div>
                        <div className="grid grid-cols-7 gap-1">
                          {board.map((cell, idx) => (
                            <div
                              key={idx}
                              className={`aspect-square rounded-full border flex items-center justify-center transition-all ${
                                winSet.has(idx)
                                  ? 'ring-2 ring-white border-white scale-105'
                                  : 'border-white/10'
                              } ${
                                cell === 'R'
                                  ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.65)]'
                                  : cell === 'Y'
                                  ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.65)]'
                                  : 'bg-black/40'
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-[11px] font-bold text-center opacity-85">
                        {message.game.winner
                          ? `🏆 ${message.game.winnerSymbol === 'R' ? '🔴 Red' : '🟡 Gold'} Wins!`
                          : message.game.isDraw
                          ? '🤝 Board Full — Draw!'
                          : `Turn: ${message.game.turnSymbol === 'Y' ? '🟡 Gold' : '🔴 Red'}`}
                      </p>
                    </>
                  );
                })()}

                {message.game.type === 'memory' && (() => {
                  const cards = message.game.cards || [];
                  const matched = new Set(message.game.matched || []);
                  const flipped = new Set(message.game.flipped || []);
                  const scores = message.game.scores || {};
                  const scoreEntries = Object.entries(scores);

                  return (
                    <>
                      <div className="grid grid-cols-4 gap-1.5 bg-black/20 p-2 rounded-2xl border border-white/10">
                        {cards.map((emoji, idx) => {
                          const isOpen = matched.has(idx) || flipped.has(idx);
                          return (
                            <button
                              key={idx}
                              type="button"
                              disabled={isOpen || Boolean(message.game.winner || message.game.isDraw)}
                              onClick={() => onGameMove?.(message, { cardIndex: idx })}
                              className={`h-11 rounded-xl text-lg flex items-center justify-center border transition-all ${
                                matched.has(idx)
                                  ? 'bg-neo-primary/20 border-neo-primary/60'
                                  : isOpen
                                  ? 'bg-neo-surface border-neo-cyan'
                                  : 'bg-neo-surface/80 border-neo-border hover:border-neo-primary/50 text-neo-primary font-black text-xs'
                              }`}
                            >
                              {isOpen ? emoji : '?'}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-bold px-1 opacity-85">
                        <span>
                          {scoreEntries.length > 0
                            ? scoreEntries
                                .map(([uid, sc]) => `${uid === user?._id ? 'You' : (message.game.names?.[uid] || 'Player')}: ${sc}`)
                                .join(' · ')
                            : 'Tap 2 cards to match pairs!'}
                        </span>
                        {message.game.winner && (
                          <span className="text-neo-primary">
                            🏆 {message.game.winner === user?._id ? 'You Won!' : `${message.game.winnerName || 'Winner'} Won!`}
                          </span>
                        )}
                        {message.game.isDraw && <span className="text-amber-400">🤝 Tie!</span>}
                      </div>
                    </>
                  );
                })()}

                {message.game.type === 'hangman' && (() => {
                  const word = message.game.word || 'COSMIFY';
                  const guessed = new Set(message.game.guessed || []);
                  const wrongCount = message.game.wrongCount || 0;
                  const maxWrong = 6;
                  const solved = word.split('').every((ch) => guessed.has(ch));
                  const lost = wrongCount >= maxWrong;
                  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

                  return (
                    <>
                      <div className="p-3 rounded-2xl bg-black/25 border border-white/10 text-center space-y-2">
                        <div className="flex items-center justify-between text-[10px] font-bold opacity-80">
                          <span>Lives: {'❤️'.repeat(Math.max(0, maxWrong - wrongCount))}{'🖤'.repeat(Math.min(maxWrong, wrongCount))}</span>
                          <span>{word.length} letters</span>
                        </div>
                        <p className="text-lg font-mono font-black tracking-[0.25em] text-neo-primary">
                          {word
                            .split('')
                            .map((ch) => (guessed.has(ch) || lost ? ch : '_'))
                            .join(' ')}
                        </p>
                      </div>

                      {!solved && !lost ? (
                        <div className="flex flex-wrap gap-1 justify-center">
                          {alphabet.map((letter) => {
                            const used = guessed.has(letter);
                            const hit = used && word.includes(letter);
                            return (
                              <button
                                key={letter}
                                type="button"
                                disabled={used}
                                onClick={() => onGameMove?.(message, { letter })}
                                className={`w-6 h-6 rounded-md text-[10px] font-black border transition-all ${
                                  hit
                                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                                    : used
                                    ? 'bg-black/20 border-transparent text-neo-text-dim opacity-30'
                                    : 'bg-neo-surface/80 border-neo-border hover:border-neo-primary text-neo-text'
                                }`}
                              >
                                {letter}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between px-1">
                          <p className="text-[11px] font-bold">
                            {solved ? '🎉 Word Cracked!' : `💀 Answer: ${word}`}
                          </p>
                          <button
                            type="button"
                            onClick={() => onGameMove?.(message, { rematch: true })}
                            className="px-2.5 py-1 rounded-full bg-neo-primary/20 text-neo-primary text-[10px] font-bold flex items-center gap-1"
                          >
                            <RotateCcw size={10} /> New Word
                          </button>
                        </div>
                      )}
                    </>
                  );
                })()}

                {message.game.type === 'tod' && (
                  <div className="space-y-2.5">
                    {message.game.prompt ? (
                      <div className="p-3 rounded-2xl bg-black/25 border border-white/10 space-y-1.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${
                            message.game.mode === 'truth'
                              ? 'bg-neo-cyan/20 text-neo-cyan'
                              : 'bg-neo-pink/20 text-neo-pink'
                          }`}
                        >
                          {message.game.mode}
                        </span>
                        <p className="text-xs font-medium leading-relaxed">{message.game.prompt}</p>
                        {message.game.pickerName && (
                          <p className="text-[10px] opacity-60">Drawn by {message.game.pickerName}</p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs opacity-80 text-center py-1">
                        Choose Truth or Dare to draw a challenge!
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onGameMove?.(message, { drawMode: 'truth' })}
                        className="py-2 rounded-xl bg-neo-cyan/15 hover:bg-neo-cyan/25 border border-neo-cyan/40 text-neo-cyan text-xs font-black uppercase tracking-wider"
                      >
                        💬 Truth
                      </button>
                      <button
                        type="button"
                        onClick={() => onGameMove?.(message, { drawMode: 'dare' })}
                        className="py-2 rounded-xl bg-neo-pink/15 hover:bg-neo-pink/25 border border-neo-pink/40 text-neo-pink text-xs font-black uppercase tracking-wider"
                      >
                        🔥 Dare
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Interactive Poll Card */}
            {message.poll && (
              <div className="w-full max-w-[290px] sm:min-w-[265px] space-y-3 py-0.5">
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
              <div className="flex items-center gap-3 w-full max-w-[270px] sm:min-w-[240px] py-1">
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
                  <div className="flex justify-between items-center text-[10px] font-mono opacity-75">
                    <span>Voice note · {formatDuration(audioDuration)}</span>
                    <button
                      type="button"
                      onClick={cycleSpeed}
                      className="px-1.5 py-0.5 rounded-md bg-black/25 hover:bg-neo-primary hover:text-black font-bold transition-colors"
                      title="Playback Speed"
                    >
                      {playbackSpeed}x
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Ghost Secret Message OR Standard Text Content */}
            {message.ghostVanished ? (
              <div className="flex items-center gap-2 text-xs italic opacity-65 py-0.5">
                <Ghost size={14} className="text-neo-pink" />
                <span>Secret message vanished</span>
              </div>
            ) : message.ghostSeconds && !isOwn && !ghostRevealed ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setGhostRevealed(true);
                }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/25 border border-neo-pink/40 hover:border-neo-pink text-left transition-all"
              >
                <Ghost size={16} className="text-neo-pink animate-pulse flex-shrink-0" />
                <div>
                  <p className="text-xs font-bold text-neo-pink">Tap to Reveal Secret</p>
                  <p className="text-[10px] opacity-70">Self-destructs in {message.ghostSeconds}s</p>
                </div>
              </button>
            ) : (
              <>
                {message.ghostSeconds && (
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neo-pink mb-1">
                    <Ghost size={11} />
                    <span>
                      {ghostCountdown !== null
                        ? `Vanishing in ${ghostCountdown}s`
                        : `Secret · ${message.ghostSeconds}s self-destruct`}
                    </span>
                  </div>
                )}

                {message.text && (
                  <p className="text-[14px] md:text-[15px] leading-relaxed font-light tracking-wide whitespace-pre-wrap break-words">
                    {renderFormattedText(message.text, searchQuery)}
                  </p>
                )}

                {message.effect && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTriggerEffect?.(message.effect);
                    }}
                    className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/25 hover:bg-neo-primary/20 border border-white/10 text-[10px] font-bold text-neo-primary transition-colors"
                  >
                    <Sparkles size={10} /> Replay {message.effect}
                  </button>
                )}
              </>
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
