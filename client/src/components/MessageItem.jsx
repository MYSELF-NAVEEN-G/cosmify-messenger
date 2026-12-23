import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useChat } from '../context/ChatContext';
import { BLOCKED_AVATAR_URL } from '../utils/chatActions';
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
  Sparkles,
  RotateCcw,
  BellOff,
  Hourglass,
  Tv,
  Lock,
  Languages
} from 'lucide-react';

const GAME_CARD_THEMES = {
  quiz: {
    label: 'Emoji Quiz',
    icon: '🧩',
    bg: '#23163b',
    border: '#fbbf24',
    glow: '0 10px 24px -8px rgba(251, 191, 36, 0.25)',
    pill: 'bg-amber-400 text-slate-950',
    titleCls: 'text-amber-300'
  },
  math: {
    label: 'Math Blitz',
    icon: '⚡',
    bg: '#0c1f3d',
    border: '#22d3ee',
    glow: '0 10px 24px -8px rgba(34, 211, 238, 0.25)',
    pill: 'bg-cyan-400 text-slate-950',
    titleCls: 'text-cyan-300'
  },
  wyr: {
    label: 'Would You Rather',
    icon: '⚖️',
    bg: '#23113f',
    border: '#c084fc',
    glow: '0 10px 24px -8px rgba(168, 85, 247, 0.25)',
    pill: 'bg-violet-500 text-white',
    titleCls: 'text-violet-300'
  },
  guess: {
    label: 'Number Hunt (1-50)',
    icon: '🔢',
    bg: '#0b2923',
    border: '#34d399',
    glow: '0 10px 24px -8px rgba(16, 185, 129, 0.25)',
    pill: 'bg-emerald-400 text-slate-950',
    titleCls: 'text-emerald-300'
  },
  ttt: {
    label: 'Tic-Tac-Toe',
    icon: '⚔️',
    bg: '#101d3b',
    border: '#38bdf8',
    glow: '0 10px 24px -8px rgba(56, 189, 248, 0.25)',
    pill: 'bg-sky-400 text-slate-950',
    titleCls: 'text-sky-300'
  },
  rps: {
    label: 'Rock Paper Scissors',
    icon: '✊',
    bg: '#331120',
    border: '#fb7185',
    glow: '0 10px 24px -8px rgba(244, 63, 94, 0.25)',
    pill: 'bg-rose-500 text-white',
    titleCls: 'text-rose-300'
  },
  memory: {
    label: 'Cosmic Memory Flip',
    icon: '🃏',
    bg: '#2c103d',
    border: '#e879f9',
    glow: '0 10px 24px -8px rgba(217, 70, 239, 0.25)',
    pill: 'bg-fuchsia-500 text-white',
    titleCls: 'text-fuchsia-300'
  },
  hangman: {
    label: 'Word Guess Duel',
    icon: '🔤',
    bg: '#142614',
    border: '#a3e635',
    glow: '0 10px 24px -8px rgba(132, 204, 22, 0.25)',
    pill: 'bg-lime-400 text-slate-950',
    titleCls: 'text-lime-300'
  },
  tod: {
    label: 'Truth or Dare',
    icon: '🔥',
    bg: '#331128',
    border: '#f472b6',
    glow: '0 10px 24px -8px rgba(236, 72, 153, 0.25)',
    pill: 'bg-pink-500 text-white',
    titleCls: 'text-pink-300'
  }
};

const QUICK_REACTIONS = ['❤️', '😂', '👍', '🔥', '😮', '😢'];

const formatDuration = (secs) => {
  const s = Math.max(0, Math.round(secs || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
};

const formatCapsuleRemaining = (ms) => {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs < 10 ? '0' : ''}${secs}s`;
  return `${secs}s`;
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
      className={`inline px-1.5 py-0.5 rounded-md transition-all cursor-pointer select-text ${revealed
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
  hideSenderAvatar = false,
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
  onWatchPartySync,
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
  const [guessInput, setGuessInput] = useState('');
  const [showTranscript, setShowTranscript] = useState(false);
  const [whisperPeeking, setWhisperPeeking] = useState(false);
  const [watchExpanded, setWatchExpanded] = useState(false);
  const [translatedText, setTranslatedText] = useState('');
  const [translating, setTranslating] = useState(false);
  const [translateLang, setTranslateLang] = useState('en');
  const [capsuleNowMs, setCapsuleNowMs] = useState(() => Date.now());
  const bubbleRef = useRef(null);
  const touchStartRef = useRef(null);
  const whisperTimerRef = useRef(null);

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

  const isCapsuleLocked = Boolean(message.capsule?.unlockAtMs && capsuleNowMs < message.capsule.unlockAtMs);

  useEffect(() => {
    if (!message.capsule?.unlockAtMs || Date.now() >= message.capsule.unlockAtMs) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setCapsuleNowMs(now);
      if (now >= message.capsule.unlockAtMs) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [message.capsule?.unlockAtMs]);

  useEffect(() => () => {
    if (whisperTimerRef.current) clearTimeout(whisperTimerRef.current);
  }, []);

  const handlePeekWhisper = (e) => {
    e.stopPropagation();
    setWhisperPeeking(true);
    if (whisperTimerRef.current) clearTimeout(whisperTimerRef.current);
    whisperTimerRef.current = setTimeout(() => setWhisperPeeking(false), 4000);
  };

  const handleTranslate = async (targetLang = translateLang) => {
    if (!message.text || translating) return;
    if (translatedText && targetLang === translateLang) {
      setTranslatedText('');
      return;
    }
    setTranslateLang(targetLang);
    setTranslating(true);
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(message.text)}`;
      const res = await fetch(url);
      const data = await res.json();
      const joined = Array.isArray(data?.[0])
        ? data[0].map((part) => part?.[0] || '').join('')
        : '';
      setTranslatedText(joined || 'Translation unavailable');
    } catch {
      setTranslatedText('Translation unavailable offline');
    } finally {
      setTranslating(false);
    }
  };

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
  const isStickerOnly = Boolean(
    message.stickerUrl &&
    !message.text &&
    !message.imageUrl &&
    !message.audioUrl &&
    !message.poll &&
    !message.game
  );

  const reactionEntries = Object.entries(message.reactions || {}).filter(
    ([, users]) => Array.isArray(users) && users.length > 0
  );

  const isGameCard = Boolean(message.game);
  const gameTheme = isGameCard ? (GAME_CARD_THEMES[message.game.type] || GAME_CARD_THEMES.rps) : null;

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
                hideSenderAvatar
                  ? BLOCKED_AVATAR_URL
                  : (message.senderAvatar ||
                    `https://api.dicebear.com/7.x/avataaars/svg?seed=${message.senderName || 'user'}`)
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
                  : `px-4 md:px-5 py-3 shadow-lg border ${
                      isHighlightedMatch
                        ? 'ring-2 ring-amber-400 border-amber-400'
                        : showActions
                        ? 'border-neo-primary/60'
                        : isOwn
                        ? 'border-white/10'
                        : 'border-neo-border'
                    }`
              }`}
              style={{
                transform: swipeX ? `translateX(${swipeX}px)` : undefined,
                transition: swipeX ? 'none' : 'transform 0.2s ease',
                ...(isStickerOnly
                  ? { color: 'var(--color-neo-text)' }
                  : isGameCard && gameTheme
                  ? {
                      background: gameTheme.bg,
                      color: '#f8fafc',
                      borderRadius: `${user?.messageCorners ?? 20}px`,
                      border: `1.5px solid ${isHighlightedMatch ? '#fbbf24' : gameTheme.border}`,
                      boxShadow: gameTheme.glow
                    }
                  : {
                      background: isOwn ? 'var(--color-neo-msg-own)' : 'var(--color-neo-msg-other)',
                      color: 'var(--color-neo-text)',
                      borderRadius: `${user?.messageCorners ?? 18}px`,
                      ...(isOwn
                        ? { borderRight: '3px solid var(--color-neo-primary)' }
                        : { borderLeft: '3px solid var(--color-neo-secondary)' })
                    })
              }}
            >
            {/* Floating Action + Reaction Bar (Tap on mobile + Hover/Tap on desktop) */}
            {message.status !== 'sending' && (
              <div
                className={`absolute top-full mt-1.5 ${isOwn ? 'right-0' : 'left-0'
                  } flex flex-col gap-1.5 transition-all z-30 ${showActions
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
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-sm hover:scale-125 transition-transform ${reacted ? 'bg-neo-primary/25 ring-1 ring-neo-primary/60' : 'hover:bg-neo-text/10'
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
                      className={`p-1.5 rounded-full hover:bg-neo-text/10 transition-colors ${message.starredBy?.includes(user?._id)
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

                  {message.text && !isCapsuleLocked && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTranslate(translateLang);
                        setShowActions(false);
                      }}
                      title="Translate Message"
                      className={`p-1.5 rounded-full hover:bg-neo-text/10 transition-colors ${translatedText ? 'text-neo-cyan' : 'text-neo-text-dim hover:text-neo-cyan'}`}
                    >
                      <Languages size={13} />
                    </button>
                  )}

                  {message.text && !isCapsuleLocked && (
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
            {message.game && gameTheme && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[300px] sm:min-w-[270px] space-y-3 py-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <motion.span
                      animate={{ rotate: [0, -10, 10, 0], y: [0, -2, 0] }}
                      transition={{ repeat: Infinity, duration: 2.8, ease: 'easeInOut' }}
                      className="w-7 h-7 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-sm shadow-inner"
                    >
                      {gameTheme.icon}
                    </motion.span>
                    <span className={`text-xs font-black uppercase tracking-wider ${gameTheme.titleCls}`}>
                      {gameTheme.label}
                    </span>
                  </div>
                  {(message.game.winner || message.game.isDraw || message.game.type === 'wyr') && (
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.92, rotate: -10 }}
                      onClick={() => onGameMove?.(message, { rematch: true })}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-md ${gameTheme.pill}`}
                    >
                      <RotateCcw size={10} /> {message.game.type === 'wyr' || message.game.type === 'quiz' || message.game.type === 'math' ? 'Next' : 'Rematch'}
                    </motion.button>
                  )}
                </div>

                {message.game.type === 'ttt' && (
                  <>
                    <div className="grid grid-cols-3 gap-2 bg-black/30 p-2.5 rounded-2xl border border-white/15 shadow-inner">
                      {(message.game.board || Array(9).fill('')).map((cell, idx) => {
                        const isWinCell = message.game.winLine?.includes(idx);
                        return (
                          <motion.button
                            key={idx}
                            type="button"
                            whileHover={!cell && !message.game.winner && !message.game.isDraw ? { scale: 1.06 } : undefined}
                            whileTap={!cell && !message.game.winner && !message.game.isDraw ? { scale: 0.9 } : undefined}
                            disabled={Boolean(cell || message.game.winner || message.game.isDraw)}
                            onClick={() => onGameMove?.(message, { index: idx })}
                            className={`h-14 rounded-xl font-black text-2xl flex items-center justify-center border transition-all ${
                              isWinCell
                                ? 'bg-emerald-500/35 border-emerald-400 shadow-lg shadow-emerald-500/25'
                                : 'bg-white/[0.06] border-white/15 hover:border-sky-400/60 hover:bg-sky-500/10'
                            } ${cell === 'X' ? 'text-cyan-300 drop-shadow-[0_0_8px_rgba(34,211,238,0.6)]' : 'text-pink-400 drop-shadow-[0_0_8px_rgba(244,114,182,0.6)]'}`}
                          >
                            {cell && (
                              <motion.span initial={{ scale: 0.4, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 450, damping: 18 }}>
                                {cell}
                              </motion.span>
                            )}
                          </motion.button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] font-bold text-center text-sky-200">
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
                            <motion.div
                              key={uid}
                              initial={{ scale: 0.85, rotateY: 90 }}
                              animate={{ scale: 1, rotateY: 0 }}
                              transition={{ type: 'spring', stiffness: 320, damping: 20 }}
                              className={`p-3 rounded-2xl border text-center ${
                                message.game.winner === uid
                                  ? 'border-amber-400 bg-amber-500/25 shadow-lg shadow-amber-500/20'
                                  : 'border-white/15 bg-black/25'
                              }`}
                            >
                              <p className="text-3xl">{moveEmoji[mv]}</p>
                              <p className="text-[10px] font-bold truncate mt-1.5 text-white">
                                {uid === user?._id ? 'You' : (message.game.names?.[uid] || 'Opponent')}
                              </p>
                            </motion.div>
                          ))}
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: 'rock', emoji: '🪨', label: 'Rock', cls: 'bg-amber-500/20 border-amber-400/45 hover:border-amber-400' },
                            { id: 'paper', emoji: '📄', label: 'Paper', cls: 'bg-sky-500/20 border-sky-400/45 hover:border-sky-400' },
                            { id: 'scissors', emoji: '✂️', label: 'Scissors', cls: 'bg-pink-500/20 border-pink-400/45 hover:border-pink-400' }
                          ].map((opt) => (
                            <motion.button
                              key={opt.id}
                              type="button"
                              whileHover={!myMove ? { y: -3, scale: 1.05 } : undefined}
                              whileTap={!myMove ? { scale: 0.92 } : undefined}
                              disabled={Boolean(myMove)}
                              onClick={() => onGameMove?.(message, { rpsMove: opt.id })}
                              className={`py-3 px-1.5 rounded-2xl border flex flex-col items-center gap-1 transition-all ${
                                myMove === opt.id
                                  ? 'border-white bg-rose-500/35 ring-2 ring-rose-400/50 scale-105'
                                  : `${opt.cls} disabled:opacity-45`
                              }`}
                            >
                              <span className="text-2xl">{opt.emoji}</span>
                              <span className="text-[10px] font-black uppercase tracking-wide">{opt.label}</span>
                            </motion.button>
                          ))}
                        </div>
                      )}
                      <p className="text-[11px] font-bold text-center text-rose-200">{statusText}</p>
                    </>
                  );
                })()}

                {message.game.type === 'quiz' && (() => {
                  const wrongSet = new Set(message.game.wrongBy || []);
                  const scoreEntries = Object.entries(message.game.scores || {});
                  const clueTokens = Array.from(message.game.clues || '').filter((c) => c.trim());
                  return (
                    <div className="space-y-2.5">
                      <div className="p-3.5 rounded-2xl bg-black/30 border border-amber-400/35 text-center shadow-inner">
                        <p className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-300 mb-2">
                          Guess From Emojis
                        </p>
                        <div className="flex items-center justify-center gap-3">
                          {clueTokens.length > 0 ? clueTokens.map((tok, idx) => (
                            <motion.span
                              key={`${tok}-${idx}`}
                              animate={{ y: [0, -5, 0], rotate: [0, idx % 2 === 0 ? -6 : 6, 0] }}
                              transition={{ repeat: Infinity, duration: 2.2, delay: idx * 0.25, ease: 'easeInOut' }}
                              className="text-3xl inline-block drop-shadow-lg"
                            >
                              {tok}
                            </motion.span>
                          )) : (
                            <span className="text-3xl tracking-widest">{message.game.clues}</span>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(message.game.options || []).map((opt) => {
                          const isWinnerOpt = message.game.winner && opt === message.game.answer;
                          const iMissed = wrongSet.has(`${user?._id}:${opt}`);
                          return (
                            <motion.button
                              key={opt}
                              type="button"
                              whileHover={!message.game.winner && !iMissed ? { scale: 1.04, y: -1 } : undefined}
                              whileTap={!message.game.winner && !iMissed ? { scale: 0.94 } : undefined}
                              disabled={Boolean(message.game.winner) || iMissed}
                              onClick={() => onGameMove?.(message, { option: opt })}
                              className={`py-2.5 px-2.5 rounded-xl text-xs font-black border transition-all truncate ${
                                isWinnerOpt
                                  ? 'bg-emerald-500/35 border-emerald-400 text-emerald-200 shadow-lg shadow-emerald-500/25'
                                  : iMissed
                                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-300 opacity-55 line-through'
                                    : 'bg-white/[0.08] border-amber-300/30 hover:border-amber-400 hover:bg-amber-500/25 text-white'
                              }`}
                            >
                              {opt}
                            </motion.button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-bold px-1">
                        <span className="px-2 py-0.5 rounded-full bg-white/10 text-amber-200">
                          {scoreEntries.map(([uid, sc]) => `${uid === user?._id ? 'You' : (message.game.names?.[uid] || 'Player')}: ${sc}`).join(' · ')}
                        </span>
                        {message.game.winner && (
                          <motion.span initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="text-emerald-300 font-black">
                            🏆 {message.game.winner === user?._id ? 'You got it!' : `${message.game.winnerName} got it!`}
                          </motion.span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {message.game.type === 'math' && (() => {
                  const scoreEntries = Object.entries(message.game.scores || {});
                  return (
                    <div className="space-y-2.5">
                      <div className="p-3.5 rounded-2xl bg-black/30 border border-cyan-400/35 text-center shadow-inner">
                        <p className="text-[9px] font-black uppercase tracking-[0.22em] text-cyan-300 mb-1.5">
                          First Right Answer Scores!
                        </p>
                        <motion.p
                          key={message.game.question}
                          initial={{ scale: 0.88, opacity: 0.6 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                          className="text-2xl font-mono font-black text-white drop-shadow-[0_0_12px_rgba(34,211,238,0.65)]"
                        >
                          {message.game.question}
                        </motion.p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {(message.game.options || []).map((opt) => {
                          const isAns = message.game.winner && Number(opt) === Number(message.game.answer);
                          return (
                            <motion.button
                              key={opt}
                              type="button"
                              whileHover={!message.game.winner ? { scale: 1.04, y: -1 } : undefined}
                              whileTap={!message.game.winner ? { scale: 0.94 } : undefined}
                              disabled={Boolean(message.game.winner)}
                              onClick={() => onGameMove?.(message, { mathOption: opt })}
                              className={`py-2.5 px-3 rounded-xl text-sm font-mono font-black border transition-all ${
                                isAns
                                  ? 'bg-emerald-500/35 border-emerald-400 text-emerald-200 shadow-lg shadow-emerald-500/25'
                                  : 'bg-white/[0.08] border-cyan-300/30 hover:border-cyan-400 hover:bg-cyan-500/25 text-white'
                              }`}
                            >
                              {opt}
                            </motion.button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-bold px-1">
                        <span className="px-2 py-0.5 rounded-full bg-white/10 text-cyan-200">
                          {scoreEntries.map(([uid, sc]) => `${uid === user?._id ? 'You' : (message.game.names?.[uid] || 'Player')}: ${sc}`).join(' · ')}
                        </span>
                        {message.game.winner && (
                          <motion.span initial={{ scale: 0.8 }} animate={{ scale: 1 }} className="text-amber-300 font-black">
                            ⚡ {message.game.winner === user?._id ? 'You scored!' : `${message.game.winnerName} scored!`}
                          </motion.span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {message.game.type === 'wyr' && (() => {
                  const vA = message.game.votesA || [];
                  const vB = message.game.votesB || [];
                  const total = vA.length + vB.length;
                  const pctA = total > 0 ? Math.round((vA.length / total) * 100) : 0;
                  const pctB = total > 0 ? 100 - pctA : 0;
                  const pickedA = vA.includes(user?._id);
                  const pickedB = vB.includes(user?._id);
                  return (
                    <div className="space-y-2">
                      {[
                        {
                          key: 'a',
                          text: message.game.a,
                          count: vA.length,
                          pct: pctA,
                          active: pickedA,
                          barCls: 'bg-cyan-500/40',
                          activeCls: 'border-cyan-400 bg-cyan-500/15 shadow-md shadow-cyan-500/20'
                        },
                        {
                          key: 'b',
                          text: message.game.b,
                          count: vB.length,
                          pct: pctB,
                          active: pickedB,
                          barCls: 'bg-pink-500/40',
                          activeCls: 'border-pink-400 bg-pink-500/15 shadow-md shadow-pink-500/20'
                        }
                      ].map((choice) => (
                        <motion.button
                          key={choice.key}
                          type="button"
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={() => onGameMove?.(message, { wyrChoice: choice.key })}
                          className={`w-full relative overflow-hidden p-3 rounded-2xl border text-left transition-all ${
                            choice.active
                              ? choice.activeCls
                              : 'border-white/15 bg-black/25 hover:border-violet-400/60'
                          }`}
                        >
                          <div
                            className={`absolute inset-y-0 left-0 transition-all duration-500 ${choice.barCls}`}
                            style={{ width: `${choice.pct}%` }}
                          />
                          <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold leading-snug text-white">{choice.text}</span>
                            {total > 0 && (
                              <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded-full bg-black/30 text-white flex-shrink-0">
                                {choice.pct}% ({choice.count})
                              </span>
                            )}
                          </div>
                        </motion.button>
                      ))}
                    </div>
                  );
                })()}

                {message.game.type === 'guess' && (() => {
                  const history = message.game.history || [];
                  const minVal = message.game.min || 1;
                  const maxVal = message.game.max || 50;
                  const midVal = Math.floor((minVal + maxVal) / 2);
                  return (
                    <div className="space-y-2.5">
                      <div className="p-3 rounded-2xl bg-black/30 border border-emerald-400/35 text-center space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-300">
                          Range: {minVal} – {maxVal}
                        </p>
                        {message.game.winner ? (
                          <motion.p initial={{ scale: 0.85 }} animate={{ scale: 1 }} className="text-sm font-black text-amber-300">
                            🎯 {message.game.secret} cracked by {message.game.winner === user?._id ? 'You' : message.game.winnerName}!
                          </motion.p>
                        ) : history.length > 0 ? (
                          <p className="text-xs font-bold text-white">
                            Last: <span className="text-emerald-300 font-black">{history[history.length - 1].num}</span> · {history[history.length - 1].hint}
                          </p>
                        ) : (
                          <p className="text-xs text-emerald-100/80">Guess the secret number (1–50)!</p>
                        )}
                      </div>

                      {!message.game.winner && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const n = parseInt(guessInput, 10);
                            if (n >= 1 && n <= 50) {
                              onGameMove?.(message, { guessNum: n });
                              setGuessInput('');
                            }
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={guessInput}
                            onChange={(e) => setGuessInput(e.target.value)}
                            placeholder={`${minVal}-${maxVal}`}
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-black/35 border border-emerald-400/30 text-xs text-white placeholder:text-white/40 outline-none focus:border-emerald-400"
                          />
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.92 }}
                            onClick={() => onGameMove?.(message, { guessNum: midVal })}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 text-[10px] font-bold hover:bg-emerald-500/30"
                            title="Guess midpoint"
                          >
                            Mid ({midVal})
                          </motion.button>
                          <motion.button
                            type="submit"
                            whileTap={{ scale: 0.92 }}
                            className="px-3 py-1.5 rounded-xl bg-emerald-400 text-slate-950 text-xs font-black uppercase shadow"
                          >
                            Go
                          </motion.button>
                        </form>
                      )}
                    </div>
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
                      <div className="grid grid-cols-4 gap-1.5 bg-black/30 p-2 rounded-2xl border border-fuchsia-400/25">
                        {cards.map((emoji, idx) => {
                          const isOpen = matched.has(idx) || flipped.has(idx);
                          return (
                            <motion.button
                              key={idx}
                              type="button"
                              whileHover={!isOpen ? { scale: 1.07 } : undefined}
                              whileTap={!isOpen ? { scale: 0.9 } : undefined}
                              animate={isOpen ? { scale: [0.85, 1.08, 1] } : undefined}
                              disabled={isOpen || Boolean(message.game.winner || message.game.isDraw)}
                              onClick={() => onGameMove?.(message, { cardIndex: idx })}
                              className={`h-11 rounded-xl text-lg flex items-center justify-center border transition-all ${
                                matched.has(idx)
                                  ? 'bg-emerald-500/30 border-emerald-400 shadow-sm shadow-emerald-500/20'
                                  : isOpen
                                    ? 'bg-cyan-500/30 border-cyan-400'
                                    : 'bg-white/[0.08] border-fuchsia-300/30 hover:border-fuchsia-400 text-fuchsia-300 font-black text-xs'
                              }`}
                            >
                              {isOpen ? emoji : '✦'}
                            </motion.button>
                          );
                        })}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-bold px-1 text-fuchsia-200">
                        <span>
                          {scoreEntries.length > 0
                            ? scoreEntries
                              .map(([uid, sc]) => `${uid === user?._id ? 'You' : (message.game.names?.[uid] || 'Player')}: ${sc}`)
                              .join(' · ')
                            : 'Tap 2 cards to match pairs!'}
                        </span>
                        {message.game.winner && (
                          <span className="text-amber-300 font-black">
                            🏆 {message.game.winner === user?._id ? 'You Won!' : `${message.game.winnerName || 'Winner'} Won!`}
                          </span>
                        )}
                        {message.game.isDraw && <span className="text-amber-300">🤝 Tie!</span>}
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
                      <div className="p-3 rounded-2xl bg-black/30 border border-lime-400/35 text-center space-y-2">
                        <div className="flex items-center justify-between text-[10px] font-bold text-lime-200/90">
                          <span>Lives: {'❤️'.repeat(Math.max(0, maxWrong - wrongCount))}{'🖤'.repeat(Math.min(maxWrong, wrongCount))}</span>
                          <span>{word.length} letters</span>
                        </div>
                        <p className="text-lg font-mono font-black tracking-[0.25em] text-lime-300 drop-shadow-[0_0_8px_rgba(163,230,53,0.4)]">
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
                              <motion.button
                                key={letter}
                                type="button"
                                whileTap={!used ? { scale: 0.84 } : undefined}
                                disabled={used}
                                onClick={() => onGameMove?.(message, { letter })}
                                className={`w-6 h-6 rounded-md text-[10px] font-black border transition-all ${
                                  hit
                                    ? 'bg-emerald-500/35 border-emerald-400 text-emerald-200'
                                    : used
                                      ? 'bg-black/30 border-transparent text-white/30'
                                      : 'bg-white/[0.08] border-lime-300/25 hover:border-lime-400 hover:bg-lime-500/20 text-white'
                                }`}
                              >
                                {letter}
                              </motion.button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between px-1">
                          <p className="text-[11px] font-black text-lime-200">
                            {solved ? '🎉 Word Cracked!' : `💀 Answer: ${word}`}
                          </p>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.92 }}
                            onClick={() => onGameMove?.(message, { rematch: true })}
                            className="px-2.5 py-1 rounded-full bg-lime-400 text-slate-950 text-[10px] font-black flex items-center gap-1"
                          >
                            <RotateCcw size={10} /> New Word
                          </motion.button>
                        </div>
                      )}
                    </>
                  );
                })()}

                {message.game.type === 'tod' && (
                  <div className="space-y-2.5">
                    {message.game.prompt ? (
                      <motion.div
                        key={message.game.prompt}
                        initial={{ opacity: 0, scale: 0.94 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="p-3 rounded-2xl bg-black/30 border border-pink-400/35 space-y-1.5"
                      >
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${
                            message.game.mode === 'truth'
                              ? 'bg-cyan-400 text-slate-950'
                              : 'bg-pink-500 text-white'
                          }`}
                        >
                          {message.game.mode}
                        </span>
                        <p className="text-xs font-semibold leading-relaxed text-white">{message.game.prompt}</p>
                        {message.game.pickerName && (
                          <p className="text-[10px] text-pink-200/75">Drawn by {message.game.pickerName}</p>
                        )}
                      </motion.div>
                    ) : (
                      <p className="text-xs text-pink-100/80 text-center py-1">
                        Choose Truth or Dare to draw a challenge!
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => onGameMove?.(message, { drawMode: 'truth' })}
                        className="py-2 rounded-xl bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-400/60 text-cyan-200 text-xs font-black uppercase tracking-wider shadow"
                      >
                        💬 Truth
                      </motion.button>
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => onGameMove?.(message, { drawMode: 'dare' })}
                        className="py-2 rounded-xl bg-pink-500/25 hover:bg-pink-500/35 border border-pink-400/60 text-pink-200 text-xs font-black uppercase tracking-wider shadow"
                      >
                        🔥 Dare
                      </motion.button>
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
                        className={`w-full relative overflow-hidden rounded-xl border px-3 py-2 text-left transition-all ${voted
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
              <div className="space-y-2 w-full max-w-[270px] sm:min-w-[240px] py-1">
                <div className="flex items-center gap-3">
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
                    <div className="flex justify-between items-center text-[10px] font-mono opacity-80 gap-1">
                      <span>Voice · {formatDuration(audioDuration)}</span>
                      <div className="flex items-center gap-1">
                        {message.transcript && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowTranscript((prev) => !prev);
                            }}
                            className={`px-1.5 py-0.5 rounded-md font-bold transition-colors ${
                              showTranscript ? 'bg-neo-primary text-black' : 'bg-black/25 hover:bg-neo-primary hover:text-black'
                            }`}
                            title="Toggle Voice Transcript"
                          >
                            Aa
                          </button>
                        )}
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
                </div>
                {message.transcript && showTranscript && (
                  <div className="px-3 py-2 rounded-xl bg-black/25 border border-white/10 text-xs leading-relaxed text-neo-text">
                    <span className="text-[9px] font-black uppercase tracking-wider text-neo-primary block mb-0.5">
                      Voice Transcript
                    </span>
                    {message.transcript}
                  </div>
                )}
              </div>
            )}

            {/* Synced Watch Party Card */}
            {message.watchParty && (
              <div className="w-[min(280px,calc(100vw-7rem))] sm:w-[300px] rounded-2xl bg-black/30 border border-rose-400/35 overflow-hidden space-y-2.5 p-2.5 my-0.5">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 text-rose-400 min-w-0">
                    <Tv size={14} className="flex-shrink-0" />
                    <span className="text-xs font-black uppercase tracking-wider truncate">
                      {message.watchParty.title || 'Watch Party'}
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase flex-shrink-0 ${
                    message.watchParty.isPlaying ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
                  }`}>
                    {message.watchParty.isPlaying ? 'LIVE SYNC' : 'PAUSED'}
                  </span>
                </div>

                {watchExpanded ? (
                  <div
                    className="relative w-full rounded-xl overflow-hidden bg-black border border-white/10"
                    style={{ aspectRatio: '16 / 9' }}
                  >
                    <iframe
                      title={message.watchParty.title || 'Watch Party Video'}
                      src={`https://www.youtube.com/embed/${encodeURIComponent(message.watchParty.videoId)}?autoplay=${message.watchParty.isPlaying ? 1 : 0}&rel=0`}
                      className="absolute inset-0 w-full h-full border-0 block"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setWatchExpanded(true);
                    }}
                    style={{ aspectRatio: '16 / 9' }}
                    className="relative w-full rounded-xl overflow-hidden group border border-white/10 block bg-black"
                  >
                    <img
                      src={`https://img.youtube.com/vi/${encodeURIComponent(message.watchParty.videoId)}/hqdefault.jpg`}
                      alt="Watch Party Preview"
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-1">
                      <span className="w-10 h-10 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-lg">
                        <Play size={18} className="ml-0.5" />
                      </span>
                      <span className="text-[10px] font-black uppercase tracking-wider text-white">Join Watch Party</span>
                    </div>
                  </button>
                )}

                <div className="flex items-center justify-between gap-2 text-[10px] min-w-0">
                  <span className="text-neo-text-dim truncate min-w-0">
                    Synced by {message.watchParty.syncedBy || 'Host'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onWatchPartySync?.(message, !message.watchParty.isPlaying);
                    }}
                    className="px-2.5 py-1 rounded-full bg-rose-500/20 hover:bg-rose-500 hover:text-white text-rose-300 font-black uppercase tracking-wider transition-colors flex-shrink-0"
                  >
                    {message.watchParty.isPlaying ? 'Pause All' : 'Play All'}
                  </button>
                </div>
              </div>
            )}

            {/* Time-Capsule Locked Message */}
            {message.capsule && isCapsuleLocked ? (
              <div className="w-full max-w-[265px] p-3 rounded-2xl bg-black/30 border border-amber-400/40 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
                    <Hourglass size={12} className="animate-spin" /> Time Capsule Sealed
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-mono font-bold">
                    {formatCapsuleRemaining(message.capsule.unlockAtMs - capsuleNowMs)}
                  </span>
                </div>
                <p className="text-xs text-neo-text-dim">
                  Message locked by {message.capsule.createdByName || message.senderName}. Unlocks automatically when the countdown ends.
                </p>
              </div>
            ) : message.ghostVanished ? (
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
                {message.capsule && !isCapsuleLocked && (
                  <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-amber-300 mb-1">
                    <Hourglass size={11} />
                    <span>Time Capsule Unlocked ✨</span>
                  </div>
                )}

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

                {message.text && message.whisper ? (
                  <div
                    onClick={handlePeekWhisper}
                    className="cursor-pointer select-none space-y-1"
                    title="Tap to peek for 4s"
                  >
                    <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-indigo-300">
                      <Lock size={10} />
                      <span>{whisperPeeking ? 'Whisper (auto-hides in 4s)' : 'Whisper · Tap to Peek'}</span>
                    </div>
                    <p className={`text-[14px] md:text-[15px] leading-relaxed font-light tracking-wide whitespace-pre-wrap break-words transition-all duration-200 ${whisperPeeking ? 'blur-0 opacity-100' : 'blur-[5px] opacity-75'}`}>
                      {renderFormattedText(message.text, searchQuery)}
                    </p>
                  </div>
                ) : message.text && (
                  <p className="text-[14px] md:text-[15px] leading-relaxed font-light tracking-wide whitespace-pre-wrap break-words">
                    {renderFormattedText(message.text, searchQuery)}
                  </p>
                )}

                {(translating || translatedText) && (
                  <div className="mt-2 p-2.5 rounded-xl bg-black/25 border border-cyan-400/30 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9px] font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1">
                        <Languages size={10} /> {translating ? 'Translating...' : `Translated (${translateLang.toUpperCase()})`}
                      </span>
                      <div className="flex items-center gap-1">
                        {['en', 'hi', 'ta', 'es', 'ja'].map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (code !== translateLang) handleTranslate(code);
                            }}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                              translateLang === code ? 'bg-cyan-400 text-slate-950' : 'bg-white/10 text-neo-text-dim hover:text-white'
                            }`}
                          >
                            {code}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTranslatedText('');
                          }}
                          className="text-neo-text-dim hover:text-white ml-1"
                        >
                          <X size={11} />
                        </button>
                      </div>
                    </div>
                    {translatedText && (
                      <p className="text-xs leading-relaxed text-cyan-50">{translatedText}</p>
                    )}
                  </div>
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
                  {message.silent && (
                    <BellOff size={10} className="text-neo-text-dim" title="Sent silently (no sound)" />
                  )}
                  {message.scheduledSent && (
                    <Clock size={10} className="text-neo-cyan" title="Scheduled message" />
                  )}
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
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border shadow-sm transition-transform active:scale-90 ${iReacted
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
