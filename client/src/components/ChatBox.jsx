import { useEffect, useState, useRef, useMemo, useCallback } from 'react';
import { useChat } from '../context/ChatContext';
import { useCall } from '../context/CallContext';
import { db } from '../firebase';
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  serverTimestamp,
  updateDoc,
  deleteDoc,
  doc,
  increment,
  writeBatch,
  getDocs,
  arrayRemove,
  deleteField
} from 'firebase/firestore';
import { uploadImageWithFallback, uploadAudioWithFallback } from '../utils/mediaUpload';
import {
  Send,
  Smile,
  Paperclip,
  Search,
  Mic,
  ArrowLeft,
  X,
  CheckCircle2,
  UserX,
  ChevronUp,
  ChevronDown,
  Square,
  Trash2,
  Reply,
  Clock,
  Phone,
  Video,
  Wifi,
  Sticker,
  Pin,
  Pencil,
  BarChart2,
  Sparkles,
  EyeOff,
  Plus,
  Paintbrush,
  Gamepad2,
  Ghost,
  Wand2,
  Palette
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import MessageItem from './MessageItem';
import ContactDrawer from './ContactDrawer';
import ChatMenu from './ChatMenu';
import ThemeSelector from './ThemeSelector';
import Logo from './Logo';
import GroupInfoDrawer from './GroupInfoDrawer';
import EmojiPicker from './EmojiPicker';
import PollModal from './PollModal';
import ForwardModal from './ForwardModal';
import SharedMediaModal from './SharedMediaModal';
import DoodleModal from './DoodleModal';
import GameModal from './GameModal';
import EffectOverlay from './EffectOverlay';
import { themes } from '../utils/themes';

const SLASH_COMMANDS = [
  { cmd: '/c4', desc: 'Start Connect 4 Arena (🔴 vs 🟡)' },
  { cmd: '/ttt', desc: 'Start a live Tic-Tac-Toe duel' },
  { cmd: '/rps', desc: 'Challenge to Rock Paper Scissors' },
  { cmd: '/memory', desc: 'Play Cosmic Memory Pair Flip' },
  { cmd: '/word', desc: 'Start Word Guess / Hangman duel' },
  { cmd: '/tod', desc: 'Play Truth or Dare party prompts' },
  { cmd: '/doodle', desc: 'Open Neon Sketch & Doodle Pad' },
  { cmd: '/poll', desc: 'Create an interactive in-chat poll' },
  { cmd: '/ghost', desc: 'Toggle 10s self-destruct secret mode' },
  { cmd: '/confetti', desc: 'Burst screen with Confetti 🎉' },
  { cmd: '/hearts', desc: 'Burst screen with Hearts ❤️' },
  { cmd: '/lightning', desc: 'Burst screen with Thunder ⚡' },
  { cmd: '/fire', desc: 'Burst screen with Flames 🔥' },
  { cmd: '/flip', desc: 'Flip a coin (Heads or Tails)' },
  { cmd: '/roll', desc: 'Roll a 6-sided dice' },
  { cmd: '/shrug', desc: 'Insert ¯\\_(ツ)_/¯' },
  { cmd: '/spoiler', desc: 'Wrap hidden ||spoiler text||' },
  { cmd: '/spark', desc: 'Send a hype anime spark!' }
];

const TTT_WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
];

const MEMORY_EMOJIS = ['⚡', '🔥', '🚀', '🐉', '🎮', '🌟'];

const buildMemoryDeck = () => {
  const deck = [...MEMORY_EMOJIS, ...MEMORY_EMOJIS];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
};

const HANGMAN_WORDS = [
  'PIKACHU',
  'OMNITRIX',
  'DORAEMON',
  'SHINCHAN',
  'DRACONIUM',
  'NARUTO',
  'RASENGAN',
  'COSMIFY',
  'SUPERSAIYAN',
  'SPIDERMAN',
  'STARLIGHT',
  'GALAXY'
];

const TOD_PROMPTS = {
  truth: [
    'Who was your favorite cartoon hero growing up?',
    'What is the funniest text you accidentally sent to the wrong chat?',
    'If you could have one Doraemon gadget for a week, which one would you pick?',
    'What song do you secretly replay on repeat?',
    'Which friend in this app texts back the fastest?'
  ],
  dare: [
    'Send a Doodle drawing of a Pikachu or alien in 20 seconds!',
    'Reply to your next 3 messages using ONLY emojis or stickers!',
    'Set your Vibe badge to "🎮 Gaming" for the next hour!',
    'Send a Ghost 10s secret compliment right now!',
    'Challenge the next person who replies to a Connect 4 match!'
  ]
};

const checkConnect4Win = (board) => {
  const ROWS = 6;
  const COLS = 7;
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const sym = board[r * COLS + c];
      if (!sym) continue;
      for (const [dr, dc] of directions) {
        const cells = [r * COLS + c];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) break;
          if (board[nr * COLS + nc] !== sym) break;
          cells.push(nr * COLS + nc);
        }
        if (cells.length === 4) return cells;
      }
    }
  }
  return null;
};

const formatLastSeen = (ts) => {
  if (!ts) return 'offline';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
  if (!date || Number.isNaN(date.getTime())) return 'offline';

  const now = new Date();
  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (date.toDateString() === now.toDateString()) {
    return `last seen today at ${timeStr}`;
  }
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return `last seen yesterday at ${timeStr}`;
  }
  return `last seen ${date.toLocaleDateString([], { day: 'numeric', month: 'short' })} at ${timeStr}`;
};

const formatRecordTime = (secs) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

const ChatBox = () => {
  const { selectedChat, user, setSelectedChat, updateSettings } = useChat();
  const { startCall, turnConfigured } = useCall();
  const [pendingCallType, setPendingCallType] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isContactDrawerOpen, setIsContactDrawerOpen] = useState(false);
  const [isGroupInfoOpen, setIsGroupInfoOpen] = useState(false);
  const [isThemeSelectorOpen, setIsThemeSelectorOpen] = useState(false);
  const [liveOtherUser, setLiveOtherUser] = useState(null);

  // Media & Emoji & Reply states
  const [imagePreview, setImagePreview] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [pickerMode, setPickerMode] = useState('emojis'); // 'emojis' | 'stickers'
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [forwardTarget, setForwardTarget] = useState(null);
  const [isPollModalOpen, setIsPollModalOpen] = useState(false);
  const [isSharedMediaOpen, setIsSharedMediaOpen] = useState(false);
  const [isDoodleModalOpen, setIsDoodleModalOpen] = useState(false);
  const [isGameModalOpen, setIsGameModalOpen] = useState(false);
  const [showToolsTray, setShowToolsTray] = useState(false);
  const [ghostMode, setGhostMode] = useState(false);
  const [selectedEffect, setSelectedEffect] = useState(null);
  const [activeEffect, setActiveEffect] = useState(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const lastSeenEffectMsgIdRef = useRef(null);
  const initialMsgLoadRef = useRef(true);

  // Voice recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const recordDurationRef = useRef(0);

  // In-chat Search states
  const [showSearch, setShowSearch] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);

  // Typing indicator throttling
  const lastTypingSentRef = useRef(0);
  const typingClearTimeoutRef = useRef(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fileInputRef = useRef();
  const textInputRef = useRef();
  const feedRef = useRef();
  const scrollRef = useRef();

  const otherParticipant = liveOtherUser || selectedChat?.otherParticipant;
  const isBlocked = !selectedChat?.isGroup && user?.blockedUsers?.includes(otherParticipant?._id);
  const chatTheme = selectedChat?.theme || user?.defaultTheme || 'default';
  const wallpaper = user?.chatWallpaper || 'auto';

  const isChatPinned = Boolean(selectedChat?._id && user?.pinnedChats?.includes(selectedChat._id));
  const isChatMuted = Boolean(selectedChat?._id && user?.mutedChats?.includes(selectedChat._id));
  const isChatArchived = Boolean(selectedChat?._id && user?.archivedChats?.includes(selectedChat._id));

  // Reset transient UI & restore per-chat draft when switching chats
  useEffect(() => {
    setShowSearch(false);
    setChatSearchQuery('');
    setMatchIndex(0);
    setReplyingTo(null);
    setEditingMessage(null);
    setForwardTarget(null);
    setIsSharedMediaOpen(false);
    setIsDoodleModalOpen(false);
    setIsGameModalOpen(false);
    setShowToolsTray(false);
    setGhostMode(false);
    setSelectedEffect(null);
    initialMsgLoadRef.current = true;
    lastSeenEffectMsgIdRef.current = null;
    setShowScrollBottom(false);
    setShowEmojiPicker(false);
    setImagePreview(null);
    setError(null);
    setLiveOtherUser(null);

    if (selectedChat?._id) {
      try {
        const savedDraft = localStorage.getItem(`cosmify_draft_${selectedChat._id}`) || '';
        setNewMessage(savedDraft);
      } catch {
        setNewMessage('');
      }
    } else {
      setNewMessage('');
    }
  }, [selectedChat?._id]);

  // Periodically refresh typing expiry
  useEffect(() => {
    if (!selectedChat?.typing || Object.keys(selectedChat.typing).length === 0) return;
    const interval = setInterval(() => setNowMs(Date.now()), 2000);
    return () => clearInterval(interval);
  }, [selectedChat?.typing]);

  // Fetch & listen to messages
  useEffect(() => {
    if (!selectedChat?._id) {
      setMessages([]);
      return;
    }

    setLoading(true);
    setError(null);
    const q = query(
      collection(db, 'messages'),
      where('conversationId', '==', selectedChat._id),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(d => {
        const data = d.data();
        const createdAt = data.createdAt
          ? (data.createdAt.toDate?.()?.toISOString() || new Date(data.createdAt).toISOString())
          : new Date().toISOString();

        return {
          _id: d.id,
          ...data,
          createdAt
        };
      });

      const now = new Date();
      const filteredMsgs = msgs.filter(msg => {
        if (!user?.disappearingMessages || user?.disappearingMessages === 'off') return true;
        const msgDate = new Date(msg.createdAt);
        if (Number.isNaN(msgDate.getTime())) return true;
        const diffInHours = (now - msgDate) / (1000 * 60 * 60);

        if (user.disappearingMessages === '1d') return diffInHours <= 24;
        if (user.disappearingMessages === '7d') return diffInHours <= 24 * 7;
        if (user.disappearingMessages === '90d') return diffInHours <= 24 * 90;
        return true;
      });

      setMessages(filteredMsgs);
      setLoading(false);

      if (initialMsgLoadRef.current) {
        initialMsgLoadRef.current = false;
        const newest = filteredMsgs[filteredMsgs.length - 1];
        if (newest) lastSeenEffectMsgIdRef.current = newest._id;
      } else {
        const newest = filteredMsgs[filteredMsgs.length - 1];
        if (newest?.effect && newest._id !== lastSeenEffectMsgIdRef.current) {
          lastSeenEffectMsgIdRef.current = newest._id;
          setActiveEffect({ type: newest.effect, key: Date.now() });
        }
      }
    }, (err) => {
      console.error("Error fetching messages:", err);
      setError("Failed to load messages. Check Firestore rules.");
      setLoading(false);
    });

    return () => unsubscribe();
  }, [selectedChat?._id, user?.disappearingMessages]);

  // Mark incoming messages as seen & clear unread count
  useEffect(() => {
    if (!selectedChat?._id || !user?._id) return;

    const hasUnread = (selectedChat.unreadCounts?.[user._id] || 0) > 0;
    const unseenMsgs = messages.filter(m => m.senderId !== user._id && m.status !== 'seen');
    if (!hasUnread && unseenMsgs.length === 0) return;

    const markAsSeen = async () => {
      try {
        const batch = writeBatch(db);
        unseenMsgs.forEach((msg) => {
          batch.update(doc(db, 'messages', msg._id), { status: 'seen' });
        });

        const convRef = doc(db, 'conversations', selectedChat._id);
        const convUpdates = {
          [`unreadCounts.${user._id}`]: 0
        };

        if (
          selectedChat.lastMessage &&
          selectedChat.lastMessage.senderId !== user._id &&
          selectedChat.lastMessage.senderId !== 'system' &&
          selectedChat.lastMessage.status !== 'seen'
        ) {
          convUpdates['lastMessage.status'] = 'seen';
        }

        batch.update(convRef, convUpdates);
        await batch.commit();
      } catch (err) {
        console.error("Error marking as seen:", err);
      }
    };

    const timeout = setTimeout(markAsSeen, 350);
    return () => clearTimeout(timeout);
  }, [messages, selectedChat?._id, selectedChat?.unreadCounts, selectedChat?.lastMessage, user?._id]);

  // Live listener for other participant's full profile, status, lastSeen, and privacy
  useEffect(() => {
    const otherId = selectedChat?.otherParticipant?._id;
    if (!otherId || selectedChat?.isGroup) return;

    const otherUserRef = doc(db, 'users', otherId);
    const unsubscribe = onSnapshot(otherUserRef, (docSnap) => {
      if (docSnap.exists()) {
        setLiveOtherUser({ _id: otherId, ...docSnap.data() });
      }
    });

    return () => unsubscribe();
  }, [selectedChat?.otherParticipant?._id, selectedChat?.isGroup]);

  const otherUserStatus = otherParticipant?.status || 'offline';
  const otherUserLastSeenPrivacy = otherParticipant?.lastSeenPrivacy || 'everyone';
  const canShowStatus = otherUserLastSeenPrivacy !== 'nobody';

  const activeTypers = useMemo(() => {
    if (!selectedChat?.typing) return [];
    return Object.entries(selectedChat.typing)
      .filter(([uid, ts]) => uid !== user?._id && typeof ts === 'number' && nowMs - ts < 5000)
      .map(([uid]) => uid);
  }, [selectedChat?.typing, user?._id, nowMs]);

  // Auto-scroll to bottom on new messages (when not actively searching)
  useEffect(() => {
    if (messages.length > 0 && !showSearch) {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      });
    }
  }, [messages.length, showSearch]);

  // Search matches
  const searchMatches = useMemo(() => {
    const q = chatSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages
      .filter(m => m.text?.toLowerCase().includes(q))
      .map(m => m._id);
  }, [messages, chatSearchQuery]);

  const scrollToMessageId = useCallback((msgId) => {
    const el = document.getElementById(`msg-${msgId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  useEffect(() => {
    if (searchMatches.length > 0) {
      const clamped = Math.min(matchIndex, searchMatches.length - 1);
      if (clamped !== matchIndex) setMatchIndex(clamped);
      scrollToMessageId(searchMatches[clamped]);
    }
  }, [searchMatches, matchIndex, scrollToMessageId]);

  const buildUnreadUpdates = useCallback(() => {
    const otherIds = (selectedChat?.participantIds || []).filter(id => id !== user?._id);
    if (!selectedChat?.unreadCounts) {
      const initial = { [user._id]: 0 };
      otherIds.forEach(id => { initial[id] = 1; });
      return { unreadCounts: initial };
    }
    const updates = {};
    otherIds.forEach(id => {
      updates[`unreadCounts.${id}`] = increment(1);
    });
    return updates;
  }, [selectedChat?.participantIds, selectedChat?.unreadCounts, user?._id]);

  const clearTyping = useCallback(() => {
    if (!selectedChat?._id || !user?._id) return;
    if (typingClearTimeoutRef.current) clearTimeout(typingClearTimeoutRef.current);
    updateDoc(doc(db, 'conversations', selectedChat._id), {
      [`typing.${user._id}`]: deleteField()
    }).catch(() => {});
  }, [selectedChat?._id, user?._id]);

  const saveDraft = (chatId, textVal) => {
    if (!chatId) return;
    try {
      if (textVal && textVal.trim()) {
        localStorage.setItem(`cosmify_draft_${chatId}`, textVal);
      } else {
        localStorage.removeItem(`cosmify_draft_${chatId}`);
      }
      window.dispatchEvent(new Event('cosmify-draft-updated'));
    } catch {
      // ignore storage errors
    }
  };

  const handleTypingChange = (value) => {
    setNewMessage(value);
    if (!editingMessage && selectedChat?._id) {
      saveDraft(selectedChat._id, value);
    }
    if (!selectedChat?._id || !user?._id || isBlocked) return;

    const now = Date.now();
    if (value.trim() && now - lastTypingSentRef.current > 2000) {
      lastTypingSentRef.current = now;
      updateDoc(doc(db, 'conversations', selectedChat._id), {
        [`typing.${user._id}`]: now
      }).catch(() => {});
    }

    if (typingClearTimeoutRef.current) clearTimeout(typingClearTimeoutRef.current);
    if (!value.trim()) {
      clearTyping();
    } else {
      typingClearTimeoutRef.current = setTimeout(clearTyping, 3000);
    }
  };

  const resolveSlashCommandText = (rawText) => {
    const trimmed = rawText.trim();
    const lower = trimmed.toLowerCase();
    if (lower === '/flip') {
      return `🪙 Coin Flip: *${Math.random() < 0.5 ? 'Heads' : 'Tails'}*!`;
    }
    if (lower === '/roll') {
      return `🎲 Rolled a *${Math.floor(Math.random() * 6) + 1}* / 6`;
    }
    if (lower === '/shrug') {
      return '¯\\_(ツ)_/¯';
    }
    if (lower === '/spark') {
      return '⚡ *Cosmic Spark!* Let’s go!';
    }
    return trimmed;
  };

  const triggerScreenEffect = useCallback((effectType) => {
    if (!effectType) return;
    setActiveEffect({ type: effectType, key: Date.now() });
  }, []);

  const handleStartGame = async (gameType, opts = {}) => {
    if (!user?._id || !selectedChat?._id || isBlocked) return;

    let gamePayload;
    let previewLabel;

    if (gameType === 'ttt') {
      gamePayload = {
        type: 'ttt',
        board: Array(9).fill(''),
        players: { X: user._id },
        turnSymbol: 'O',
        turnUid: null,
        winner: null,
        winnerSymbol: null,
        winLine: null,
        isDraw: false
      };
      previewLabel = '🎮 Tic-Tac-Toe Duel';
    } else if (gameType === 'c4') {
      gamePayload = {
        type: 'c4',
        board: Array(42).fill(''),
        players: { R: user._id },
        turnSymbol: 'R',
        winner: null,
        winnerSymbol: null,
        winCells: null,
        isDraw: false
      };
      previewLabel = '🔴🟡 Connect 4 Arena';
    } else if (gameType === 'memory') {
      gamePayload = {
        type: 'memory',
        cards: buildMemoryDeck(),
        matched: [],
        flipped: [],
        scores: { [user._id]: 0 },
        names: { [user._id]: user.username || 'Player 1' },
        winner: null,
        winnerName: null,
        isDraw: false
      };
      previewLabel = '🎴 Cosmic Memory Flip';
    } else if (gameType === 'hangman') {
      const pickedWord =
        opts.customWord && opts.customWord.length >= 3
          ? opts.customWord
          : HANGMAN_WORDS[Math.floor(Math.random() * HANGMAN_WORDS.length)];
      gamePayload = {
        type: 'hangman',
        word: pickedWord,
        guessed: [],
        wrongCount: 0,
        winner: null,
        isDraw: false
      };
      previewLabel = '🔤 Word Guess Duel';
    } else if (gameType === 'tod') {
      gamePayload = {
        type: 'tod',
        mode: null,
        prompt: null,
        pickerName: null
      };
      previewLabel = '🔥 Truth or Dare';
    } else {
      gamePayload = {
        type: 'rps',
        choices: {},
        names: { [user._id]: user.username || 'Player 1' },
        winner: null,
        winnerName: null,
        isDraw: false
      };
      previewLabel = '✊✋✌️ Rock Paper Scissors';
    }
    try {
      await addDoc(collection(db, 'messages'), {
        conversationId: selectedChat._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: '',
        game: gamePayload,
        createdAt: serverTimestamp(),
        status: 'sent'
      });

      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: {
          text: previewLabel,
          senderId: user._id,
          createdAt: serverTimestamp(),
          status: 'sent'
        },
        updatedAt: serverTimestamp(),
        ...buildUnreadUpdates()
      });
    } catch (err) {
      console.error('Start game failed:', err);
      setError('Could not launch mini-game.');
    }
  };

  const handleGameMove = async (msg, payload) => {
    if (!msg?._id || !msg.game || !user?._id) return;
    const game = msg.game;

    if (game.type === 'ttt') {
      if (payload.rematch) {
        const resetGame = {
          type: 'ttt',
          board: Array(9).fill(''),
          players: { X: user._id },
          turnSymbol: 'O',
          turnUid: null,
          winner: null,
          winnerSymbol: null,
          winLine: null,
          isDraw: false
        };
        await updateDoc(doc(db, 'messages', msg._id), { game: resetGame }).catch(console.error);
        return;
      }

      if (game.winner || game.isDraw) return;
      const idx = payload.index;
      const board = [...(game.board || Array(9).fill(''))];
      if (board[idx]) return;

      const players = { ...(game.players || {}) };
      let mySymbol = null;
      if (players.X === user._id) mySymbol = 'X';
      else if (players.O === user._id) mySymbol = 'O';
      else if (!players.O) {
        players.O = user._id;
        mySymbol = 'O';
      } else {
        return;
      }

      // First move allowed by creator as X if board is completely empty, otherwise enforce turnSymbol
      const isEmptyBoard = board.every((c) => !c);
      const expectedSymbol = isEmptyBoard ? mySymbol : (game.turnSymbol || 'X');
      if (!isEmptyBoard && mySymbol !== expectedSymbol) return;

      board[idx] = mySymbol;

      let winLine = null;
      for (const line of TTT_WIN_LINES) {
        const [a, b, c] = line;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
          winLine = line;
          break;
        }
      }
      const isDraw = !winLine && board.every(Boolean);
      const nextSymbol = mySymbol === 'X' ? 'O' : 'X';

      await updateDoc(doc(db, 'messages', msg._id), {
        game: {
          ...game,
          board,
          players,
          turnSymbol: nextSymbol,
          turnUid: players[nextSymbol] || null,
          winner: winLine ? user._id : null,
          winnerSymbol: winLine ? mySymbol : null,
          winLine,
          isDraw
        }
      }).catch(console.error);
      return;
    }

    if (game.type === 'rps') {
      if (payload.rematch) {
        await updateDoc(doc(db, 'messages', msg._id), {
          game: {
            type: 'rps',
            choices: {},
            names: { [user._id]: user.username || 'Player 1' },
            winner: null,
            winnerName: null,
            isDraw: false
          }
        }).catch(console.error);
        return;
      }

      const move = payload.rpsMove;
      if (!move) return;
      const choices = { ...(game.choices || {}) };
      const names = { ...(game.names || {}), [user._id]: user.username || 'Player' };
      if (choices[user._id] || Object.keys(choices).length >= 2) return;
      choices[user._id] = move;

      const entries = Object.entries(choices);
      let winner = null;
      let winnerName = null;
      let isDraw = false;

      if (entries.length >= 2) {
        const [[u1, m1], [u2, m2]] = entries;
        if (m1 === m2) {
          isDraw = true;
        } else if (
          (m1 === 'rock' && m2 === 'scissors') ||
          (m1 === 'paper' && m2 === 'rock') ||
          (m1 === 'scissors' && m2 === 'paper')
        ) {
          winner = u1;
          winnerName = names[u1] || 'Player 1';
        } else {
          winner = u2;
          winnerName = names[u2] || 'Player 2';
        }
      }

      await updateDoc(doc(db, 'messages', msg._id), {
        game: { ...game, choices, names, winner, winnerName, isDraw }
      }).catch(console.error);
      return;
    }

    if (game.type === 'c4') {
      if (payload.rematch) {
        await updateDoc(doc(db, 'messages', msg._id), {
          game: {
            type: 'c4',
            board: Array(42).fill(''),
            players: { R: user._id },
            turnSymbol: 'R',
            winner: null,
            winnerSymbol: null,
            winCells: null,
            isDraw: false
          }
        }).catch(console.error);
        return;
      }

      if (game.winner || game.isDraw || typeof payload.col !== 'number') return;
      const COLS = 7;
      const ROWS = 6;
      const board = [...(game.board || Array(42).fill(''))];

      const players = { ...(game.players || {}) };
      let mySymbol = null;
      if (players.R === user._id) mySymbol = 'R';
      else if (players.Y === user._id) mySymbol = 'Y';
      else if (!players.Y) {
        players.Y = user._id;
        mySymbol = 'Y';
      } else {
        return;
      }

      const isEmptyBoard = board.every((c) => !c);
      if (!isEmptyBoard && mySymbol !== (game.turnSymbol || 'R')) return;

      let targetCell = -1;
      for (let r = ROWS - 1; r >= 0; r--) {
        const idx = r * COLS + payload.col;
        if (!board[idx]) {
          targetCell = idx;
          break;
        }
      }
      if (targetCell === -1) return;

      board[targetCell] = mySymbol;
      const winCells = checkConnect4Win(board);
      const isDraw = !winCells && board.every(Boolean);
      const nextSymbol = mySymbol === 'R' ? 'Y' : 'R';

      await updateDoc(doc(db, 'messages', msg._id), {
        game: {
          ...game,
          board,
          players,
          turnSymbol: nextSymbol,
          winner: winCells ? user._id : null,
          winnerSymbol: winCells ? mySymbol : null,
          winCells,
          isDraw
        }
      }).catch(console.error);
      return;
    }

    if (game.type === 'memory') {
      if (payload.rematch) {
        await updateDoc(doc(db, 'messages', msg._id), {
          game: {
            type: 'memory',
            cards: buildMemoryDeck(),
            matched: [],
            flipped: [],
            scores: { [user._id]: 0 },
            names: { [user._id]: user.username || 'Player 1' },
            winner: null,
            winnerName: null,
            isDraw: false
          }
        }).catch(console.error);
        return;
      }

      if (game.winner || game.isDraw || typeof payload.cardIndex !== 'number') return;
      const cards = game.cards || [];
      const matched = [...(game.matched || [])];
      let flipped = [...(game.flipped || [])];
      const scores = { ...(game.scores || {}), [user._id]: game.scores?.[user._id] || 0 };
      const names = { ...(game.names || {}), [user._id]: user.username || 'Player' };

      if (matched.includes(payload.cardIndex)) return;
      if (flipped.length >= 2) {
        flipped = [];
      }
      if (flipped.includes(payload.cardIndex)) return;
      flipped.push(payload.cardIndex);

      if (flipped.length === 2) {
        const [a, b] = flipped;
        if (cards[a] && cards[a] === cards[b]) {
          matched.push(a, b);
          flipped = [];
          scores[user._id] = (scores[user._id] || 0) + 1;
        }
      }

      let winner = null;
      let winnerName = null;
      let isDraw = false;
      if (matched.length >= cards.length && cards.length > 0) {
        const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
        if (sorted.length >= 2 && sorted[0][1] === sorted[1][1]) {
          isDraw = true;
        } else if (sorted.length > 0) {
          winner = sorted[0][0];
          winnerName = names[winner] || 'Player';
        }
      }

      await updateDoc(doc(db, 'messages', msg._id), {
        game: { ...game, matched, flipped, scores, names, winner, winnerName, isDraw }
      }).catch(console.error);
      return;
    }

    if (game.type === 'hangman') {
      if (payload.rematch) {
        const nextWord = HANGMAN_WORDS[Math.floor(Math.random() * HANGMAN_WORDS.length)];
        await updateDoc(doc(db, 'messages', msg._id), {
          game: {
            type: 'hangman',
            word: nextWord,
            guessed: [],
            wrongCount: 0,
            winner: null,
            isDraw: false
          }
        }).catch(console.error);
        return;
      }

      const letter = payload.letter;
      if (!letter) return;
      const word = game.word || 'COSMIFY';
      const guessed = [...(game.guessed || [])];
      if (guessed.includes(letter)) return;
      guessed.push(letter);
      const wrongCount = (game.wrongCount || 0) + (word.includes(letter) ? 0 : 1);
      const solved = word.split('').every((ch) => guessed.includes(ch));

      await updateDoc(doc(db, 'messages', msg._id), {
        game: {
          ...game,
          guessed,
          wrongCount,
          winner: solved ? user._id : null,
          isDraw: false
        }
      }).catch(console.error);
      return;
    }

    if (game.type === 'tod' && payload.drawMode) {
      const pool = TOD_PROMPTS[payload.drawMode] || TOD_PROMPTS.truth;
      const prompt = pool[Math.floor(Math.random() * pool.length)];
      await updateDoc(doc(db, 'messages', msg._id), {
        game: {
          ...game,
          mode: payload.drawMode,
          prompt,
          pickerName: user.username || 'Player'
        }
      }).catch(console.error);
    }
  };

  const handleGhostExpire = useCallback(async (msg) => {
    if (!msg?._id || msg.ghostVanished) return;
    try {
      await updateDoc(doc(db, 'messages', msg._id), {
        ghostVanished: true,
        text: ''
      });
    } catch (err) {
      console.error('Ghost expire update failed:', err);
    }
  }, []);

  const handleSendDoodle = async (file) => {
    if (!file || !user?._id || !selectedChat?._id || isBlocked) return;
    setError(null);
    const imageUrl = await uploadImageWithFallback(
      file,
      `doodles/${selectedChat._id}/${Date.now()}.png`
    );
    await addDoc(collection(db, 'messages'), {
      conversationId: selectedChat._id,
      senderId: user._id,
      senderName: user.username,
      senderAvatar: user.avatar,
      text: '🎨 Doodle',
      imageUrl,
      createdAt: serverTimestamp(),
      status: 'sent'
    });
    await updateDoc(doc(db, 'conversations', selectedChat._id), {
      lastMessage: {
        text: '🎨 Sent a doodle',
        senderId: user._id,
        createdAt: serverTimestamp(),
        status: 'sent'
      },
      updatedAt: serverTimestamp(),
      ...buildUnreadUpdates()
    });
  };

  const handleSlashSelect = (cmd) => {
    if (cmd === '/poll') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      setIsPollModalOpen(true);
      return;
    }
    if (cmd === '/ttt') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      handleStartGame('ttt');
      return;
    }
    if (cmd === '/c4') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      handleStartGame('c4');
      return;
    }
    if (cmd === '/memory') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      handleStartGame('memory');
      return;
    }
    if (cmd === '/word') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      handleStartGame('hangman');
      return;
    }
    if (cmd === '/tod') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      handleStartGame('tod');
      return;
    }
    if (cmd === '/rps') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      handleStartGame('rps');
      return;
    }
    if (cmd === '/doodle') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      setIsDoodleModalOpen(true);
      return;
    }
    if (cmd === '/ghost') {
      setGhostMode((prev) => !prev);
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      textInputRef.current?.focus();
      return;
    }
    if (['/confetti', '/hearts', '/lightning', '/fire'].includes(cmd)) {
      const fx = cmd.slice(1);
      setSelectedEffect(fx);
      triggerScreenEffect(fx);
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      textInputRef.current?.focus();
      return;
    }
    if (cmd === '/spoiler') {
      const next = '||hidden spoiler||';
      setNewMessage(next);
      saveDraft(selectedChat?._id, next);
      textInputRef.current?.focus();
      return;
    }
    setNewMessage(cmd);
    textInputRef.current?.focus();
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (imagePreview) {
      await sendImage();
      return;
    }
    if (!newMessage.trim() || !user?._id || !selectedChat?._id || isBlocked) return;

    const rawCmd = newMessage.trim().toLowerCase();
    if (!editingMessage) {
      if (rawCmd === '/poll') { handleSlashSelect('/poll'); return; }
      if (rawCmd === '/ttt') { handleSlashSelect('/ttt'); return; }
      if (rawCmd === '/c4') { handleSlashSelect('/c4'); return; }
      if (rawCmd === '/memory') { handleSlashSelect('/memory'); return; }
      if (rawCmd === '/word') { handleSlashSelect('/word'); return; }
      if (rawCmd === '/tod') { handleSlashSelect('/tod'); return; }
      if (rawCmd === '/rps') { handleSlashSelect('/rps'); return; }
      if (rawCmd === '/doodle') { handleSlashSelect('/doodle'); return; }
      if (rawCmd === '/ghost') { handleSlashSelect('/ghost'); return; }
      if (['/confetti', '/hearts', '/lightning', '/fire'].includes(rawCmd)) {
        handleSlashSelect(rawCmd);
        return;
      }
    }

    const text = editingMessage ? newMessage.trim() : resolveSlashCommandText(newMessage);

    // Edit existing message flow
    if (editingMessage) {
      const target = editingMessage;
      setNewMessage('');
      setEditingMessage(null);
      setShowEmojiPicker(false);
      setError(null);
      clearTyping();
      try {
        await updateDoc(doc(db, 'messages', target._id), {
          text,
          edited: true,
          editedAt: serverTimestamp()
        });
        const isLatest = messages[messages.length - 1]?._id === target._id;
        if (isLatest) {
          await updateDoc(doc(db, 'conversations', selectedChat._id), {
            'lastMessage.text': text
          });
        }
      } catch (err) {
        console.error('Edit message failed:', err);
        setError('Could not edit message.');
      }
      return;
    }

    const replyPayload = replyingTo
      ? {
          _id: replyingTo._id,
          senderName: replyingTo.senderName || otherParticipant?.username || 'User',
          text: replyingTo.text || '',
          imageUrl: replyingTo.imageUrl || null,
          audioUrl: replyingTo.audioUrl || null,
          stickerUrl: replyingTo.stickerUrl || null
        }
      : null;

    const activeFx = selectedEffect;
    const activeGhost = ghostMode;

    setNewMessage('');
    saveDraft(selectedChat._id, '');
    setReplyingTo(null);
    setShowEmojiPicker(false);
    setShowToolsTray(false);
    setSelectedEffect(null);
    setGhostMode(false);
    setError(null);
    clearTyping();

    if (activeFx) {
      triggerScreenEffect(activeFx);
    }

    const tempId = Date.now().toString();
    const optimisticMsg = {
      _id: tempId,
      conversationId: selectedChat._id,
      senderId: user._id,
      senderName: user.username,
      senderAvatar: user.avatar,
      text,
      ...(activeFx ? { effect: activeFx } : {}),
      ...(activeGhost ? { ghostSeconds: 10 } : {}),
      ...(replyPayload ? { replyTo: replyPayload } : {}),
      createdAt: new Date().toISOString(),
      status: 'sending'
    };

    setMessages(prev => [...prev, optimisticMsg]);

    try {
      const msgData = {
        conversationId: selectedChat._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text,
        ...(activeFx ? { effect: activeFx } : {}),
        ...(activeGhost ? { ghostSeconds: 10 } : {}),
        ...(replyPayload ? { replyTo: replyPayload } : {}),
        createdAt: serverTimestamp(),
        status: 'sent'
      };
      await addDoc(collection(db, 'messages'), msgData);

      const convRef = doc(db, 'conversations', selectedChat._id);
      const convUpdate = {
        lastMessage: {
          text: activeGhost ? '👻 Secret message' : text,
          senderId: user._id,
          createdAt: serverTimestamp(),
          status: 'sent'
        },
        updatedAt: serverTimestamp(),
        ...buildUnreadUpdates()
      };

      await updateDoc(convRef, convUpdate);
    } catch (err) {
      console.error("Error sending message:", err);
      setError(`Send failed: ${err.message}`);
      setMessages(prev => prev.filter(m => m._id !== tempId));
      setNewMessage(text);
    }
  };

  const handleFileObject = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Only image files are supported.'); return; }
    if (file.size > 10 * 1024 * 1024) { setError('Image must be under 10MB.'); return; }
    setError(null);
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreview({ file, dataUrl: ev.target.result });
    reader.readAsDataURL(file);
  };

  const handleFileSelect = (e) => {
    handleFileObject(e.target.files[0]);
    e.target.value = '';
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          handleFileObject(file);
          break;
        }
      }
    }
  };

  const sendImage = async () => {
    if (!imagePreview?.file || uploading || isBlocked) return;
    setUploading(true);
    setUploadProgress(0);
    setError(null);
    try {
      const imageUrl = await uploadImageWithFallback(
        imagePreview.file,
        `chat-images/${selectedChat._id}/${Date.now()}_${imagePreview.file.name || 'image.jpg'}`,
        (progress) => setUploadProgress(progress)
      );

      const caption = newMessage.trim();
      await addDoc(collection(db, 'messages'), {
        conversationId: selectedChat._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: caption || '',
        imageUrl,
        createdAt: serverTimestamp(),
        status: 'sent'
      });

      const convRef = doc(db, 'conversations', selectedChat._id);
      await updateDoc(convRef, {
        lastMessage: { text: caption ? `📷 ${caption}` : '📷 Photo', senderId: user._id, createdAt: serverTimestamp(), status: 'sent' },
        updatedAt: serverTimestamp(),
        ...buildUnreadUpdates()
      });

      setImagePreview(null);
      setNewMessage('');
    } catch (err) {
      console.error('Image send error:', err);
      setError(err?.message || 'Image upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  // Voice recording handlers
  const startRecording = async () => {
    if (isBlocked || isRecording) return;
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone requires HTTPS (or Chrome insecure-origin flag for LAN IP).');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recordDurationRef.current = 0;
      setRecordingTime(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.start();
      mediaRecorderRef.current = { recorder, stream };
      setIsRecording(true);

      recordTimerRef.current = setInterval(() => {
        recordDurationRef.current += 1;
        setRecordingTime(recordDurationRef.current);
      }, 1000);
    } catch (err) {
      console.error('Microphone access denied:', err);
      setError('Microphone permission denied or unavailable.');
    }
  };

  const stopRecordingCleanup = () => {
    if (recordTimerRef.current) clearInterval(recordTimerRef.current);
    const current = mediaRecorderRef.current;
    if (current?.stream) {
      current.stream.getTracks().forEach(t => t.stop());
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
  };

  const cancelRecording = () => {
    const current = mediaRecorderRef.current;
    if (current?.recorder && current.recorder.state !== 'inactive') {
      current.recorder.onstop = null;
      current.recorder.stop();
    }
    stopRecordingCleanup();
    setRecordingTime(0);
  };

  const sendVoiceNote = () => {
    const current = mediaRecorderRef.current;
    if (!current?.recorder) return;

    const finalDuration = Math.max(1, recordDurationRef.current);
    current.recorder.onstop = async () => {
      const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
      stopRecordingCleanup();
      if (blob.size < 200) return;

      setUploading(true);
      try {
        const audioUrl = await uploadAudioWithFallback(
          blob,
          `chat-audio/${selectedChat._id}/${Date.now()}.webm`
        );

        await addDoc(collection(db, 'messages'), {
          conversationId: selectedChat._id,
          senderId: user._id,
          senderName: user.username,
          senderAvatar: user.avatar,
          text: '',
          audioUrl,
          audioDuration: finalDuration,
          createdAt: serverTimestamp(),
          status: 'sent'
        });

        await updateDoc(doc(db, 'conversations', selectedChat._id), {
          lastMessage: { text: '🎤 Voice message', senderId: user._id, createdAt: serverTimestamp(), status: 'sent' },
          updatedAt: serverTimestamp(),
          ...buildUnreadUpdates()
        });
      } catch (err) {
        console.error('Voice upload error:', err);
        setError(err?.message || 'Failed to send voice message.');
      } finally {
        setUploading(false);
        setRecordingTime(0);
      }
    };

    current.recorder.stop();
  };

  const handleDeleteMessage = async (msg) => {
    if (!msg?._id || msg.senderId !== user?._id) return;
    try {
      await deleteDoc(doc(db, 'messages', msg._id));
      const remaining = messages.filter(m => m._id !== msg._id);
      const newLast = remaining[remaining.length - 1];
      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: newLast
          ? {
              text: newLast.text || (newLast.stickerUrl ? '✨ Sticker' : newLast.imageUrl ? '📷 Photo' : newLast.audioUrl ? '🎤 Voice message' : ''),
              senderId: newLast.senderId,
              createdAt: serverTimestamp(),
              status: newLast.status || 'sent'
            }
          : null
      });
    } catch (err) {
      console.error('Delete message failed:', err);
      setError('Could not delete message.');
    }
  };

  const handleReactMessage = async (msg, emoji) => {
    if (!msg?._id || !user?._id) return;
    const currentUsers = msg.reactions?.[emoji] || [];
    const nextUsers = currentUsers.includes(user._id)
      ? currentUsers.filter((id) => id !== user._id)
      : [...currentUsers, user._id];
    try {
      await updateDoc(doc(db, 'messages', msg._id), {
        [`reactions.${emoji}`]: nextUsers
      });
    } catch (err) {
      console.error('Reaction update failed:', err);
      setError('Could not update reaction.');
    }
  };

  const handleStarMessage = async (msg) => {
    if (!msg?._id || !user?._id) return;
    const currentStars = Array.isArray(msg.starredBy) ? msg.starredBy : [];
    const nextStars = currentStars.includes(user._id)
      ? currentStars.filter((id) => id !== user._id)
      : [...currentStars, user._id];
    try {
      await updateDoc(doc(db, 'messages', msg._id), { starredBy: nextStars });
    } catch (err) {
      console.error('Star update failed:', err);
      setError('Could not update star status.');
    }
  };

  const toggleChatPreference = async (field) => {
    if (!selectedChat?._id || !user?._id) return;
    const current = Array.isArray(user[field]) ? user[field] : [];
    const next = current.includes(selectedChat._id)
      ? current.filter((id) => id !== selectedChat._id)
      : [...current, selectedChat._id];
    await updateSettings({ [field]: next });
  };

  const handlePinMessage = async (msg) => {
    if (!selectedChat?._id || !msg?._id) return;
    const isAlreadyPinned = selectedChat.pinnedMessage?._id === msg._id;
    try {
      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        pinnedMessage: isAlreadyPinned
          ? null
          : {
              _id: msg._id,
              senderName: msg.senderName || 'User',
              text: msg.text || (msg.stickerUrl ? '✨ Sticker' : msg.imageUrl ? '📷 Photo' : msg.audioUrl ? '🎤 Voice message' : msg.poll ? `📊 ${msg.poll.question}` : 'Message')
            }
      });
    } catch (err) {
      console.error('Pin update failed:', err);
      setError('Could not update pinned message.');
    }
  };

  const handleForwardMessage = async (msg, targets) => {
    if (!user?._id || !targets?.length) return;
    try {
      for (const chat of targets) {
        await addDoc(collection(db, 'messages'), {
          conversationId: chat._id,
          senderId: user._id,
          senderName: user.username,
          senderAvatar: user.avatar,
          text: msg.text || '',
          ...(msg.imageUrl ? { imageUrl: msg.imageUrl } : {}),
          ...(msg.stickerUrl ? { stickerUrl: msg.stickerUrl } : {}),
          ...(msg.audioUrl ? { audioUrl: msg.audioUrl, audioDuration: msg.audioDuration || 0 } : {}),
          forwarded: true,
          createdAt: serverTimestamp(),
          status: 'sent'
        });

        const otherIds = (chat.participantIds || []).filter((id) => id !== user._id);
        const unreadPatch = {};
        if (!chat.unreadCounts) {
          const initial = { [user._id]: 0 };
          otherIds.forEach((id) => { initial[id] = 1; });
          unreadPatch.unreadCounts = initial;
        } else {
          otherIds.forEach((id) => { unreadPatch[`unreadCounts.${id}`] = increment(1); });
        }

        const preview =
          msg.text ||
          (msg.stickerUrl ? '✨ Sticker' : msg.imageUrl ? '📷 Photo' : msg.audioUrl ? '🎤 Voice message' : 'Forwarded message');

        await updateDoc(doc(db, 'conversations', chat._id), {
          lastMessage: {
            text: preview,
            senderId: user._id,
            createdAt: serverTimestamp(),
            status: 'sent'
          },
          updatedAt: serverTimestamp(),
          ...unreadPatch
        });
      }
    } catch (err) {
      console.error('Forward failed:', err);
      setError('Could not forward message.');
    }
  };

  const handleCreatePoll = async (pollData) => {
    if (!user?._id || !selectedChat?._id || isBlocked) return;
    try {
      await addDoc(collection(db, 'messages'), {
        conversationId: selectedChat._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: '',
        poll: pollData,
        createdAt: serverTimestamp(),
        status: 'sent'
      });

      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: {
          text: `📊 ${pollData.question}`,
          senderId: user._id,
          createdAt: serverTimestamp(),
          status: 'sent'
        },
        updatedAt: serverTimestamp(),
        ...buildUnreadUpdates()
      });
    } catch (err) {
      console.error('Create poll failed:', err);
      setError('Could not create poll.');
    }
  };

  const handleVotePoll = async (msg, optionId) => {
    if (!msg?._id || !msg.poll || !user?._id) return;
    const allowMultiple = Boolean(msg.poll.allowMultiple);
    const updatedOptions = msg.poll.options.map((opt) => {
      const votes = Array.isArray(opt.votes) ? opt.votes : [];
      const hasVoted = votes.includes(user._id);
      if (opt.id === optionId) {
        return {
          ...opt,
          votes: hasVoted ? votes.filter((id) => id !== user._id) : [...votes, user._id]
        };
      }
      if (!allowMultiple && hasVoted) {
        return { ...opt, votes: votes.filter((id) => id !== user._id) };
      }
      return opt;
    });

    try {
      await updateDoc(doc(db, 'messages', msg._id), {
        'poll.options': updatedOptions
      });
    } catch (err) {
      console.error('Vote failed:', err);
      setError('Could not record vote.');
    }
  };

  const sendSticker = async (stickerUrl) => {
    if (!stickerUrl || !user?._id || !selectedChat?._id || isBlocked) return;

    const replyPayload = replyingTo
      ? {
          _id: replyingTo._id,
          senderName: replyingTo.senderName || otherParticipant?.username || 'User',
          text: replyingTo.text || '',
          imageUrl: replyingTo.imageUrl || null,
          audioUrl: replyingTo.audioUrl || null,
          stickerUrl: replyingTo.stickerUrl || null
        }
      : null;

    setReplyingTo(null);
    setShowEmojiPicker(false);
    setError(null);

    const tempId = `stk_${Date.now()}`;
    setMessages(prev => [
      ...prev,
      {
        _id: tempId,
        conversationId: selectedChat._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: '',
        stickerUrl,
        ...(replyPayload ? { replyTo: replyPayload } : {}),
        createdAt: new Date().toISOString(),
        status: 'sending'
      }
    ]);

    try {
      await addDoc(collection(db, 'messages'), {
        conversationId: selectedChat._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: '',
        stickerUrl,
        ...(replyPayload ? { replyTo: replyPayload } : {}),
        createdAt: serverTimestamp(),
        status: 'sent'
      });

      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: {
          text: '✨ Sticker',
          senderId: user._id,
          createdAt: serverTimestamp(),
          status: 'sent'
        },
        updatedAt: serverTimestamp(),
        ...buildUnreadUpdates()
      });
    } catch (err) {
      console.error('Error sending sticker:', err);
      setError(`Send failed: ${err.message}`);
      setMessages(prev => prev.filter(m => m._id !== tempId));
    }
  };

  const handleEmojiSelect = (emoji) => {
    const input = textInputRef.current;
    if (!input) {
      setNewMessage(prev => prev + emoji);
      return;
    }
    const start = input.selectionStart ?? newMessage.length;
    const end = input.selectionEnd ?? newMessage.length;
    const next = newMessage.slice(0, start) + emoji + newMessage.slice(end);
    setNewMessage(next);
    requestAnimationFrame(() => {
      input.focus();
      const pos = start + emoji.length;
      input.setSelectionRange(pos, pos);
    });
  };

  const handleClearChat = async () => {
    if (!window.confirm("Are you sure you want to clear all messages from this chat? This cannot be undone.")) return;

    try {
      setLoading(true);
      const q = query(collection(db, 'messages'), where('conversationId', '==', selectedChat._id));
      const snapshot = await getDocs(q);

      // Chunk deletions to respect Firestore's 500-operation batch limit
      const docs = snapshot.docs;
      for (let i = 0; i < docs.length; i += 450) {
        const batch = writeBatch(db);
        docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }

      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: null,
        updatedAt: serverTimestamp(),
        unreadCounts: {}
      });

      setMessages([]);
      setLoading(false);
    } catch (err) {
      console.error("Purge failure:", err);
      setError("Failed to clear chat. Please try again.");
      setLoading(false);
    }
  };

  const handleBlockUser = async () => {
    if (!user?._id || !otherParticipant?._id) return;

    const isCurrentlyBlocked = user.blockedUsers?.includes(otherParticipant._id);
    const updatedBlockedUsers = isCurrentlyBlocked
      ? user.blockedUsers.filter(id => id !== otherParticipant._id)
      : [...(user.blockedUsers || []), otherParticipant._id];

    try {
      await updateDoc(doc(db, 'users', user._id), {
        blockedUsers: updatedBlockedUsers
      });
    } catch (err) {
      console.error("Profile update failure:", err);
      setError("Profile update failed.");
    }
  };

  const handleLeaveGroup = async () => {
    if (!selectedChat?.isGroup || !user?._id) return;
    if (!window.confirm(`Leave "${selectedChat.groupName}"?`)) return;
    try {
      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        participantIds: arrayRemove(user._id),
        admins: arrayRemove(user._id),
        lastMessage: {
          text: `${user.username} left the group`,
          senderId: 'system',
          createdAt: serverTimestamp()
        },
        updatedAt: serverTimestamp()
      });
      setSelectedChat(null);
    } catch (err) {
      console.error('Leave group failed:', err);
      setError('Could not leave group.');
    }
  };

  const handleSelectTheme = async (themeId) => {
    try {
      const picked = themes.find((t) => t.id === themeId);
      await updateSettings({
        defaultTheme: themeId,
        ...(picked?.category === 'anime' && (!user?.chatWallpaper || user?.chatWallpaper === 'doodle')
          ? { chatWallpaper: 'auto' }
          : {})
      });
      if (selectedChat?.theme) {
        await updateDoc(doc(db, 'conversations', selectedChat._id), { theme: null });
      }
      setIsThemeSelectorOpen(false);
    } catch (err) {
      console.error("Theme shift failure:", err);
      setError("Theme update failed.");
    }
  };

  const wallpaperClass =
    wallpaper === 'auto'
      ? 'wallpaper-theme'
      : wallpaper === 'doodle'
      ? 'doodle-bg'
      : wallpaper === 'dots'
      ? 'wallpaper-dots'
      : wallpaper === 'grid'
      ? 'wallpaper-grid'
      : wallpaper === 'aurora'
      ? 'wallpaper-aurora'
      : wallpaper === 'sunset'
      ? 'wallpaper-sunset'
      : '';

  if (!selectedChat) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 relative bg-neo-bg overflow-hidden group">
        {wallpaperClass && <div className={wallpaperClass} />}
        <div className="relative z-10 flex flex-col items-center max-w-md">
          <div className="w-28 h-28 bg-neo-surface/80 rounded-[32px] flex items-center justify-center mb-6 relative border border-neo-border shadow-2xl overflow-hidden p-5 rotate-3 group-hover:rotate-0 transition-transform duration-300">
            <div className="absolute inset-0 bg-neo-primary/15 blur-2xl animate-pulse" />
            <Logo className="w-full h-full text-neo-primary drop-shadow-xl relative z-10" />
          </div>
          <h3 className="text-4xl font-black italic text-neo-text mb-2 tracking-tight uppercase">Cosmify Arcade</h3>
          <p className="text-neo-text-dim text-xs leading-relaxed font-semibold tracking-[0.2em] uppercase mb-6">
            Chat · Play Live Games · Share Doodles &amp; Stories
          </p>

          <div className="grid grid-cols-2 gap-2.5 w-full mb-6 text-left">
            {[
              { icon: Gamepad2, title: '6 Live Games', desc: 'Connect 4, Memory, Word Duel, TTT, RPS & TOD' },
              { icon: Palette, title: 'Hero Themes', desc: 'Pokémon, Ben 10, Doraemon, Shinchan & more' },
              { icon: Paintbrush, title: 'Neon Doodles', desc: 'Draw freehand sketches directly in chat' },
              { icon: Ghost, title: 'Ghost & FX', desc: 'Self-destruct secrets & screen confetti bursts' }
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="p-3 rounded-2xl bg-neo-surface/80 backdrop-blur-md border border-neo-border"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Icon size={14} className="text-neo-primary" />
                    <span className="text-xs font-bold text-neo-text">{card.title}</span>
                  </div>
                  <p className="text-[10px] text-neo-text-dim leading-snug">{card.desc}</p>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsThemeSelectorOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-neo-primary text-black text-xs font-black uppercase tracking-wider hover:opacity-90 transition-opacity shadow-lg shadow-neo-primary/25"
          >
            <Palette size={14} /> Explore Themes
          </button>
        </div>

        <ThemeSelector
          isOpen={isThemeSelectorOpen}
          onClose={() => setIsThemeSelectorOpen(false)}
          currentTheme={chatTheme}
          onSelectTheme={handleSelectTheme}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 h-full flex flex-col relative bg-neo-bg overflow-hidden">
      {/* Wallpaper Pattern Overlay */}
      {wallpaperClass && <div className={wallpaperClass} />}

      {/* Group Info Drawer */}
      <GroupInfoDrawer isOpen={isGroupInfoOpen} onClose={() => setIsGroupInfoOpen(false)} />

      {/* Cosmic Glass Header */}
      <div className="w-full h-[64px] md:h-[76px] px-3 md:px-6 flex items-center justify-between gap-2 z-30 border-b border-neo-border bg-neo-surface/90 backdrop-blur-xl flex-shrink-0">
        <div
          onClick={() => selectedChat?.isGroup ? setIsGroupInfoOpen(true) : setIsContactDrawerOpen(true)}
          className="flex items-center gap-2 md:gap-4 flex-1 min-w-0 group cursor-pointer"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedChat(null);
            }}
            className="p-1.5 rounded-full hover:bg-neo-text/10 text-neo-text md:hidden transition-colors flex-shrink-0"
            title="Return to Chats"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="relative flex-shrink-0">
            <div className="w-9 h-9 md:w-12 md:h-12 rounded-full overflow-hidden border-2 border-neo-border relative z-10">
              <img
                src={
                  selectedChat?.isGroup
                    ? (selectedChat.groupAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${selectedChat.groupSeed || selectedChat._id}`)
                    : (otherParticipant?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${otherParticipant?.username || 'user'}`)
                }
                alt="Identity"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="flex-1 min-w-0 flex flex-col justify-center">
            <div className="flex items-center gap-2 min-w-0">
              {otherParticipant?.isBanned ? (
                <div className="bg-red-500/10 border border-red-500/30 px-2.5 py-0.5 rounded-lg flex items-center gap-1.5">
                  <h4 className="font-bold text-[15px] md:text-[17px] text-red-500 tracking-tight truncate uppercase">
                    Banned User
                  </h4>
                  <UserX size={16} className="text-red-500 shrink-0" />
                </div>
              ) : otherParticipant?.isPremium ? (
                <div className="bg-white px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm border border-black/5 max-w-full">
                  <h4 className="font-bold text-[14px] md:text-[17px] text-black tracking-tight truncate">
                    {selectedChat?.isGroup
                      ? selectedChat.groupName
                      : (otherParticipant?.username || (otherParticipant?.phone ? `ID: ${otherParticipant.phone}` : 'Unknown'))}
                  </h4>
                  <CheckCircle2 size={14} className="text-blue-500 fill-blue-500/10 shrink-0" />
                </div>
              ) : (
                <h4 className="font-bold text-[16px] md:text-[18px] text-neo-text tracking-tight truncate">
                  {selectedChat?.isGroup
                    ? selectedChat.groupName
                    : (otherParticipant?.username || (otherParticipant?.phone ? `ID: ${otherParticipant.phone}` : 'Unknown'))}
                </h4>
              )}
              {!selectedChat?.isGroup && canShowStatus && otherUserStatus === 'online' && activeTypers.length === 0 && (
                <div className="w-2 h-2 bg-neo-primary rounded-full flex-shrink-0" />
              )}
              {!selectedChat?.isGroup && otherParticipant?.mood && (
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-neo-primary/15 border border-neo-primary/30 text-[10px] font-bold text-neo-primary flex-shrink-0">
                  {otherParticipant.mood}
                </span>
              )}
            </div>

            {activeTypers.length > 0 ? (
              <span className="block text-[11px] font-bold tracking-wider text-neo-primary italic">
                typing...
              </span>
            ) : selectedChat?.isGroup ? (
              <span className="block text-[10px] md:text-[11px] font-bold uppercase tracking-widest text-neo-text-dim">
                {selectedChat.participantIds?.length || 0} members
              </span>
            ) : canShowStatus ? (
              <span className={`block text-[10px] md:text-[11px] font-bold uppercase tracking-wider transition-colors truncate ${otherUserStatus === 'online' ? 'text-neo-primary' : 'text-neo-text-dim'}`}>
                {otherUserStatus === 'online' ? 'online' : formatLastSeen(otherParticipant?.lastSeen)}
              </span>
            ) : (
              <span className="block text-[10px] md:text-[11px] font-bold uppercase tracking-widest text-neo-text-dim/50">
                Last seen hidden
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 md:gap-2.5 flex-shrink-0">
          {user?.disappearingMessages && user.disappearingMessages !== 'off' && (
            <span
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-neo-primary/10 border border-neo-primary/20 text-[10px] font-bold uppercase tracking-wider text-neo-primary"
              title="Disappearing messages active"
            >
              <Clock size={11} /> {user.disappearingMessages}
            </span>
          )}
          {!selectedChat?.isGroup && otherParticipant?._id && !isBlocked && (
            <>
              <button
                type="button"
                onClick={() => {
                  if (turnConfigured) {
                    startCall({ conversationId: selectedChat._id, peer: otherParticipant, callType: 'audio' });
                  } else {
                    setPendingCallType('audio');
                  }
                }}
                className="neo-btn-icon !p-1.5 md:!p-2 hover:text-neo-primary"
                title="Voice Call"
              >
                <Phone size={18} className="md:w-[20px] md:h-[20px]" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (turnConfigured) {
                    startCall({ conversationId: selectedChat._id, peer: otherParticipant, callType: 'video' });
                  } else {
                    setPendingCallType('video');
                  }
                }}
                className="neo-btn-icon !p-1.5 md:!p-2 hover:text-neo-primary"
                title="Video Call"
              >
                <Video size={18} className="md:w-[20px] md:h-[20px]" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setIsGameModalOpen(true)}
            className="hidden sm:inline-flex neo-btn-icon !p-1.5 md:!p-2 hover:text-neo-primary"
            title="Cosmify Arcade Games"
          >
            <Gamepad2 size={18} className="md:w-[20px] md:h-[20px] opacity-85" />
          </button>
          <button
            type="button"
            onClick={() => setIsThemeSelectorOpen(true)}
            className="hidden sm:inline-flex neo-btn-icon !p-1.5 md:!p-2 hover:text-neo-primary"
            title="Themes & Artwork"
          >
            <Palette size={18} className="md:w-[20px] md:h-[20px] opacity-85" />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSearch(prev => !prev);
              setChatSearchQuery('');
              setMatchIndex(0);
            }}
            className={`hidden sm:inline-flex neo-btn-icon !p-1.5 md:!p-2 ${showSearch ? 'bg-neo-primary/15 text-neo-primary' : ''}`}
            title="Search Messages"
          >
            <Search size={18} className="md:w-[21px] md:h-[21px] opacity-80" />
          </button>
          <ChatMenu
            isGroup={!!selectedChat?.isGroup}
            onViewProfile={() => selectedChat?.isGroup ? setIsGroupInfoOpen(true) : setIsContactDrawerOpen(true)}
            onOpenSearch={() => setShowSearch(true)}
            onOpenSharedMedia={() => setIsSharedMediaOpen(true)}
            onOpenTheme={() => setIsThemeSelectorOpen(true)}
            isPinned={isChatPinned}
            onTogglePin={() => toggleChatPreference('pinnedChats')}
            isMuted={isChatMuted}
            onToggleMute={() => toggleChatPreference('mutedChats')}
            isArchived={isChatArchived}
            onToggleArchive={() => toggleChatPreference('archivedChats')}
            onClearChat={handleClearChat}
            onBlockUser={handleBlockUser}
            onLeaveGroup={handleLeaveGroup}
            isBlocked={isBlocked}
          />
        </div>
      </div>

      {/* In-Chat Search Bar */}
      <AnimatePresence>
        {showSearch && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="z-20 bg-neo-surface border-b border-neo-border px-4 md:px-6 py-2.5 flex items-center gap-3 overflow-hidden"
          >
            <Search size={16} className="text-neo-primary flex-shrink-0" />
            <input
              type="text"
              value={chatSearchQuery}
              onChange={(e) => { setChatSearchQuery(e.target.value); setMatchIndex(0); }}
              placeholder="Search in conversation..."
              autoFocus
              className="flex-1 bg-transparent outline-none text-sm text-neo-text placeholder:text-neo-text-dim"
            />
            {chatSearchQuery && (
              <span className="text-xs font-mono text-neo-text-dim whitespace-nowrap">
                {searchMatches.length > 0 ? `${matchIndex + 1} / ${searchMatches.length}` : '0 matches'}
              </span>
            )}
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() => setMatchIndex(i => (i - 1 + searchMatches.length) % searchMatches.length)}
                className="p-1.5 rounded-lg hover:bg-neo-text/10 text-neo-text-dim disabled:opacity-30"
                title="Previous match"
              >
                <ChevronUp size={16} />
              </button>
              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() => setMatchIndex(i => (i + 1) % searchMatches.length)}
                className="p-1.5 rounded-lg hover:bg-neo-text/10 text-neo-text-dim disabled:opacity-30"
                title="Next match"
              >
                <ChevronDown size={16} />
              </button>
              <button
                type="button"
                onClick={() => { setShowSearch(false); setChatSearchQuery(''); }}
                className="p-1.5 rounded-lg hover:bg-neo-text/10 text-neo-text-dim"
                title="Close search"
              >
                <X size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pinned Message Banner */}
      <AnimatePresence>
        {selectedChat?.pinnedMessage && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="z-20 bg-neo-surface/95 border-b border-neo-border px-4 md:px-6 py-2 flex items-center justify-between gap-3 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => scrollToMessageId(selectedChat.pinnedMessage._id)}
              className="flex items-center gap-2.5 flex-1 min-w-0 text-left hover:opacity-85 transition-opacity"
            >
              <Pin size={14} className="text-neo-primary flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-neo-primary truncate">
                  Pinned · {selectedChat.pinnedMessage.senderName}
                </p>
                <p className="text-xs text-neo-text-dim truncate">
                  {selectedChat.pinnedMessage.text}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => updateDoc(doc(db, 'conversations', selectedChat._id), { pinnedMessage: null }).catch(() => {})}
              className="p-1 rounded-full text-neo-text-dim hover:text-neo-text"
              title="Unpin message"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Message Feed */}
      <div
        ref={feedRef}
        onScroll={() => {
          const el = feedRef.current;
          if (!el) return;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          setShowScrollBottom(distFromBottom > 240);
        }}
        className="w-full min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-3 md:px-7 py-4 md:py-5 z-10 no-scrollbar relative"
      >
        {loading && messages.length === 0 && (
          <div className="flex justify-center py-20">
            <div className="w-10 h-10 border-4 border-neo-primary border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {error && (
          <div className="sticky top-3 left-0 right-0 z-50 flex justify-center mb-3">
            <div className="bg-neo-pink text-white px-5 py-2 rounded-full text-[11px] font-black uppercase tracking-widest shadow-lg flex items-center gap-2">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)}><X size={14} /></button>
            </div>
          </div>
        )}

        <div className="w-full flex flex-col gap-2 md:gap-3">
          <AnimatePresence initial={false}>
            {messages.map((m, index) => {
              const messageDate = new Date(m.createdAt).toLocaleDateString();
              const prevMessageDate = index > 0 ? new Date(messages[index - 1].createdAt).toLocaleDateString() : null;
              const showDateSeparator = messageDate !== prevMessageDate;

              const formatHeaderDate = (dateStr) => {
                const date = new Date(dateStr);
                const today = new Date();
                const yesterday = new Date();
                yesterday.setDate(today.getDate() - 1);

                if (date.toLocaleDateString() === today.toLocaleDateString()) return 'Today';
                if (date.toLocaleDateString() === yesterday.toLocaleDateString()) return 'Yesterday';
                return date.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
              };

              const isCurrentSearchMatch =
                searchMatches.length > 0 && searchMatches[matchIndex] === m._id;

              return (
                <div key={m._id}>
                  {showDateSeparator && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="w-full flex justify-center my-4 relative z-20 pointer-events-none"
                    >
                      <span
                        className="px-4 py-1.5 rounded-full neo-glass text-[10px] md:text-[11px] font-bold text-neo-text uppercase tracking-[0.2em] border border-neo-border pointer-events-auto backdrop-blur-md shadow-lg"
                      >
                        {formatHeaderDate(m.createdAt)}
                      </span>
                    </motion.div>
                  )}
                  <MessageItem
                    message={m}
                    isOwn={m.senderId === user._id}
                    isGroup={!!selectedChat?.isGroup}
                    isPinned={selectedChat?.pinnedMessage?._id === m._id}
                    searchQuery={chatSearchQuery}
                    isHighlightedMatch={isCurrentSearchMatch}
                    onReply={(msg) => {
                      setEditingMessage(null);
                      setReplyingTo(msg);
                      textInputRef.current?.focus();
                    }}
                    onEdit={(msg) => {
                      setReplyingTo(null);
                      setEditingMessage(msg);
                      setNewMessage(msg.text || '');
                      textInputRef.current?.focus();
                    }}
                    onPin={handlePinMessage}
                    onStar={handleStarMessage}
                    onForward={(msg) => setForwardTarget(msg)}
                    onReact={handleReactMessage}
                    onVotePoll={handleVotePoll}
                    onGameMove={handleGameMove}
                    onGhostExpire={handleGhostExpire}
                    onTriggerEffect={triggerScreenEffect}
                    onDelete={handleDeleteMessage}
                    onScrollToMessage={scrollToMessageId}
                  />
                </div>
              );
            })}
          </AnimatePresence>
        </div>
        <div ref={scrollRef} className="h-6 md:h-4" />
      </div>

      {/* Scroll to Bottom Floating Button */}
      <AnimatePresence>
        {showScrollBottom && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.8, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 10 }}
            onClick={() => scrollRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })}
            className="absolute bottom-24 right-5 md:right-8 z-30 w-10 h-10 rounded-full bg-neo-surface border border-neo-border shadow-xl flex items-center justify-center text-neo-primary hover:scale-105 active:scale-95 transition-transform"
            title="Jump to latest"
          >
            <ChevronDown size={20} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Input Area */}
      <div className="w-full min-w-0 px-3 pb-3 pt-2 md:px-6 md:pb-5 z-20 flex-shrink-0">
        {/* Edit Message Preview Strip */}
        <AnimatePresence>
          {editingMessage && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="w-full mb-2.5 flex items-center justify-between gap-3 bg-neo-surface border border-neo-border border-l-4 border-l-neo-cyan rounded-2xl px-4 py-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Pencil size={15} className="text-neo-cyan flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neo-cyan truncate">
                    Editing Message
                  </p>
                  <p className="text-xs text-neo-text-dim truncate">
                    {editingMessage.text}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingMessage(null);
                  setNewMessage('');
                }}
                className="p-1 rounded-full hover:bg-neo-text/10 text-neo-text-dim"
              >
                <X size={15} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
        {/* Reply Preview Strip */}
        <AnimatePresence>
          {replyingTo && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="w-full mb-2.5 flex items-center justify-between gap-3 bg-neo-surface border border-neo-border border-l-4 border-l-neo-primary rounded-2xl px-4 py-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Reply size={15} className="text-neo-primary flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neo-primary truncate">
                    Replying to {replyingTo.senderId === user._id ? 'Yourself' : (replyingTo.senderName || 'Message')}
                  </p>
                  <p className="text-xs text-neo-text-dim truncate">
                    {replyingTo.text || (replyingTo.stickerUrl ? '✨ Sticker' : replyingTo.imageUrl ? '📷 Photo' : replyingTo.audioUrl ? '🎤 Voice message' : '')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                className="p-1 rounded-full hover:bg-neo-text/10 text-neo-text-dim"
              >
                <X size={15} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Image Preview Strip */}
        <AnimatePresence>
          {imagePreview && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="w-full mb-3 flex items-end gap-3 bg-neo-surface border border-neo-border rounded-3xl p-3"
            >
              <div className="relative flex-shrink-0">
                <img
                  src={imagePreview.dataUrl}
                  alt="Preview"
                  className="w-20 h-20 rounded-2xl object-cover border border-neo-border"
                />
                <button
                  type="button"
                  onClick={() => setImagePreview(null)}
                  className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-neo-pink text-white flex items-center justify-center hover:scale-110 transition-transform"
                >
                  <X size={12} />
                </button>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-neo-text-dim truncate">{imagePreview.file.name || 'Pasted image'}</p>
                {uploading && (
                  <div className="mt-2">
                    <div className="h-1.5 bg-neo-border rounded-full overflow-hidden">
                      <div
                        className="h-full bg-neo-primary rounded-full transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-neo-primary font-bold mt-1">{uploadProgress}% uploading…</p>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={sendImage}
                disabled={uploading}
                className="flex-shrink-0 w-10 h-10 rounded-full bg-neo-primary flex items-center justify-center text-black hover:opacity-90 disabled:opacity-50 transition-all"
              >
                {uploading ? <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" /> : <Send size={16} />}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Voice Recording Bar OR Message Input Capsule */}
        {isRecording ? (
          <div className="relative neo-glass rounded-full flex items-center justify-between px-4 py-2.5 border-neo-pink/50">
            <div className="flex items-center gap-3">
              <span className="w-3 h-3 rounded-full bg-neo-pink animate-ping" />
              <span className="text-sm font-mono font-bold text-neo-text">
                Recording {formatRecordTime(recordingTime)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelRecording}
                className="px-3 py-1.5 rounded-full bg-neo-pink/15 text-neo-pink text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 hover:bg-neo-pink/25 transition-colors"
              >
                <Trash2 size={14} /> Cancel
              </button>
              <button
                type="button"
                onClick={sendVoiceNote}
                className="w-10 h-10 rounded-full bg-neo-primary text-black flex items-center justify-center hover:opacity-90 transition-opacity"
                title="Send Voice Note"
              >
                <Square size={14} fill="currentColor" />
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={sendMessage} className="w-full relative group">
            {/* Active Ghost / Screen FX Pills */}
            {(ghostMode || selectedEffect) && (
              <div className="flex flex-wrap items-center gap-2 mb-2 px-1">
                {ghostMode && (
                  <button
                    type="button"
                    onClick={() => setGhostMode(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neo-pink/15 border border-neo-pink/40 text-neo-pink text-[11px] font-bold"
                  >
                    <Ghost size={12} /> Secret 10s Self-Destruct <X size={12} />
                  </button>
                )}
                {selectedEffect && (
                  <button
                    type="button"
                    onClick={() => setSelectedEffect(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neo-primary/15 border border-neo-primary/40 text-neo-primary text-[11px] font-bold"
                  >
                    <Wand2 size={12} /> FX: {selectedEffect} <X size={12} />
                  </button>
                )}
              </div>
            )}

            {/* Cosmic Tools & FX Popover */}
            <AnimatePresence>
              {showToolsTray && !isBlocked && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.96 }}
                  className="absolute bottom-full left-0 mb-3 w-[min(21rem,calc(100vw-2rem))] bg-neo-surface border border-neo-border rounded-3xl shadow-2xl p-3.5 space-y-3 z-40"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim">
                      Cosmic Actions
                    </span>
                    <button type="button" onClick={() => setShowToolsTray(false)} className="text-neo-text-dim hover:text-neo-text">
                      <X size={14} />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => { setShowToolsTray(false); setIsDoodleModalOpen(true); }}
                      className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/60 flex flex-col items-center gap-1 text-center"
                    >
                      <Paintbrush size={16} className="text-neo-cyan" />
                      <span className="text-[10px] font-bold text-neo-text">Doodle</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowToolsTray(false); setIsGameModalOpen(true); }}
                      className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/60 flex flex-col items-center gap-1 text-center"
                    >
                      <Gamepad2 size={16} className="text-neo-primary" />
                      <span className="text-[10px] font-bold text-neo-text">Games</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowToolsTray(false); setIsPollModalOpen(true); }}
                      className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/60 flex flex-col items-center gap-1 text-center"
                    >
                      <BarChart2 size={16} className="text-amber-400" />
                      <span className="text-[10px] font-bold text-neo-text">Poll</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setGhostMode((g) => !g); setShowToolsTray(false); textInputRef.current?.focus(); }}
                      className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-center ${
                        ghostMode ? 'bg-neo-pink/15 border-neo-pink text-neo-pink' : 'bg-neo-bg/70 border-neo-border hover:border-neo-pink/50 text-neo-text'
                      }`}
                    >
                      <Ghost size={16} className="text-neo-pink" />
                      <span className="text-[10px] font-bold">Ghost 10s</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const wrapped = newMessage.trim() ? `||${newMessage.trim()}||` : '||spoiler||';
                        handleTypingChange(wrapped);
                        setShowToolsTray(false);
                        textInputRef.current?.focus();
                      }}
                      className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/60 flex flex-col items-center gap-1 text-center"
                    >
                      <EyeOff size={16} className="text-neo-purple" />
                      <span className="text-[10px] font-bold text-neo-text">Spoiler</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { fileInputRef.current?.click(); setShowToolsTray(false); }}
                      className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/60 flex flex-col items-center gap-1 text-center"
                    >
                      <Paperclip size={16} className="text-emerald-400" />
                      <span className="text-[10px] font-bold text-neo-text">Photo</span>
                    </button>
                  </div>

                  {/* Send with Particle Effect */}
                  <div className="pt-1 border-t border-neo-border">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-neo-text-dim mb-1.5">
                      Screen FX on Send
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { id: 'confetti', label: '🎉 Confetti' },
                        { id: 'hearts', label: '❤️ Hearts' },
                        { id: 'lightning', label: '⚡ Spark' },
                        { id: 'fire', label: '🔥 Fire' }
                      ].map((fx) => (
                        <button
                          key={fx.id}
                          type="button"
                          onClick={() => {
                            setSelectedEffect((prev) => (prev === fx.id ? null : fx.id));
                            triggerScreenEffect(fx.id);
                            setShowToolsTray(false);
                            textInputRef.current?.focus();
                          }}
                          className={`py-1.5 px-1 rounded-xl text-[10px] font-bold border truncate ${
                            selectedEffect === fx.id
                              ? 'bg-neo-primary text-black border-neo-primary'
                              : 'bg-neo-bg/70 border-neo-border text-neo-text hover:border-neo-primary/50'
                          }`}
                        >
                          {fx.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Slash Command Palette */}
            <AnimatePresence>
              {newMessage.startsWith('/') && !editingMessage && !isBlocked && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="absolute bottom-full left-0 mb-2.5 w-72 bg-neo-surface border border-neo-border rounded-2xl shadow-2xl overflow-hidden z-40"
                >
                  <div className="px-3.5 py-2 border-b border-neo-border bg-neo-bg/60 flex items-center gap-1.5">
                    <Sparkles size={12} className="text-neo-primary" />
                    <span className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim">
                      Quick Slash Commands
                    </span>
                  </div>
                  <div className="p-1.5 space-y-0.5 max-h-56 overflow-y-auto">
                    {SLASH_COMMANDS.filter((c) =>
                      c.cmd.startsWith(newMessage.trim().toLowerCase().split(' ')[0])
                    ).map((item) => (
                      <button
                        key={item.cmd}
                        type="button"
                        onClick={() => handleSlashSelect(item.cmd)}
                        className="w-full px-3 py-2 rounded-xl hover:bg-neo-primary/10 text-left flex items-center justify-between gap-2 transition-colors"
                      >
                        <span className="text-xs font-mono font-bold text-neo-primary">{item.cmd}</span>
                        <span className="text-[11px] text-neo-text-dim truncate">{item.desc}</span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <EmojiPicker
              isOpen={showEmojiPicker}
              mode={pickerMode}
              onModeChange={setPickerMode}
              onClose={() => setShowEmojiPicker(false)}
              onSelect={handleEmojiSelect}
              onSelectSticker={sendSticker}
            />
            <div className="relative neo-glass rounded-full flex items-center p-1.5 md:p-2 pl-3 md:pl-5 gap-1.5 md:gap-3 group-focus-within:border-neo-primary/50 transition-all">
              <div className="flex items-center gap-0.5 md:gap-1">
                <button
                  type="button"
                  disabled={isBlocked}
                  onClick={() => {
                    if (showEmojiPicker && pickerMode === 'emojis') {
                      setShowEmojiPicker(false);
                    } else {
                      setPickerMode('emojis');
                      setShowEmojiPicker(true);
                    }
                  }}
                  className={`neo-btn-icon !p-1.5 ${showEmojiPicker && pickerMode === 'emojis' ? 'text-neo-primary opacity-100' : 'opacity-65 hover:opacity-100'} ${isBlocked ? 'opacity-20 cursor-not-allowed' : ''}`}
                  title="Emoji Picker"
                >
                  <Smile className="w-[18px] h-[18px] md:w-5 md:h-5" />
                </button>
                <button
                  type="button"
                  disabled={isBlocked}
                  onClick={() => {
                    if (showEmojiPicker && pickerMode === 'stickers') {
                      setShowEmojiPicker(false);
                    } else {
                      setPickerMode('stickers');
                      setShowEmojiPicker(true);
                    }
                  }}
                  className={`neo-btn-icon !p-1.5 ${showEmojiPicker && pickerMode === 'stickers' ? 'text-neo-primary opacity-100' : 'opacity-65 hover:opacity-100'} ${isBlocked ? 'opacity-20 cursor-not-allowed' : ''}`}
                  title="Stickers"
                >
                  <Sticker className="w-[18px] h-[18px] md:w-5 md:h-5" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileSelect}
                />
                <button
                  type="button"
                  disabled={isBlocked}
                  onClick={() => fileInputRef.current?.click()}
                  className={`neo-btn-icon !p-1.5 opacity-65 hover:opacity-100 ${isBlocked ? 'opacity-20 cursor-not-allowed' : ''}`}
                  title="Upload Photo"
                >
                  <Paperclip className="w-[18px] h-[18px] md:w-5 md:h-5" />
                </button>
                <button
                  type="button"
                  disabled={isBlocked}
                  onClick={() => {
                    setShowEmojiPicker(false);
                    setShowToolsTray((prev) => !prev);
                  }}
                  className={`neo-btn-icon !p-1.5 ${showToolsTray || ghostMode || selectedEffect ? 'text-neo-primary opacity-100' : 'opacity-70 hover:opacity-100'} ${isBlocked ? 'opacity-20 cursor-not-allowed' : ''}`}
                  title="Games, Doodle, Polls, Ghost & FX"
                >
                  <Plus className={`w-[18px] h-[18px] md:w-5 md:h-5 transition-transform ${showToolsTray ? 'rotate-45' : ''}`} />
                </button>
                <button
                  type="button"
                  disabled={isBlocked}
                  onClick={() => setIsPollModalOpen(true)}
                  className={`hidden sm:inline-flex neo-btn-icon !p-1.5 opacity-65 hover:opacity-100 ${isBlocked ? 'opacity-20 cursor-not-allowed' : ''}`}
                  title="Create Poll"
                >
                  <BarChart2 className="w-[18px] h-[18px] md:w-5 md:h-5" />
                </button>
                <button
                  type="button"
                  disabled={isBlocked}
                  onClick={() => setIsGameModalOpen(true)}
                  className={`hidden sm:inline-flex neo-btn-icon !p-1.5 opacity-65 hover:opacity-100 ${isBlocked ? 'opacity-20 cursor-not-allowed' : ''}`}
                  title="Play Mini-Game"
                >
                  <Gamepad2 className="w-[18px] h-[18px] md:w-5 md:h-5" />
                </button>
              </div>

              <input
                ref={textInputRef}
                type="text"
                value={newMessage}
                onChange={(e) => handleTypingChange(e.target.value)}
                onPaste={handlePaste}
                onBlur={clearTyping}
                disabled={isBlocked}
                placeholder={isBlocked ? "Contact Blocked..." : imagePreview ? "Add a caption..." : "Message, *bold*, ||spoiler||, or /"}
                className={`flex-1 min-w-0 bg-transparent border-none outline-none py-2 md:py-2.5 text-[14px] md:text-[15px] text-neo-text placeholder:text-neo-text-dim font-light ${isBlocked ? 'opacity-30' : ''}`}
              />

              {(newMessage.trim() || imagePreview) && !isBlocked ? (
                <button
                  type="submit"
                  disabled={uploading}
                  className="w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center transition-all duration-200 bg-neo-primary text-black cursor-pointer hover:opacity-90 disabled:opacity-50"
                  title="Send"
                >
                  <Send className="w-[18px] h-[18px]" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBlocked || uploading}
                  onClick={startRecording}
                  className={`w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center transition-all duration-200 bg-neo-text/5 text-neo-cyan hover:bg-neo-cyan/15 ${isBlocked ? 'cursor-not-allowed opacity-20' : 'cursor-pointer'}`}
                  title="Record Voice Message"
                >
                  <Mic className="w-[18px] h-[18px]" />
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Contact Profile Drawer */}
      <ContactDrawer
        isOpen={isContactDrawerOpen}
        onClose={() => setIsContactDrawerOpen(false)}
        contact={otherParticipant}
        isBlocked={isBlocked}
        onToggleBlock={handleBlockUser}
        onClearChat={handleClearChat}
      />

      {/* Theme Selector Modal */}
      <ThemeSelector
        isOpen={isThemeSelectorOpen}
        onClose={() => setIsThemeSelectorOpen(false)}
        currentTheme={chatTheme}
        onSelectTheme={handleSelectTheme}
      />

      {/* Poll Modal */}
      <PollModal
        isOpen={isPollModalOpen}
        onClose={() => setIsPollModalOpen(false)}
        onCreatePoll={handleCreatePoll}
      />

      {/* Forward Modal */}
      <ForwardModal
        message={forwardTarget}
        onClose={() => setForwardTarget(null)}
        onForward={handleForwardMessage}
      />

      {/* Shared Media, Links & Starred Modal */}
      <SharedMediaModal
        isOpen={isSharedMediaOpen}
        onClose={() => setIsSharedMediaOpen(false)}
        messages={messages}
        currentUserId={user?._id}
        onJumpToMessage={scrollToMessageId}
      />

      {/* Doodle Sketch Pad Modal */}
      <DoodleModal
        isOpen={isDoodleModalOpen}
        onClose={() => setIsDoodleModalOpen(false)}
        onSendDoodle={handleSendDoodle}
      />

      {/* Mini-Games Picker Modal */}
      <GameModal
        isOpen={isGameModalOpen}
        onClose={() => setIsGameModalOpen(false)}
        onStartGame={handleStartGame}
      />

      {/* Full-Screen Particle FX Overlay */}
      <EffectOverlay activeEffect={activeEffect} />

      {/* Same Wi-Fi / Hotspot Notice Before Calling */}
      <AnimatePresence>
        {pendingCallType && (
          <div className="fixed inset-0 z-[210] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPendingCallType(null)}
              className="absolute inset-0 bg-black/75 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 12 }}
              className="relative w-full max-w-sm rounded-[32px] bg-neo-surface border border-neo-border p-7 shadow-2xl text-center space-y-5 z-10"
            >
              <div className="w-16 h-16 mx-auto rounded-full bg-neo-primary/15 border border-neo-primary/30 flex items-center justify-center text-neo-primary">
                <Wifi size={28} />
              </div>

              <div className="space-y-2">
                <h3 className="text-lg font-black uppercase tracking-wider text-neo-text">
                  Same Wi-Fi Calling Only
                </h3>
                <p className="text-xs text-neo-text-dim leading-relaxed">
                  Only local Wi-Fi / hotspot calling is currently supported. Both you and{' '}
                  <span className="text-neo-text font-semibold">{otherParticipant?.username || 'this user'}</span>{' '}
                  need to be connected to the <span className="text-neo-primary font-semibold">same Wi-Fi network or hotspot</span> for voice and video to work.
                </p>
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPendingCallType(null)}
                  className="flex-1 py-3 rounded-2xl border border-neo-border text-neo-text-dim hover:text-neo-text text-xs font-bold uppercase tracking-widest transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const callType = pendingCallType;
                    setPendingCallType(null);
                    startCall({
                      conversationId: selectedChat._id,
                      peer: otherParticipant,
                      callType
                    });
                  }}
                  className="flex-1 py-3 rounded-2xl bg-neo-primary text-black text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
                >
                  {pendingCallType === 'video' ? <Video size={14} /> : <Phone size={14} />}
                  Continue
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ChatBox;
