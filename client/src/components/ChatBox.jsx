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
  arrayRemove,
  deleteField
} from 'firebase/firestore';
import { uploadImageWithFallback, uploadAudioWithFallback } from '../utils/mediaUpload';
import {
  toggleUserBlock,
  deleteConversation,
  clearConversationMessages,
  BLOCK_MESSAGE_LIMIT,
  BLOCKED_AVATAR_URL,
  getChatBlockState,
  hasBlueId,
  buildStreakPatch,
  parseYouTubeVideoId
} from '../utils/chatActions';
import {
  Send,
  Smile,
  Paperclip,
  Search,
  Mic,
  ArrowLeft,
  X,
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
  Plus,
  Paintbrush,
  Gamepad2,
  Ghost,
  Wand2,
  Palette,
  PanelRight,
  Star,
  Hourglass,
  Tv,
  Lock,
  ShieldAlert,
  Unlock,
  Bot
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
import PinLockModal from './PinLockModal';
import { themes, getThemeSettingsPatch } from '../utils/themes';
import { createGamePayload, applyGameMove } from '../utils/games';
import { ADMIN_MOD_ID, getAccountBanState, isModerator606, isPrimarySupport606, isSuperAdmin } from '../utils/worldModeration';
import { SUPPORT_606_QUICK_PROMPTS, generate606AIReply } from '../utils/support606AI';
import VerificationBadge from './VerificationBadge';

const SLASH_COMMANDS = [
  { cmd: '/quiz', desc: 'Play Anime & Hero Emoji Quiz' },
  { cmd: '/math', desc: 'Speed Math Blitz Duel' },
  { cmd: '/wyr', desc: 'Start Would You Rather debate' },
  { cmd: '/guess', desc: 'Crack secret 1-50 Number Hunt' },
  { cmd: '/ttt', desc: 'Start a live Tic-Tac-Toe duel' },
  { cmd: '/rps', desc: 'Challenge to Rock Paper Scissors' },
  { cmd: '/memory', desc: 'Play Memory Pair Flip' },
  { cmd: '/word', desc: 'Start Word Guess duel' },
  { cmd: '/tod', desc: 'Play Truth or Dare prompts' },
  { cmd: '/doodle', desc: 'Open Sketch & Doodle Pad' },
  { cmd: '/poll', desc: 'Create an interactive in-chat poll' },
  { cmd: '/capsule', desc: 'Send a timed Time-Capsule message' },
  { cmd: '/watch', desc: 'Start a synced YouTube Watch Party' },
  { cmd: '/whisper', desc: 'Toggle Hold-to-Peek Whisper privacy mode' },
  { cmd: '/ghost', desc: 'Toggle 10s self-destruct mode' },
  { cmd: '/confetti', desc: 'Burst screen with Confetti' },
  { cmd: '/hearts', desc: 'Burst screen with Hearts' },
  { cmd: '/lightning', desc: 'Burst screen with Spark' },
  { cmd: '/fire', desc: 'Burst screen with Flames' },
  { cmd: '/flip', desc: 'Flip a coin (Heads or Tails)' },
  { cmd: '/roll', desc: 'Roll a 6-sided dice' },
  { cmd: '/shrug', desc: 'Insert ¯\\_(ツ)_/¯' },
  { cmd: '/spark', desc: 'Send a quick hype message' }
];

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
  const {
    selectedChat,
    user,
    setSelectedChat,
    setChats,
    updateSettings,
    allThemes = themes,
    allUsersMap,
    bannedWorldUserIds = new Set(),
    unblockWorldChatUser,
    adminApplyUserAction,
    openChatWith606,
    is606AiEnabled = true,
    toggle606AI,
    toggleChatLock
  } = useChat();
  const { startCall, turnConfigured } = useCall();
  const [unblocking606, setUnblocking606] = useState(false);
  const [ai606Thinking, setAi606Thinking] = useState(false);
  const [chatPinModal, setChatPinModal] = useState({ open: false, mode: 'setup' });
  const [pendingCallType, setPendingCallType] = useState(null);
  const [dangerModal, setDangerModal] = useState(null); // null | { type: 'deleteChat' | 'clearChat' | 'deleteMessage', msg? }
  const [deletingChat, setDeletingChat] = useState(false);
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
  const [showContextDeck, setShowContextDeck] = useState(true);
  const [showToolsTray, setShowToolsTray] = useState(false);
  const [ghostMode, setGhostMode] = useState(false);
  const [whisperMode, setWhisperMode] = useState(false);
  const [isCapsuleModalOpen, setIsCapsuleModalOpen] = useState(false);
  const [capsuleText, setCapsuleText] = useState('');
  const [capsuleDelayMins, setCapsuleDelayMins] = useState(60);
  const [isWatchModalOpen, setIsWatchModalOpen] = useState(false);
  const [watchUrlInput, setWatchUrlInput] = useState('');
  const [watchTitleInput, setWatchTitleInput] = useState('');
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
  const speechRecRef = useRef(null);
  const voiceTranscriptRef = useRef('');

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
  const effectiveOtherParticipant = otherParticipant?._id && allUsersMap?.has(otherParticipant._id)
    ? allUsersMap.get(otherParticipant._id)
    : otherParticipant;
  const {
    isBlockedByMe,
    isBlockedByOther,
    blockedSentCount,
    remainingBlockedMessages,
    isHardBlockedByOther
  } = getChatBlockState(selectedChat, user, otherParticipant);
  const myAccountBan = user && !isSuperAdmin(user) ? getAccountBanState(user) : { banned: false };
  const otherAccountBan = getAccountBanState(effectiveOtherParticipant);
  const isTalkingTo606 = !selectedChat?.isGroup && isPrimarySupport606(effectiveOtherParticipant || otherParticipant);
  const isAccountBannedLockedChat = myAccountBan.banned && !isTalkingTo606;
  const isGroupChatBanned = Boolean(selectedChat?.isGroup && user?.groupChatBanned && !isModerator606(user));
  const isSendDisabled = isAccountBannedLockedChat || isGroupChatBanned || isBlockedByMe || (isBlockedByOther && remainingBlockedMessages <= 0);
  const isAnyBlockActive = isBlockedByMe || isBlockedByOther;

  const applyBlockedSendCountIncrement = () => {
    if (!isBlockedByOther || !user?._id || !selectedChat?._id) return;
    const chatId = selectedChat._id;
    setSelectedChat((prev) =>
      prev?._id === chatId
        ? {
          ...prev,
          blockMessageCounts: {
            ...(prev.blockMessageCounts || {}),
            [user._id]: (prev.blockMessageCounts?.[user._id] || 0) + 1
          }
        }
        : prev
    );
  };

  const buildConvSendPatch = () => ({
    updatedAt: serverTimestamp(),
    ...buildUnreadUpdates(),
    ...buildStreakPatch(selectedChat, user?._id),
    ...(isBlockedByOther && user?._id
      ? { [`blockMessageCounts.${user._id}`]: increment(1) }
      : {})
  });
  const chatTheme = selectedChat?.theme || user?.defaultTheme || 'default';
  const wallpaper = user?.chatWallpaper || 'auto';

  const isChatPinned = Boolean(selectedChat?._id && user?.pinnedChats?.includes(selectedChat._id));
  const isChatMuted = Boolean(selectedChat?._id && user?.mutedChats?.includes(selectedChat._id));
  const isChatArchived = Boolean(selectedChat?._id && user?.archivedChats?.includes(selectedChat._id));
  const isChatLocked = Boolean(selectedChat?._id && user?.lockedChats?.includes(selectedChat._id));
  const isAdmin606ViewingBanned = !selectedChat?.isGroup && isModerator606(user) && Boolean(otherParticipant?._id && bannedWorldUserIds.has(otherParticipant._id));
  const isAdmin606ViewingAccountBanned = !selectedChat?.isGroup && isSuperAdmin(user) && Boolean(effectiveOtherParticipant?._id && otherAccountBan.banned);
  const isBannedTalkingTo606 = !selectedChat?.isGroup && Boolean(user?.worldChatBanned) && bannedWorldUserIds.has(user?._id) && isModerator606(otherParticipant);

  const handleGrant606Unblock = async () => {
    if (!otherParticipant?._id || unblocking606) return;
    setUnblocking606(true);
    try {
      await unblockWorldChatUser(otherParticipant._id);
    } catch (err) {
      setError(err?.message || 'Only ID 606 can unblock users.');
    } finally {
      setUnblocking606(false);
    }
  };

  const handleRemoveAccountBan606 = async () => {
    if (!effectiveOtherParticipant?._id || unblocking606) return;
    setUnblocking606(true);
    try {
      await adminApplyUserAction(effectiveOtherParticipant._id, { accountBan: null });
    } catch (err) {
      setError(err?.message || 'Could not remove ban.');
    } finally {
      setUnblocking606(false);
    }
  };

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
    setWhisperMode(false);
    setIsCapsuleModalOpen(false);
    setIsWatchModalOpen(false);
    setSelectedEffect(null);
    initialMsgLoadRef.current = true;
    lastSeenEffectMsgIdRef.current = null;
    setShowScrollBottom(false);
    setShowEmojiPicker(false);
    setImagePreview(null);
    setError(null);
    setDangerModal(null);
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

  const otherUserStatus = isHardBlockedByOther ? 'offline' : (otherParticipant?.status || 'offline');
  const otherUserLastSeenPrivacy = otherParticipant?.lastSeenPrivacy || 'everyone';
  const canShowStatus = otherUserLastSeenPrivacy !== 'nobody' && !isHardBlockedByOther;

  const activeTypers = useMemo(() => {
    if (!selectedChat?.typing || isHardBlockedByOther) return [];
    return Object.entries(selectedChat.typing)
      .filter(([uid, ts]) => uid !== user?._id && typeof ts === 'number' && nowMs - ts < 5000)
      .map(([uid]) => uid);
  }, [selectedChat?.typing, user?._id, nowMs, isHardBlockedByOther]);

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
    }).catch(() => { });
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
    if (!selectedChat?._id || !user?._id || isSendDisabled) return;

    const now = Date.now();
    if (value.trim() && now - lastTypingSentRef.current > 2000) {
      lastTypingSentRef.current = now;
      updateDoc(doc(db, 'conversations', selectedChat._id), {
        [`typing.${user._id}`]: now
      }).catch(() => { });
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
      return "Let's go!";
    }
    return trimmed;
  };

  const triggerScreenEffect = useCallback((effectType) => {
    if (!effectType) return;
    setActiveEffect({ type: effectType, key: Date.now() });
  }, []);

  const handleStartGame = async (gameType, opts = {}) => {
    if (!user?._id || !selectedChat?._id || isSendDisabled) return;
    const { gamePayload, previewLabel } = createGamePayload(gameType, user, opts);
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
        ...buildConvSendPatch()
      });
      applyBlockedSendCountIncrement();
    } catch (err) {
      console.error('Start game failed:', err);
      setError('Could not launch mini-game.');
    }
  };

  const handleGameMove = async (msg, payload) => {
    if (!msg?._id || !msg.game || !user?._id) return;
    const nextGame = applyGameMove(msg.game, payload, user);
    if (!nextGame) return;
    await updateDoc(doc(db, 'messages', msg._id), { game: nextGame }).catch(console.error);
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
    if (!file || !user?._id || !selectedChat?._id || isSendDisabled) return;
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
      ...buildConvSendPatch()
    });
    applyBlockedSendCountIncrement();
  };

  const handleSlashSelect = (cmd) => {
    if (cmd === '/poll') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      setIsPollModalOpen(true);
      return;
    }
    const gameSlashMap = {
      '/quiz': 'quiz',
      '/math': 'math',
      '/wyr': 'wyr',
      '/guess': 'guess',
      '/ttt': 'ttt',
      '/rps': 'rps',
      '/memory': 'memory',
      '/word': 'hangman',
      '/tod': 'tod'
    };
    if (gameSlashMap[cmd]) {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      handleStartGame(gameSlashMap[cmd]);
      return;
    }
    if (cmd === '/doodle') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      setIsDoodleModalOpen(true);
      return;
    }
    if (cmd === '/capsule') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      setIsCapsuleModalOpen(true);
      return;
    }
    if (cmd === '/watch') {
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      setIsWatchModalOpen(true);
      return;
    }
    if (cmd === '/whisper') {
      setWhisperMode((prev) => !prev);
      setNewMessage('');
      saveDraft(selectedChat?._id, '');
      textInputRef.current?.focus();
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
    if (!newMessage.trim() || !user?._id || !selectedChat?._id || isSendDisabled) return;

    const rawCmd = newMessage.trim().toLowerCase();
    if (!editingMessage) {
      if (['/poll', '/quiz', '/math', '/wyr', '/guess', '/ttt', '/memory', '/word', '/tod', '/rps', '/doodle', '/capsule', '/watch', '/whisper', '/ghost', '/confetti', '/hearts', '/lightning', '/fire'].includes(rawCmd)) {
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
    const activeWhisper = whisperMode;

    setNewMessage('');
    saveDraft(selectedChat._id, '');
    setReplyingTo(null);
    setShowEmojiPicker(false);
    setShowToolsTray(false);
    setSelectedEffect(null);
    setGhostMode(false);
    setWhisperMode(false);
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
      ...(activeWhisper ? { whisper: true } : {}),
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
        ...(activeWhisper ? { whisper: true } : {}),
        ...(replyPayload ? { replyTo: replyPayload } : {}),
        createdAt: serverTimestamp(),
        status: 'sent'
      };
      await addDoc(collection(db, 'messages'), msgData);

      const convRef = doc(db, 'conversations', selectedChat._id);
      const convUpdate = {
        lastMessage: {
          text: activeGhost ? '👻 Secret message' : activeWhisper ? '🤫 Whisper message' : text,
          senderId: user._id,
          createdAt: serverTimestamp(),
          status: 'sent'
        },
        ...buildConvSendPatch()
      };

      await updateDoc(convRef, convUpdate);
      applyBlockedSendCountIncrement();

      if (isTalkingTo606 && !isSuperAdmin(user) && is606AiEnabled) {
        trigger606AIReply({ text, hasImage: false });
      }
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
    if (!imagePreview?.file || uploading || isSendDisabled) return;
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
        ...buildConvSendPatch()
      });
      applyBlockedSendCountIncrement();

      setImagePreview(null);
      setNewMessage('');

      if (isTalkingTo606 && !isSuperAdmin(user) && is606AiEnabled) {
        trigger606AIReply({ text: caption || '', hasImage: true });
      }
    } catch (err) {
      console.error('Image send error:', err);
      setError(err?.message || 'Image upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const trigger606AIReply = async ({ text: userText = '', hasImage = false }) => {
    if (!isTalkingTo606 || isSuperAdmin(user) || !is606AiEnabled || !selectedChat?._id || !user?._id) return;
    setAi606Thinking(true);
    try {
      const replyText = await generate606AIReply({ text: userText, hasImage, user });
      if (!replyText) return;
      await addDoc(collection(db, 'messages'), {
        conversationId: selectedChat._id,
        senderId: user._id,
        displayAs606: true,
        aiAssisted606: true,
        isSystem606Notice: true,
        senderName: 'Cosmify 606 AI',
        senderAvatar: effectiveOtherParticipant?.avatar || otherParticipant?.avatar || '',
        text: replyText,
        type: 'text',
        status: 'sent',
        readBy: [user._id],
        createdAt: serverTimestamp()
      });
      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: {
          text: replyText.slice(0, 80),
          senderId: effectiveOtherParticipant?._id || otherParticipant?._id || user._id,
          createdAt: serverTimestamp(),
          status: 'sent'
        },
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.warn('606 AI reply skipped:', err);
    } finally {
      setAi606Thinking(false);
    }
  };

  const sendQuick606Prompt = async (promptText) => {
    if (!promptText || !selectedChat?._id || !user?._id || isSendDisabled || ai606Thinking) return;
    try {
      await addDoc(collection(db, 'messages'), {
        conversationId: selectedChat._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: promptText,
        createdAt: serverTimestamp(),
        status: 'sent'
      });
      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: { text: promptText, senderId: user._id, createdAt: serverTimestamp(), status: 'sent' },
        ...buildConvSendPatch()
      });
      if (isTalkingTo606 && !isSuperAdmin(user) && is606AiEnabled) {
        await trigger606AIReply({ text: promptText, hasImage: false });
      }
    } catch (err) {
      console.error('Quick 606 prompt failed:', err);
    }
  };

  // Voice recording handlers
  const startRecording = async () => {
    if (isSendDisabled || isRecording) return;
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
      voiceTranscriptRef.current = '';

      // Best-effort live speech-to-text capture alongside audio recording
      try {
        const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (SpeechRec) {
          const rec = new SpeechRec();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = navigator.language || 'en-US';
          rec.onresult = (event) => {
            const full = Array.from(event.results || [])
              .map((r) => r[0]?.transcript || '')
              .join(' ')
              .trim();
            if (full) voiceTranscriptRef.current = full;
          };
          rec.onerror = () => {};
          rec.start();
          speechRecRef.current = rec;
        }
      } catch {
        // Ignore speech recognition unsupported errors
      }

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
    try {
      speechRecRef.current?.stop();
    } catch {
      // Ignore stop errors
    }
    speechRecRef.current = null;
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
    voiceTranscriptRef.current = '';
    stopRecordingCleanup();
    setRecordingTime(0);
  };

  const sendVoiceNote = () => {
    if (isSendDisabled) {
      cancelRecording();
      return;
    }
    const current = mediaRecorderRef.current;
    if (!current?.recorder) return;

    const finalDuration = Math.max(1, recordDurationRef.current);
    current.recorder.onstop = async () => {
      const capturedTranscript = voiceTranscriptRef.current.trim();
      voiceTranscriptRef.current = '';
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
          ...(capturedTranscript ? { transcript: capturedTranscript } : {}),
          createdAt: serverTimestamp(),
          status: 'sent'
        });

        await updateDoc(doc(db, 'conversations', selectedChat._id), {
          lastMessage: { text: '🎤 Voice message', senderId: user._id, createdAt: serverTimestamp(), status: 'sent' },
          ...buildConvSendPatch()
        });
        applyBlockedSendCountIncrement();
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

  const handleSendCapsule = async (e) => {
    e.preventDefault();
    if (!user?._id || !selectedChat?._id || isSendDisabled || !capsuleText.trim()) return;
    const unlockAtMs = Date.now() + Math.max(1, Number(capsuleDelayMins) || 60) * 60 * 1000;
    const delayLabel = capsuleDelayMins >= 1440
      ? `${Math.round(capsuleDelayMins / 1440)}d`
      : capsuleDelayMins >= 60
        ? `${Math.round(capsuleDelayMins / 60)}h`
        : `${capsuleDelayMins}m`;
    try {
      await addDoc(collection(db, 'messages'), {
        conversationId: selectedChat._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: capsuleText.trim(),
        capsule: {
          unlockAtMs,
          label: delayLabel,
          createdByName: user.username
        },
        createdAt: serverTimestamp(),
        status: 'sent'
      });
      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: { text: `⏳ Locked Time Capsule (${delayLabel})`, senderId: user._id, createdAt: serverTimestamp(), status: 'sent' },
        ...buildConvSendPatch()
      });
      applyBlockedSendCountIncrement();
      setCapsuleText('');
      setIsCapsuleModalOpen(false);
    } catch (err) {
      console.error('Time capsule send failed:', err);
      setError('Could not lock time capsule.');
    }
  };

  const handleStartWatchParty = async (e, preset = null) => {
    e?.preventDefault?.();
    if (!user?._id || !selectedChat?._id || isSendDisabled) return;
    const videoId = preset?.videoId || parseYouTubeVideoId(watchUrlInput);
    if (!videoId) {
      setError('Paste a valid YouTube link or video ID.');
      return;
    }
    const title = (preset?.title || watchTitleInput.trim() || 'Cosmify Watch Party').slice(0, 80);
    try {
      await addDoc(collection(db, 'messages'), {
        conversationId: selectedChat._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: '',
        watchParty: {
          videoId,
          title,
          isPlaying: true,
          syncedBy: user.username,
          updatedAtMs: Date.now()
        },
        createdAt: serverTimestamp(),
        status: 'sent'
      });
      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: { text: `📺 Watch Party: ${title}`, senderId: user._id, createdAt: serverTimestamp(), status: 'sent' },
        ...buildConvSendPatch()
      });
      applyBlockedSendCountIncrement();
      setWatchUrlInput('');
      setWatchTitleInput('');
      setIsWatchModalOpen(false);
    } catch (err) {
      console.error('Watch party start failed:', err);
      setError('Could not launch Watch Party.');
    }
  };

  const handleWatchPartySync = async (msg, nextPlaying) => {
    if (!msg?._id || !msg.watchParty || !user?._id) return;
    await updateDoc(doc(db, 'messages', msg._id), {
      'watchParty.isPlaying': nextPlaying,
      'watchParty.syncedBy': user.username,
      'watchParty.updatedAtMs': Date.now()
    }).catch(console.error);
  };

  const handleReactMessage = async (msg, emoji) => {
    if (!msg?._id || !user?._id || isSendDisabled) return;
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
    const safeTargets = targets.filter((chat) => {
      if (myAccountBan.banned) {
        return !chat.isGroup && isPrimarySupport606(chat.otherParticipant);
      }
      if (chat.isGroup && user?.groupChatBanned && !isSuperAdmin(user)) {
        return false;
      }
      return true;
    });
    if (safeTargets.length === 0) {
      setError(myAccountBan.banned ? 'Your account is banned — you can only message ID 606.' : 'Group chats are restricted.');
      return;
    }
    try {
      for (const chat of safeTargets) {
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
    if (!user?._id || !selectedChat?._id || isSendDisabled) return;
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
        ...buildConvSendPatch()
      });
      applyBlockedSendCountIncrement();
    } catch (err) {
      console.error('Create poll failed:', err);
      setError('Could not create poll.');
    }
  };

  const handleVotePoll = async (msg, optionId) => {
    if (!msg?._id || !msg.poll || !user?._id || isSendDisabled) return;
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
    if (!stickerUrl || !user?._id || !selectedChat?._id || isSendDisabled) return;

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
        ...buildConvSendPatch()
      });
      applyBlockedSendCountIncrement();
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
    if (!selectedChat?._id) return;
    setDeletingChat(true);
    try {
      await clearConversationMessages(selectedChat._id);

      await updateDoc(doc(db, 'conversations', selectedChat._id), {
        lastMessage: null,
        updatedAt: serverTimestamp(),
        unreadCounts: {}
      });

      setMessages([]);
      setDangerModal(null);
    } catch (err) {
      console.error("Purge failure:", err);
      setError("Failed to clear chat. Please try again.");
    } finally {
      setDeletingChat(false);
    }
  };

  const handleDeleteChat = async () => {
    if (!selectedChat?._id || !user?._id) return;
    setDeletingChat(true);
    try {
      const deletedId = selectedChat._id;
      await deleteConversation(selectedChat, user, updateSettings);
      setChats((prev) => prev.filter((c) => c._id !== deletedId));
      setDangerModal(null);
      setSelectedChat(null);
    } catch (err) {
      console.error('Delete chat failure:', err);
      setError('Failed to delete conversation. Please try again.');
    } finally {
      setDeletingChat(false);
    }
  };

  const handleConfirmDangerModal = async () => {
    if (!dangerModal) return;
    if (dangerModal.type === 'clearChat') {
      await handleClearChat();
    } else if (dangerModal.type === 'deleteChat') {
      await handleDeleteChat();
    } else if (dangerModal.type === 'deleteMessage' && dangerModal.msg) {
      setDeletingChat(true);
      await handleDeleteMessage(dangerModal.msg);
      setDeletingChat(false);
      setDangerModal(null);
    }
  };

  const handleBlockUser = async () => {
    if (!user?._id || !otherParticipant?._id) return;
    try {
      await toggleUserBlock(user, otherParticipant._id, selectedChat?._id);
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

  const handleSelectTheme = async (themeId, mode = 'full') => {
    try {
      await updateSettings(getThemeSettingsPatch(themeId, mode, allThemes));
      if (selectedChat?.theme) {
        await updateDoc(doc(db, 'conversations', selectedChat._id), { theme: null });
      }
      setIsThemeSelectorOpen(false);
    } catch (err) {
      console.error("Theme shift failure:", err);
      setError("Theme update failed.");
    }
  };

  const activeThemeObj = allThemes.find((t) => t.id === chatTheme);
  const customWallpaperUrl = wallpaper === 'custom' && user?.chatWallpaperImage ? user.chatWallpaperImage : '';
  const themeBgImageUrl = !customWallpaperUrl && wallpaper === 'auto' ? (activeThemeObj?.bgImage || '') : '';
  const customWallpaperDimOpacity =
    user?.chatWallpaperDim === 'light' ? 0.2 : user?.chatWallpaperDim === 'dark' ? 0.65 : 0.4;

  const wallpaperClass =
    customWallpaperUrl || themeBgImageUrl
      ? ''
      : wallpaper === 'auto'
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

  const renderWallpaperOverlay = () => {
    const bgUrl = customWallpaperUrl || themeBgImageUrl;
    if (bgUrl) {
      return (
        <div
          className="pointer-events-none absolute inset-0 z-[1] bg-cover bg-top"
          style={{ backgroundImage: `url("${bgUrl}")` }}
        >
          <div
            className="w-full h-full"
            style={{ backgroundColor: `rgba(6, 8, 18, ${customWallpaperUrl ? customWallpaperDimOpacity : 0.55})` }}
          />
        </div>
      );
    }
    return wallpaperClass ? <div className={wallpaperClass} /> : null;
  };

  if (!selectedChat) {
    const welcomeCards = [
      {
        icon: Gamepad2,
        title: '9 Live Games',
        desc: 'Emoji Quiz, Math Blitz, Number Hunt, WYR & more',
        cardCls: 'bg-amber-500/15 border-amber-400/50 hover:border-amber-400',
        iconCls: 'bg-amber-400 text-slate-950'
      },
      {
        icon: Palette,
        title: 'Hero Themes',
        desc: 'Pokémon, Ben 10, Doraemon, Shinchan & more',
        cardCls: 'bg-pink-500/15 border-pink-400/50 hover:border-pink-400',
        iconCls: 'bg-pink-500 text-white'
      },
      {
        icon: Paintbrush,
        title: 'Neon Doodles',
        desc: 'Draw freehand sketches directly in chat',
        cardCls: 'bg-cyan-500/15 border-cyan-400/50 hover:border-cyan-400',
        iconCls: 'bg-cyan-400 text-slate-950'
      },
      {
        icon: Ghost,
        title: 'Ghost & FX',
        desc: 'Self-destruct secrets & screen confetti bursts',
        cardCls: 'bg-emerald-500/15 border-emerald-400/50 hover:border-emerald-400',
        iconCls: 'bg-emerald-400 text-slate-950'
      }
    ];

    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-6 relative bg-neo-bg overflow-hidden group">
        {renderWallpaperOverlay()}

        <div className="relative z-10 flex flex-col items-center max-w-md">
          <motion.div
            animate={{ y: [0, -8, 0], rotate: [2, -2, 2] }}
            transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
            className="w-28 h-28 rounded-[32px] bg-neo-surface border-2 border-neo-primary/60 shadow-2xl mb-6 flex items-center justify-center relative overflow-hidden p-5"
          >
            <Logo className="w-full h-full text-neo-primary drop-shadow-xl relative z-10" />
          </motion.div>

          <h3 className="text-4xl font-black italic text-neo-primary mb-2 tracking-tight uppercase">
            Cosmify Arcade
          </h3>
          <p className="text-neo-text-dim text-xs leading-relaxed font-semibold tracking-[0.2em] uppercase mb-6">
            Chat · Play Live Games · Share Doodles &amp; Stories
          </p>

          <div className="grid grid-cols-2 gap-3 w-full mb-6 text-left">
            {welcomeCards.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.div
                  key={card.title}
                  initial={{ opacity: 0, y: 14, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 24, delay: idx * 0.06 }}
                  whileHover={{ y: -4, scale: 1.03 }}
                  className={`p-3.5 rounded-2xl backdrop-blur-md border transition-colors shadow-md ${card.cardCls}`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <div className={`w-6 h-6 rounded-lg flex items-center justify-center shadow ${card.iconCls}`}>
                      <Icon size={13} />
                    </div>
                    <span className="text-xs font-black text-neo-text">{card.title}</span>
                  </div>
                  <p className="text-[10px] text-neo-text-dim leading-snug">{card.desc}</p>
                </motion.div>
              );
            })}
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            onClick={() => setIsThemeSelectorOpen(true)}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-neo-primary text-black text-xs font-black uppercase tracking-wider shadow-xl shadow-neo-primary/25"
          >
            <Palette size={15} /> Explore Themes
          </motion.button>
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
      {/* Wallpaper Pattern / Photo Overlay */}
      {renderWallpaperOverlay()}

      {/* Group Info Drawer */}
      <GroupInfoDrawer isOpen={isGroupInfoOpen} onClose={() => setIsGroupInfoOpen(false)} />

      {/* Chat Header */}
      <div className="w-full h-[64px] md:h-[76px] px-3 md:px-6 flex items-center justify-between gap-2 z-30 border-b border-neo-border bg-neo-surface flex-shrink-0">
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
                    : isHardBlockedByOther
                      ? BLOCKED_AVATAR_URL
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
              ) : hasBlueId(otherParticipant) ? (
                <div className="bg-white px-2 py-0.5 rounded-lg flex items-center gap-1 shadow-sm border border-black/5 max-w-full">
                  <h4 className="font-bold text-[14px] md:text-[17px] text-black tracking-tight truncate">
                    {selectedChat?.isGroup
                      ? selectedChat.groupName
                      : (otherParticipant?.username || (isHardBlockedByOther ? 'Cosmify User' : (otherParticipant?.phone ? `ID: ${otherParticipant.phone}` : 'Unknown')))}
                  </h4>
                  <VerificationBadge user={otherParticipant} size={14} />
                </div>
              ) : (
                <h4 className="font-bold text-[16px] md:text-[18px] text-neo-text tracking-tight truncate">
                  {selectedChat?.isGroup
                    ? selectedChat.groupName
                    : (otherParticipant?.username || (isHardBlockedByOther ? 'Cosmify User' : (otherParticipant?.phone ? `ID: ${otherParticipant.phone}` : 'Unknown')))}
                </h4>
              )}
              {!selectedChat?.isGroup && canShowStatus && otherUserStatus === 'online' && activeTypers.length === 0 && (
                <div className="w-2 h-2 bg-neo-primary rounded-full flex-shrink-0" />
              )}
              {!selectedChat?.isGroup && !isHardBlockedByOther && otherParticipant?.mood && (
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-neo-primary/15 border border-neo-primary/30 text-[10px] font-bold text-neo-primary flex-shrink-0">
                  {otherParticipant.mood}
                </span>
              )}
              {selectedChat?.streak?.count >= 1 && !isHardBlockedByOther && (
                <span
                  title={`${selectedChat.streak.count}-day daily chat streak`}
                  className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[10px] font-black text-amber-300 flex-shrink-0"
                >
                  🔥 {selectedChat.streak.count}d
                </span>
              )}
            </div>

            {activeTypers.length > 0 ? (
              <span className="block text-xs font-medium text-neo-primary">
                typing...
              </span>
            ) : selectedChat?.isGroup ? (
              <span className="block text-xs text-neo-text-dim">
                {selectedChat.participantIds?.length || 0} members
              </span>
            ) : canShowStatus ? (
              <span className={`block text-xs transition-colors truncate ${otherUserStatus === 'online' ? 'text-neo-primary font-medium' : 'text-neo-text-dim'}`}>
                {otherUserStatus === 'online' ? 'online' : formatLastSeen(otherParticipant?.lastSeen)}
              </span>
            ) : !isHardBlockedByOther ? (
              <span className="block text-xs text-neo-text-dim/60">
                Last seen hidden
              </span>
            ) : null}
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
          {!selectedChat?.isGroup && otherParticipant?._id && !isAnyBlockActive && !isAccountBannedLockedChat && (
            <>
              <motion.button
                type="button"
                whileHover={{ scale: 1.12 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => {
                  if (turnConfigured) {
                    startCall({ conversationId: selectedChat._id, peer: otherParticipant, callType: 'audio' });
                  } else {
                    setPendingCallType('audio');
                  }
                }}
                className="neo-btn-icon !p-1.5 md:!p-2 text-emerald-400/90 hover:text-emerald-300 hover:bg-emerald-500/15"
                title="Voice Call"
              >
                <Phone size={18} className="md:w-[20px] md:h-[20px]" />
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.12 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => {
                  if (turnConfigured) {
                    startCall({ conversationId: selectedChat._id, peer: otherParticipant, callType: 'video' });
                  } else {
                    setPendingCallType('video');
                  }
                }}
                className="neo-btn-icon !p-1.5 md:!p-2 text-sky-400/90 hover:text-sky-300 hover:bg-sky-500/15"
                title="Video Call"
              >
                <Video size={18} className="md:w-[20px] md:h-[20px]" />
              </motion.button>
            </>
          )}
          <motion.button
            type="button"
            whileHover={{ scale: 1.12, rotate: -8 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setIsGameModalOpen(true)}
            className="hidden sm:inline-flex neo-btn-icon !p-1.5 md:!p-2 text-amber-400/90 hover:text-amber-300 hover:bg-amber-500/15"
            title="Cosmify Arcade Games"
          >
            <Gamepad2 size={18} className="md:w-[20px] md:h-[20px]" />
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.12, rotate: 12 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setIsThemeSelectorOpen(true)}
            className="hidden sm:inline-flex neo-btn-icon !p-1.5 md:!p-2 text-pink-400/90 hover:text-pink-300 hover:bg-pink-500/15"
            title="Themes & Artwork"
          >
            <Palette size={18} className="md:w-[20px] md:h-[20px]" />
          </motion.button>
          <button
            type="button"
            onClick={() => setShowContextDeck((d) => !d)}
            className={`hidden xl:inline-flex neo-btn-icon !p-1.5 md:!p-2 ${showContextDeck ? 'bg-neo-primary/15 text-neo-primary' : ''}`}
            title="Toggle Live Context Deck"
          >
            <PanelRight size={18} className="md:w-[20px] md:h-[20px]" />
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
            isLocked={isChatLocked}
            onToggleLock={() => {
              if (!selectedChat?._id) return;
              if (!user?.pinLockHash) {
                setChatPinModal({ open: true, mode: 'setup' });
              } else if (isChatLocked) {
                setChatPinModal({ open: true, mode: 'enter' });
              } else {
                toggleChatLock?.(selectedChat._id);
              }
            }}
            onClearChat={() => setDangerModal({ type: 'clearChat' })}
            onDeleteChat={() => setDangerModal({ type: 'deleteChat' })}
            onBlockUser={handleBlockUser}
            onLeaveGroup={handleLeaveGroup}
            isBlocked={isBlockedByMe}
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

      {/* 606 AI Support Header Pill (when user chats with 606 or admin views a chat) */}
      {(isTalkingTo606 && !isSuperAdmin(user)) && (
        <div className="z-20 bg-emerald-500/10 border-b border-emerald-400/30 px-4 md:px-6 py-1.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
            <Bot size={13} />
            {is606AiEnabled
              ? '606 AI Active · Instant query help & ban steps'
              : 'ID 606 Direct Support (AI paused)'}
          </span>
          {ai606Thinking && (
            <span className="text-[10px] font-bold text-amber-300 animate-pulse">
              606 AI replying...
            </span>
          )}
        </div>
      )}

      {isSuperAdmin(user) && !selectedChat?.isGroup && !isPrimarySupport606(otherParticipant) && (
        <div className="z-20 bg-neo-surface/80 border-b border-neo-border px-4 md:px-6 py-1.5 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-neo-text-dim">
            <Bot size={13} className={is606AiEnabled ? 'text-emerald-400' : 'text-neo-text-dim'} />
            606 AI Auto-Reply for queries &amp; banned users
          </span>
          <button
            type="button"
            onClick={toggle606AI}
            className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
              is606AiEnabled
                ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                : 'bg-neo-bg text-neo-text-dim border-neo-border'
            }`}
          >
            AI: {is606AiEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      )}

      {/* Account Ban / 606 Unblock Review Banner */}
      {(isAccountBannedLockedChat || (myAccountBan.banned && isTalkingTo606) || isAdmin606ViewingAccountBanned || isAdmin606ViewingBanned || isBannedTalkingTo606) && (
        <div className="z-20 bg-amber-500/15 border-b border-amber-400/40 px-4 md:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert size={16} className="text-amber-300 flex-shrink-0" />
            <p className="text-[11px] font-semibold text-amber-100 truncate sm:whitespace-normal">
              {isAccountBannedLockedChat
                ? `Account ${myAccountBan.type === 'temporary' ? 'temporarily' : 'permanently'} banned. You can ONLY chat with ID ${ADMIN_MOD_ID}.`
                : myAccountBan.banned && isTalkingTo606
                  ? `You are banned (${myAccountBan.type}). Tell ID ${ADMIN_MOD_ID} what you did & why to request unban.`
                  : isAdmin606ViewingAccountBanned
                    ? `User has a ${otherAccountBan.type === 'temporary' ? 'Temporary' : 'Permanent'} Ban · Review appeal & unban:`
                    : isAdmin606ViewingBanned
                      ? 'Blocked in World Chat · Review screenshot proof and allow permission:'
                      : `Attach a screenshot of your World Chat messages & warnings so ID ${ADMIN_MOD_ID} can unblock you.`}
            </p>
          </div>
          {isAccountBannedLockedChat && (
            <button
              type="button"
              onClick={openChatWith606}
              className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider flex-shrink-0 shadow"
            >
              Message 606
            </button>
          )}
          {isAdmin606ViewingAccountBanned && (
            <button
              type="button"
              disabled={unblocking606}
              onClick={handleRemoveAccountBan606}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 flex-shrink-0 shadow disabled:opacity-50"
            >
              <Unlock size={12} />
              <span>{unblocking606 ? '...' : otherAccountBan.type === 'temporary' ? 'Remove Temp Ban' : 'Remove Perm Ban'}</span>
            </button>
          )}
          {!isAdmin606ViewingAccountBanned && isAdmin606ViewingBanned && (
            <button
              type="button"
              disabled={unblocking606}
              onClick={handleGrant606Unblock}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 flex-shrink-0 shadow disabled:opacity-50"
            >
              <Unlock size={12} />
              <span>{unblocking606 ? 'Allowing...' : 'Allow / Unblock'}</span>
            </button>
          )}
        </div>
      )}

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
              onClick={() => updateDoc(doc(db, 'conversations', selectedChat._id), { pinnedMessage: null }).catch(() => { })}
              className="p-1 rounded-full text-neo-text-dim hover:text-neo-text"
              title="Unpin message"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Split Command Workspace: Main Feed + Right Live Context Deck */}
      <div className="flex-1 flex min-h-0 min-w-0 relative">
        <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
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
                          className="w-full flex items-center gap-3 my-4 relative z-20 pointer-events-none"
                        >
                          <div className="flex-1 h-px bg-gradient-to-r from-transparent to-neo-border" />
                          <span
                            className="px-3.5 py-1 rounded-full bg-neo-surface/85 text-[10px] font-black text-neo-primary uppercase tracking-[0.22em] border border-neo-border pointer-events-auto backdrop-blur-md shadow-sm"
                          >
                            ✦ {formatHeaderDate(m.createdAt)} ✦
                          </span>
                          <div className="flex-1 h-px bg-gradient-to-l from-transparent to-neo-border" />
                        </motion.div>
                      )}
                      <MessageItem
                        message={m}
                        isOwn={(m.senderId === user._id && !m.displayAs606) || (isModerator606(user) && Boolean(m.displayAs606))}
                        isGroup={!!selectedChat?.isGroup}
                        hideSenderAvatar={isHardBlockedByOther}
                        isPinned={selectedChat?.pinnedMessage?._id === m._id}
                        searchQuery={chatSearchQuery}
                        isHighlightedMatch={isCurrentSearchMatch}
                        onReply={isSendDisabled ? undefined : (msg) => {
                          setEditingMessage(null);
                          setReplyingTo(msg);
                          textInputRef.current?.focus();
                        }}
                        onEdit={isSendDisabled ? undefined : (msg) => {
                          setReplyingTo(null);
                          setEditingMessage(msg);
                          setNewMessage(msg.text || '');
                          textInputRef.current?.focus();
                        }}
                        onPin={handlePinMessage}
                        onStar={handleStarMessage}
                        onForward={myAccountBan.banned ? undefined : (msg) => setForwardTarget(msg)}
                        onReact={isSendDisabled ? undefined : handleReactMessage}
                        onVotePoll={isSendDisabled ? undefined : handleVotePoll}
                        onGameMove={isSendDisabled ? undefined : handleGameMove}
                        onWatchPartySync={isSendDisabled ? undefined : handleWatchPartySync}
                        onGhostExpire={handleGhostExpire}
                        onTriggerEffect={triggerScreenEffect}
                        onDelete={(msg) => setDangerModal({ type: 'deleteMessage', msg })}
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

            {/* Active Voice Recording Bar, Blocked Banner, OR Message Input Capsule */}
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
            ) : isSendDisabled ? (
              <div className="w-full rounded-2xl bg-rose-500/15 border border-rose-400/40 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserX size={17} className="text-rose-400 flex-shrink-0" />
                  <p className="text-xs font-semibold text-neo-text truncate sm:whitespace-normal">
                    {isAccountBannedLockedChat
                      ? `Your account is ${myAccountBan.type === 'temporary' ? 'temporarily' : 'permanently'} banned. You can only message ID ${ADMIN_MOD_ID}.`
                      : isGroupChatBanned
                        ? 'You are banned from sending messages in Group Chats by Cosmify Admin.'
                        : isBlockedByMe
                          ? `You blocked ${otherParticipant?.username || 'this contact'}. Unblock to message or call.`
                          : `You've been blocked · ${BLOCK_MESSAGE_LIMIT}/${BLOCK_MESSAGE_LIMIT} messages sent. Sending locked.`}
                  </p>
                </div>
                {isAccountBannedLockedChat ? (
                  <button
                    type="button"
                    onClick={openChatWith606}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-[11px] font-black uppercase tracking-wider flex-shrink-0 hover:bg-amber-300 shadow"
                  >
                    Message {ADMIN_MOD_ID}
                  </button>
                ) : isBlockedByMe && !isGroupChatBanned ? (
                  <button
                    type="button"
                    onClick={handleBlockUser}
                    className="px-3.5 py-1.5 rounded-xl bg-neo-primary text-black text-[11px] font-black uppercase tracking-wider flex-shrink-0 hover:opacity-90"
                  >
                    Unblock
                  </button>
                ) : null}
              </div>
            ) : (
              <form onSubmit={sendMessage} className="w-full relative group">
                {isTalkingTo606 && !isSuperAdmin(user) && is606AiEnabled && (
                  <div className="mb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {SUPPORT_606_QUICK_PROMPTS.filter(
                      (p) =>
                        !p.banOnly ||
                        myAccountBan.banned ||
                        Boolean(user?.worldChatBanned) ||
                        Boolean(user?.groupChatBanned)
                    ).map((prompt) => (
                      <button
                        key={prompt.id}
                        type="button"
                        disabled={ai606Thinking}
                        onClick={() => sendQuick606Prompt(prompt.text)}
                        className="px-2.5 py-1 rounded-full bg-neo-surface/90 border border-neo-border hover:border-emerald-400/60 text-[10px] font-bold text-neo-text whitespace-nowrap transition-colors disabled:opacity-50"
                      >
                        {prompt.label}
                      </button>
                    ))}
                  </div>
                )}
                {isBlockedByOther && (
                  <div className="mb-2 px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-amber-200 truncate">
                      You&apos;ve been blocked · Only {remainingBlockedMessages} of {BLOCK_MESSAGE_LIMIT} messages left
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black font-mono text-[10px] flex-shrink-0">
                      {blockedSentCount}/{BLOCK_MESSAGE_LIMIT}
                    </span>
                  </div>
                )}
                {/* Active Ghost / Whisper / Screen FX Pills */}
                {(ghostMode || whisperMode || selectedEffect) && (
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
                    {whisperMode && (
                      <button
                        type="button"
                        onClick={() => setWhisperMode(false)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/45 text-indigo-300 text-[11px] font-bold"
                      >
                        <Lock size={12} /> Whisper Hold-to-Peek <X size={12} />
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

                {/* Chat Actions Popover */}
                <AnimatePresence>
                  {showToolsTray && !isSendDisabled && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.96 }}
                      className="absolute bottom-full left-0 mb-3 w-[min(21rem,calc(100vw-2rem))] bg-neo-surface border border-neo-border rounded-2xl shadow-xl p-3.5 space-y-3 z-40"
                    >
                      <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-neo-text-dim">
                          Chat Actions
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
                          className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-center ${ghostMode ? 'bg-neo-pink/15 border-neo-pink text-neo-pink' : 'bg-neo-bg/70 border-neo-border hover:border-neo-pink/50 text-neo-text'
                            }`}
                        >
                          <Ghost size={16} className="text-neo-pink" />
                          <span className="text-[10px] font-bold">Ghost 10s</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { setWhisperMode((w) => !w); setShowToolsTray(false); textInputRef.current?.focus(); }}
                          className={`p-2.5 rounded-2xl border flex flex-col items-center gap-1 text-center ${whisperMode ? 'bg-indigo-500/20 border-indigo-400 text-indigo-300' : 'bg-neo-bg/70 border-neo-border hover:border-indigo-400/50 text-neo-text'
                            }`}
                        >
                          <Lock size={16} className="text-indigo-400" />
                          <span className="text-[10px] font-bold">Whisper</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { setShowToolsTray(false); setIsCapsuleModalOpen(true); }}
                          className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-amber-400/60 flex flex-col items-center gap-1 text-center"
                        >
                          <Hourglass size={16} className="text-amber-300" />
                          <span className="text-[10px] font-bold text-neo-text">Capsule</span>
                        </button>
                      </div>

                      {/* Send with Screen Effect */}
                      <div className="pt-1 border-t border-neo-border">
                        <p className="text-[11px] font-medium text-neo-text-dim mb-1.5">
                          Screen effect on send
                        </p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[
                            { id: 'confetti', label: 'Confetti' },
                            { id: 'hearts', label: 'Hearts' },
                            { id: 'lightning', label: 'Spark' },
                            { id: 'fire', label: 'Fire' }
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
                              className={`py-1.5 px-1 rounded-xl text-[11px] font-medium border truncate ${selectedEffect === fx.id
                                ? 'bg-neo-primary text-black border-neo-primary font-semibold'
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
                  {newMessage.startsWith('/') && !editingMessage && !isSendDisabled && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      className="absolute bottom-full left-0 mb-2.5 w-72 bg-neo-surface border border-neo-border rounded-2xl shadow-2xl overflow-hidden z-40"
                    >
                      <div className="px-3.5 py-2 border-b border-neo-border bg-neo-bg/60 flex items-center gap-1.5">
                        <Sparkles size={12} className="text-neo-primary" />
                        <span className="text-xs font-semibold text-neo-text-dim">
                          Slash commands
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
                    <motion.button
                      type="button"
                      disabled={isSendDisabled}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => {
                        if (showEmojiPicker && pickerMode === 'emojis') {
                          setShowEmojiPicker(false);
                        } else {
                          setPickerMode('emojis');
                          setShowEmojiPicker(true);
                        }
                      }}
                      className={`neo-btn-icon !p-1.5 ${showEmojiPicker && pickerMode === 'emojis' ? 'text-amber-400 bg-amber-500/15 opacity-100' : 'text-amber-400/80 hover:text-amber-300 hover:bg-amber-500/10'} ${isSendDisabled ? 'opacity-20 cursor-not-allowed' : ''}`}
                      title="Emoji Picker"
                    >
                      <Smile className="w-[18px] h-[18px] md:w-5 md:h-5" />
                    </motion.button>
                    <motion.button
                      type="button"
                      disabled={isSendDisabled}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => {
                        if (showEmojiPicker && pickerMode === 'stickers') {
                          setShowEmojiPicker(false);
                        } else {
                          setPickerMode('stickers');
                          setShowEmojiPicker(true);
                        }
                      }}
                      className={`neo-btn-icon !p-1.5 ${showEmojiPicker && pickerMode === 'stickers' ? 'text-pink-400 bg-pink-500/15 opacity-100' : 'text-pink-400/80 hover:text-pink-300 hover:bg-pink-500/10'} ${isSendDisabled ? 'opacity-20 cursor-not-allowed' : ''}`}
                      title="Stickers"
                    >
                      <Sticker className="w-[18px] h-[18px] md:w-5 md:h-5" />
                    </motion.button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleFileSelect}
                    />
                    <motion.button
                      type="button"
                      disabled={isSendDisabled}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => fileInputRef.current?.click()}
                      className={`neo-btn-icon !p-1.5 text-cyan-400/80 hover:text-cyan-300 hover:bg-cyan-500/10 ${isSendDisabled ? 'opacity-20 cursor-not-allowed' : ''}`}
                      title="Upload Photo"
                    >
                      <Paperclip className="w-[18px] h-[18px] md:w-5 md:h-5" />
                    </motion.button>
                    <motion.button
                      type="button"
                      disabled={isSendDisabled}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => {
                        setShowEmojiPicker(false);
                        setShowToolsTray((prev) => !prev);
                      }}
                      className={`neo-btn-icon !p-1.5 ${showToolsTray || ghostMode || selectedEffect ? 'text-emerald-400 bg-emerald-500/15 opacity-100' : 'text-emerald-400/80 hover:text-emerald-300 hover:bg-emerald-500/10'} ${isSendDisabled ? 'opacity-20 cursor-not-allowed' : ''}`}
                      title="Games, Doodle, Polls, Ghost & FX"
                    >
                      <Plus className={`w-[18px] h-[18px] md:w-5 md:h-5 transition-transform ${showToolsTray ? 'rotate-45' : ''}`} />
                    </motion.button>
                    <motion.button
                      type="button"
                      disabled={isSendDisabled}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => setIsPollModalOpen(true)}
                      className={`hidden sm:inline-flex neo-btn-icon !p-1.5 text-violet-400/80 hover:text-violet-300 hover:bg-violet-500/10 ${isSendDisabled ? 'opacity-20 cursor-not-allowed' : ''}`}
                      title="Create Poll"
                    >
                      <BarChart2 className="w-[18px] h-[18px] md:w-5 md:h-5" />
                    </motion.button>
                    <motion.button
                      type="button"
                      disabled={isSendDisabled}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => setIsGameModalOpen(true)}
                      className={`hidden sm:inline-flex neo-btn-icon !p-1.5 text-orange-400/80 hover:text-orange-300 hover:bg-orange-500/10 ${isSendDisabled ? 'opacity-20 cursor-not-allowed' : ''}`}
                      title="Play Mini-Game"
                    >
                      <Gamepad2 className="w-[18px] h-[18px] md:w-5 md:h-5" />
                    </motion.button>
                  </div>

                  <input
                    ref={textInputRef}
                    type="text"
                    value={newMessage}
                    onChange={(e) => handleTypingChange(e.target.value)}
                    onPaste={handlePaste}
                    onBlur={clearTyping}
                    disabled={isSendDisabled}
                    placeholder={isAccountBannedLockedChat ? "Account banned — you can only message ID 606..." : isGroupChatBanned ? "Banned from Group Chats..." : isSendDisabled ? "Contact Blocked..." : imagePreview ? "Add a caption..." : "Message, *bold*, ||spoiler||, or /"}
                    className={`flex-1 min-w-0 bg-transparent border-none outline-none py-2 md:py-2.5 text-[14px] md:text-[15px] text-neo-text placeholder:text-neo-text-dim font-light ${isSendDisabled ? 'opacity-30' : ''}`}
                  />

                  {(newMessage.trim() || imagePreview) && !isSendDisabled ? (
                    <motion.button
                      type="submit"
                      disabled={uploading}
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.9 }}
                      className="w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center transition-opacity duration-200 bg-neo-primary text-black cursor-pointer hover:opacity-95 disabled:opacity-50 shadow-lg shadow-neo-primary/30"
                      title="Send"
                    >
                      <Send className="w-[18px] h-[18px]" />
                    </motion.button>
                  ) : (
                    <motion.button
                      type="button"
                      disabled={isSendDisabled || uploading}
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={startRecording}
                      className={`w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center transition-all duration-200 bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 hover:bg-cyan-500/30 ${isSendDisabled ? 'cursor-not-allowed opacity-20' : 'cursor-pointer'}`}
                      title="Record Voice Message"
                    >
                      <Mic className="w-[18px] h-[18px]" />
                    </motion.button>
                  )}
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Desktop Right Live Context Deck */}
        {showContextDeck && (
          <aside className="hidden xl:flex flex-none w-[268px] border-l border-neo-border bg-neo-surface/65 backdrop-blur-xl z-20 flex-col overflow-y-auto p-4 space-y-4 custom-scrollbar">
            {/* Spotlight Header */}
            <div className="p-3.5 rounded-3xl bg-neo-bg/70 border border-neo-border flex flex-col items-center text-center gap-2">
              <img
                src={
                  selectedChat?.isGroup
                    ? (selectedChat.groupAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${selectedChat.groupSeed || selectedChat._id}`)
                    : isHardBlockedByOther
                      ? BLOCKED_AVATAR_URL
                      : (otherParticipant?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${otherParticipant?.username || 'user'}`)
                }
                alt=""
                className="w-16 h-16 rounded-full object-cover border-2 border-neo-primary/40"
              />
              <div className="min-w-0 w-full">
                <p className="text-sm font-black text-neo-text truncate">
                  {selectedChat?.isGroup ? selectedChat.groupName : (otherParticipant?.username || 'Cosmify User')}
                </p>
                {!selectedChat?.isGroup && !isHardBlockedByOther && otherParticipant?.mood && (
                  <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-neo-primary/15 text-neo-primary text-[10px] font-bold">
                    {otherParticipant.mood}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => selectedChat?.isGroup ? setIsGroupInfoOpen(true) : setIsContactDrawerOpen(true)}
                className="w-full py-1.5 rounded-xl bg-neo-surface border border-neo-border hover:border-neo-primary/50 text-[10px] font-bold uppercase tracking-wider text-neo-text-dim hover:text-neo-text"
              >
                {selectedChat?.isGroup ? 'Manage Group' : 'View Profile'}
              </button>
            </div>

            {/* Quick Launchers */}
            <div className="space-y-2">
              <p className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim px-1">
                Instant Launch
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleStartGame('quiz')}
                  className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/50 text-left"
                >
                  <p className="text-[11px] font-bold text-neo-text">🧩 Emoji Quiz</p>
                  <p className="text-[9px] text-neo-text-dim">Anime trivia</p>
                </button>
                <button
                  type="button"
                  onClick={() => handleStartGame('math')}
                  className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/50 text-left"
                >
                  <p className="text-[11px] font-bold text-neo-text">⚡ Math Blitz</p>
                  <p className="text-[9px] text-neo-text-dim">Speed duel</p>
                </button>
                <button
                  type="button"
                  onClick={() => setIsDoodleModalOpen(true)}
                  className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/50 text-left"
                >
                  <p className="text-[11px] font-bold text-neo-text">🎨 Doodle</p>
                  <p className="text-[9px] text-neo-text-dim">Sketch ink</p>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPollModalOpen(true)}
                  className="p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-neo-primary/50 text-left"
                >
                  <p className="text-[11px] font-bold text-neo-text">📊 Poll</p>
                  <p className="text-[9px] text-neo-text-dim">Ask chat</p>
                </button>
              </div>
            </div>

            {/* Recent Shared Media */}
            {(() => {
              const photos = messages.filter((m) => m.imageUrl).slice(-6).reverse();
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <p className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim">
                      Shared Media ({photos.length})
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsSharedMediaOpen(true)}
                      className="text-[10px] font-bold text-neo-primary hover:underline"
                    >
                      View All
                    </button>
                  </div>
                  {photos.length > 0 ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      {photos.map((p) => (
                        <button
                          key={p._id}
                          type="button"
                          onClick={() => scrollToMessageId(p._id)}
                          className="aspect-square rounded-xl overflow-hidden border border-neo-border hover:border-neo-primary"
                        >
                          <img src={p.imageUrl} alt="" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-neo-text-dim px-1">No photos yet.</p>
                  )}
                </div>
              );
            })()}

            {/* Starred Notes */}
            {(() => {
              const stars = messages.filter((m) => m.starredBy?.includes(user?._id)).slice(-3).reverse();
              if (stars.length === 0) return null;
              return (
                <div className="space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-400 px-1 flex items-center gap-1">
                    <Star size={11} className="fill-amber-400" /> Starred ({stars.length})
                  </p>
                  <div className="space-y-1.5">
                    {stars.map((s) => (
                      <button
                        key={s._id}
                        type="button"
                        onClick={() => scrollToMessageId(s._id)}
                        className="w-full p-2.5 rounded-2xl bg-neo-bg/70 border border-neo-border hover:border-amber-400/50 text-left text-[11px] text-neo-text truncate block"
                      >
                        {s.text || 'Attachment'}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </aside>
        )}
      </div>

      {/* Contact Profile Drawer */}
      <ContactDrawer
        isOpen={isContactDrawerOpen}
        onClose={() => setIsContactDrawerOpen(false)}
        contact={otherParticipant}
        isBlocked={isBlockedByMe}
        hideContactDetails={isHardBlockedByOther}
        onToggleBlock={handleBlockUser}
        onClearChat={() => setDangerModal({ type: 'clearChat' })}
        onDeleteChat={() => setDangerModal({ type: 'deleteChat' })}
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

      {/* Time-Capsule Message Modal */}
      <AnimatePresence>
        {isCapsuleModalOpen && (
          <div className="fixed inset-0 z-[212] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCapsuleModalOpen(false)}
              className="absolute inset-0 bg-black/75 backdrop-blur-md"
            />
            <motion.form
              onSubmit={handleSendCapsule}
              initial={{ scale: 0.92, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 12 }}
              className="relative w-full max-w-sm rounded-[28px] bg-neo-surface border border-neo-border p-6 shadow-2xl space-y-4 z-10"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-amber-300">
                  <Hourglass size={20} />
                  <h3 className="text-sm font-black uppercase tracking-wider">Time Capsule</h3>
                </div>
                <button type="button" onClick={() => setIsCapsuleModalOpen(false)} className="text-neo-text-dim hover:text-neo-text">
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-neo-text-dim leading-relaxed">
                Lock a message that stays sealed until the countdown reaches zero.
              </p>
              <textarea
                rows={3}
                required
                value={capsuleText}
                onChange={(e) => setCapsuleText(e.target.value)}
                placeholder="Write a message for the future..."
                className="w-full rounded-2xl bg-neo-bg border border-neo-border px-4 py-3 text-xs text-neo-text placeholder:text-neo-text-dim/60 outline-none focus:border-amber-400 resize-none"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { mins: 1, label: '1 min' },
                  { mins: 15, label: '15 min' },
                  { mins: 60, label: '1 hour' },
                  { mins: 1440, label: '24 hrs' }
                ].map((opt) => (
                  <button
                    key={opt.mins}
                    type="button"
                    onClick={() => setCapsuleDelayMins(opt.mins)}
                    className={`py-2 rounded-xl text-[11px] font-black border transition-colors ${
                      capsuleDelayMins === opt.mins
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-neo-bg border-neo-border text-neo-text-dim hover:text-neo-text'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black uppercase tracking-widest"
              >
                Lock &amp; Send Capsule
              </button>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Synced Watch Party Modal */}
      <AnimatePresence>
        {isWatchModalOpen && (
          <div className="fixed inset-0 z-[212] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsWatchModalOpen(false)}
              className="absolute inset-0 bg-black/75 backdrop-blur-md"
            />
            <motion.form
              onSubmit={(e) => handleStartWatchParty(e)}
              initial={{ scale: 0.92, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 12 }}
              className="relative w-full max-w-sm rounded-[28px] bg-neo-surface border border-neo-border p-6 shadow-2xl space-y-4 z-10"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-rose-400">
                  <Tv size={20} />
                  <h3 className="text-sm font-black uppercase tracking-wider">Watch Party</h3>
                </div>
                <button type="button" onClick={() => setIsWatchModalOpen(false)} className="text-neo-text-dim hover:text-neo-text">
                  <X size={16} />
                </button>
              </div>
              <input
                type="text"
                value={watchUrlInput}
                onChange={(e) => setWatchUrlInput(e.target.value)}
                placeholder="Paste YouTube URL or Video ID..."
                className="w-full rounded-2xl bg-neo-bg border border-neo-border px-4 py-2.5 text-xs text-neo-text placeholder:text-neo-text-dim/60 outline-none focus:border-rose-400"
              />
              <input
                type="text"
                value={watchTitleInput}
                onChange={(e) => setWatchTitleInput(e.target.value)}
                placeholder="Room title (optional)"
                className="w-full rounded-2xl bg-neo-bg border border-neo-border px-4 py-2.5 text-xs text-neo-text placeholder:text-neo-text-dim/60 outline-none focus:border-rose-400"
              />
              <div className="space-y-1.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim">Quick Picks</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { videoId: 'jfKfPfyJRdk', title: '🌙 Lofi Beats Live' },
                    { videoId: '4xDzrJKXOOY', title: '🌌 Synthwave Radio' }
                  ].map((pick) => (
                    <button
                      key={pick.videoId}
                      type="button"
                      onClick={(ev) => handleStartWatchParty(ev, pick)}
                      className="p-2.5 rounded-xl bg-neo-bg border border-neo-border hover:border-rose-400/60 text-left text-[11px] font-bold text-neo-text truncate"
                    >
                      {pick.title}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black uppercase tracking-widest"
              >
                Start Watch Party
              </button>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Full-Screen Particle FX Overlay */}
      <EffectOverlay activeEffect={activeEffect} />

      {/* Delete / Clear Chat & Message Confirmation Modal */}
      <AnimatePresence>
        {dangerModal && (
          <div className="fixed inset-0 z-[215] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !deletingChat && setDangerModal(null)}
              className="absolute inset-0 bg-black/75 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.92, opacity: 0, y: 12 }}
              className="relative w-full max-w-sm rounded-[28px] bg-neo-surface border border-neo-border p-6 shadow-2xl text-center space-y-4 z-10"
            >
              <div className="w-14 h-14 mx-auto rounded-full bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-400">
                <Trash2 size={24} />
              </div>
              <div className="space-y-2">
                <h3 className="text-base font-black uppercase tracking-wider text-neo-text">
                  {dangerModal.type === 'clearChat'
                    ? 'Clear Chat?'
                    : dangerModal.type === 'deleteMessage'
                      ? 'Delete Message?'
                      : selectedChat?.isGroup && selectedChat?.createdBy !== user?._id
                        ? 'Leave Group Chat?'
                        : selectedChat?.isGroup
                          ? 'Delete Group Chat?'
                          : 'Delete Chat?'}
                </h3>
                <p className="text-xs text-neo-text-dim leading-relaxed">
                  {dangerModal.type === 'clearChat'
                    ? 'Permanently clear all messages in this conversation?'
                    : dangerModal.type === 'deleteMessage'
                      ? 'Permanently delete this message from the conversation?'
                      : selectedChat?.isGroup && selectedChat?.createdBy !== user?._id
                        ? `Leave "${selectedChat?.groupName}" and remove it from your chat list?`
                        : 'Permanently delete this conversation and all its messages?'}
                </p>
                {!(dangerModal.type === 'deleteChat' && selectedChat?.isGroup && selectedChat?.createdBy !== user?._id) && (
                  <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-[11px] font-semibold text-rose-300 leading-snug text-left">
                    Warning: This will permanently {dangerModal.type === 'clearChat' ? 'clear all messages' : dangerModal.type === 'deleteMessage' ? 'delete this message' : 'delete all chats and messages'} on both ends ({selectedChat?.isGroup ? 'for everyone in this group' : `for both you and ${otherParticipant?.username || 'this contact'}`}). This cannot be undone.
                  </div>
                )}
              </div>
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={deletingChat}
                  onClick={() => setDangerModal(null)}
                  className="flex-1 py-2.5 rounded-2xl border border-neo-border text-xs font-bold text-neo-text-dim hover:text-neo-text"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingChat}
                  onClick={handleConfirmDangerModal}
                  className="flex-1 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50"
                >
                  {deletingChat
                    ? 'Working...'
                    : dangerModal.type === 'clearChat'
                      ? 'Clear'
                      : dangerModal.type === 'deleteChat' && selectedChat?.isGroup && selectedChat?.createdBy !== user?._id
                        ? 'Leave'
                        : 'Delete'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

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
      <PinLockModal
        isOpen={chatPinModal.open}
        mode={chatPinModal.mode}
        title={chatPinModal.mode === 'enter' ? 'Remove Chat Lock' : 'Lock Chat with PIN'}
        subtitle={
          chatPinModal.mode === 'enter'
            ? 'Enter your 4-digit PIN to remove lock on this chat'
            : 'Create a 4-digit PIN to lock this conversation'
        }
        storedHash={user?.pinLockHash || ''}
        userId={user?._id || ''}
        onClose={() => setChatPinModal({ open: false, mode: 'setup' })}
        onVerified={async () => {
          if (selectedChat?._id) {
            await toggleChatLock?.(selectedChat._id);
          }
          setChatPinModal({ open: false, mode: 'setup' });
        }}
        onSavePin={async (nextHash) => {
          if (nextHash && selectedChat?._id) {
            await updateSettings({ pinLockHash: nextHash });
            await toggleChatLock?.(selectedChat._id);
          }
          setChatPinModal({ open: false, mode: 'setup' });
        }}
      />
    </div>
  );
};

export default ChatBox;
