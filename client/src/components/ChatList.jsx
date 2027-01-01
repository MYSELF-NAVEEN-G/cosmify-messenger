import { useEffect, useState, useMemo, useRef } from 'react';
import { useChat } from '../context/ChatContext';
import { db } from '../firebase';
import {
  collection,
  query,
  where,
  addDoc,
  onSnapshot,
  orderBy,
  serverTimestamp,
  doc,
  getDoc,
  updateDoc
} from 'firebase/firestore';
import {
  Plus,
  CheckCheck,
  Check,
  Clock,
  Users,
  Copy,
  MessageSquarePlus,
  Pin,
  BellOff,
  Bell,
  Archive,
  Sparkles,
  UserSearch,
  ShieldOff,
  Trash2,
  Mail,
  MailOpen,
  X,
  Ban,
  Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import StoryModal from './StoryModal';
import VibePicker from './VibePicker';
import VerificationBadge from './VerificationBadge';
import PinLockModal from './PinLockModal';
import {
  toggleUserBlock,
  toggleChatArrayPreference,
  deleteConversation,
  BLOCKED_AVATAR_URL,
  getChatBlockState,
  hasBlueId
} from '../utils/chatActions';
import { getAccountBanState, isPrimarySupport606, isSuperAdmin } from '../utils/worldModeration';
import {
  getNotificationPermission,
  requestBrowserNotificationPermission,
  showSystemNotification
} from '../utils/notifications';

const formatChatTime = (ts) => {
  if (!ts) return '';
  let date = null;
  if (typeof ts.toDate === 'function') {
    date = ts.toDate();
  } else if (typeof ts.seconds === 'number') {
    date = new Date(ts.seconds * 1000);
  } else {
    date = new Date(ts);
  }
  if (!date || Number.isNaN(date.getTime())) return '';

  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

const ChatList = ({ onOpenFindPeople }) => {
  const {
    chats,
    setChats,
    setSelectedChat,
    selectedChat,
    user,
    updateSettings,
    bannedWorldUserIds = new Set(),
    openChatWith606,
    unlockedChatIds = new Set(),
    unlockChatSession,
    toggleChatLock,
    lockAppNow
  } = useChat();
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unread' | 'groups' | 'archived'
  const [copiedId, setCopiedId] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [storyModal, setStoryModal] = useState({ open: false, mode: 'view', index: 0 });
  const [showMoodPicker, setShowMoodPicker] = useState(false);
  const [draftTick, setDraftTick] = useState(0);
  const [actionChat, setActionChat] = useState(null);
  const [deletingChat, setDeletingChat] = useState(false);
  const [chatPinPrompt, setChatPinPrompt] = useState(null);
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermission());
  const [notifDismissed, setNotifDismissed] = useState(() => {
    try {
      return localStorage.getItem('cosmify_notif_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const handleEnableNotifications = async () => {
    const res = await requestBrowserNotificationPermission();
    setNotifPermission(res);
    if (res === 'granted') {
      await updateSettings({ desktopNotifications: true });
      showSystemNotification({
        title: 'Cosmify Notifications Active',
        body: 'You will now receive message & call alerts.',
        icon: '/logo.png'
      });
    }
  };

  const dismissNotifBanner = () => {
    setNotifDismissed(true);
    try {
      localStorage.setItem('cosmify_notif_banner_dismissed', '1');
    } catch {
      // Ignore storage error
    }
  };

  const longPressTimerRef = useRef(null);
  const longPressOriginRef = useRef(null);
  const suppressNextClickRef = useRef(false);

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  };

  useEffect(() => () => clearLongPress(), []);

  const startLongPress = (e, chat) => {
    if (e.button && e.button !== 0) return;
    clearLongPress();
    const point = e.touches?.[0] || e;
    longPressOriginRef.current = { x: point.clientX || 0, y: point.clientY || 0 };
    longPressTimerRef.current = setTimeout(() => {
      suppressNextClickRef.current = true;
      if (navigator?.vibrate) {
        try {
          navigator.vibrate(18);
        } catch {
          // Ignore vibrate errors on unsupported browsers
        }
      }
      setActionChat({ chat, confirmDelete: false });
      longPressTimerRef.current = null;
    }, 460);
  };

  const handleLongPressMove = (e) => {
    if (!longPressOriginRef.current || !longPressTimerRef.current) return;
    const point = e.touches?.[0] || e;
    const dx = Math.abs((point.clientX || 0) - longPressOriginRef.current.x);
    const dy = Math.abs((point.clientY || 0) - longPressOriginRef.current.y);
    if (dx > 10 || dy > 10) {
      clearLongPress();
    }
  };

  useEffect(() => {
    const refreshDrafts = () => setDraftTick((t) => t + 1);
    window.addEventListener('cosmify-draft-updated', refreshDrafts);
    return () => window.removeEventListener('cosmify-draft-updated', refreshDrafts);
  }, []);

  // Refresh typing expiry every 2 seconds if any chat has active typing
  useEffect(() => {
    const hasAnyTyping = chats.some(c => c.typing && Object.keys(c.typing).length > 0);
    if (!hasAnyTyping) return;
    const interval = setInterval(() => setNowMs(Date.now()), 2000);
    return () => clearInterval(interval);
  }, [chats]);

  useEffect(() => {
    if (!user?._id) return;

    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', user._id),
      orderBy('updatedAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const allChats = await Promise.all(snapshot.docs.map(async (chatDoc) => {
        const data = chatDoc.data();

        if (data.isGroup) {
          return { _id: chatDoc.id, ...data, isGroup: true };
        }

        const otherId = data.participantIds?.find(id => id !== user._id);
        if (!otherId) return null;
        const otherDoc = await getDoc(doc(db, 'users', otherId));

        return {
          _id: chatDoc.id,
          ...data,
          otherParticipant: otherDoc.exists() ? { ...otherDoc.data(), _id: otherId } : null
        };
      }));

      const validChats = allChats.filter(Boolean);
      const uniqueChats = [];
      const seenParticipants = new Set();

      validChats.forEach(chat => {
        if (chat.isGroup) {
          uniqueChats.push(chat);
          return;
        }
        const otherId = chat.participantIds?.find(id => id !== user._id);
        if (otherId && !seenParticipants.has(otherId)) {
          seenParticipants.add(otherId);
          uniqueChats.push(chat);
        }
      });

      setChats(uniqueChats);
    }, (error) => {
      console.error("Error fetching chats:", error);
    });

    return () => unsubscribe();
  }, [user?._id, setChats]);

  const handleSelectChatClick = async (chat, skipPinCheck = false) => {
    const isAdmin = isSuperAdmin(user);
    const banState = user && !isAdmin ? getAccountBanState(user) : { banned: false };
    if (banState.banned && (chat.isGroup || !isPrimarySupport606(chat.otherParticipant))) {
      await openChatWith606?.();
      return;
    }
    const isChatLocked = Boolean(user?.pinLockHash && lockedIds.has(chat._id));
    if (!skipPinCheck && isChatLocked && !unlockedChatIds?.has(chat._id)) {
      setChatPinPrompt({ type: 'open', chat });
      return;
    }
    setSelectedChat(chat);
    if (chat.unreadCounts?.[user._id] > 0) {
      try {
        await updateDoc(doc(db, 'conversations', chat._id), {
          [`unreadCounts.${user._id}`]: 0
        });
      } catch (err) {
        console.error("Failed to clear unread count:", err);
      }
    }
  };

  const handleCopyMyId = () => {
    if (!user?.phone) return;
    navigator.clipboard.writeText(user.phone);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const pinnedIds = useMemo(() => new Set(user?.pinnedChats || []), [user?.pinnedChats]);
  const mutedIds = useMemo(() => new Set(user?.mutedChats || []), [user?.mutedChats]);
  const archivedIds = useMemo(() => new Set(user?.archivedChats || []), [user?.archivedChats]);
  const lockedIds = useMemo(() => new Set(user?.lockedChats || []), [user?.lockedChats]);

  const unreadTotal = useMemo(
    () => chats.filter(c => !archivedIds.has(c._id) && (c.unreadCounts?.[user?._id] || 0) > 0).length,
    [chats, user?._id, archivedIds]
  );

  const archivedTotal = useMemo(
    () => chats.filter(c => archivedIds.has(c._id)).length,
    [chats, archivedIds]
  );

  const activeStories = useMemo(() => {
    const now = Date.now();
    const list = [];
    if (user?.activeStory && user.activeStory.expiresAtMs > now) {
      list.push({ owner: user, story: user.activeStory, chat: null });
    }
    chats.forEach((chat) => {
      const other = chat.otherParticipant;
      const { isHardBlockedByOther } = getChatBlockState(chat, user, other);
      if (!chat.isGroup && !isHardBlockedByOther && other?.activeStory && other.activeStory.expiresAtMs > now) {
        list.push({ owner: other, story: other.activeStory, chat });
      }
    });
    return list;
  }, [chats, user]);

  const handleSaveStory = async (storyObj) => {
    if (!user?._id) return;
    await updateDoc(doc(db, 'users', user._id), { activeStory: storyObj });
  };

  const handleDeleteStory = async () => {
    if (!user?._id) return;
    await updateDoc(doc(db, 'users', user._id), { activeStory: null });
  };

  const handleReplyToStory = async (storyItem, replyText) => {
    if (!storyItem?.chat?._id || !user?._id) return;
    const banState = !isSuperAdmin(user) ? getAccountBanState(user) : { banned: false };
    if (banState.banned && !isPrimarySupport606(storyItem.owner)) return;
    const otherId = storyItem.owner._id;
    const preview = storyItem.story.text
      ? `"${storyItem.story.text.slice(0, 40)}"`
      : 'your photo status';
    const fullText = `Replied to ${preview}: ${replyText}`;

    await addDoc(collection(db, 'messages'), {
      conversationId: storyItem.chat._id,
      senderId: user._id,
      text: fullText,
      type: 'text',
      status: 'sent',
      readBy: [user._id],
      createdAt: serverTimestamp()
    });
    await updateDoc(doc(db, 'conversations', storyItem.chat._id), {
      lastMessage: {
        text: fullText,
        senderId: user._id,
        status: 'sent',
        createdAt: serverTimestamp()
      },
      [`unreadCounts.${otherId}`]: (storyItem.chat.unreadCounts?.[otherId] || 0) + 1,
      updatedAt: serverTimestamp()
    });
    setSelectedChat(storyItem.chat);
  };

  const filteredChats = useMemo(() => {
    return chats
      .filter((chat) => {
        const isArch = archivedIds.has(chat._id);
        if (filterMode === 'archived') {
          if (!isArch) return false;
        } else if (isArch) {
          return false;
        }

        if (filterMode === 'unread' && !(chat.unreadCounts?.[user?._id] > 0)) return false;
        if (filterMode === 'groups' && !chat.isGroup) return false;

        return true;
      })
      .sort((a, b) => {
        const aPinned = pinnedIds.has(a._id) ? 1 : 0;
        const bPinned = pinnedIds.has(b._id) ? 1 : 0;
        return bPinned - aPinned;
      });
  }, [chats, filterMode, user?._id, pinnedIds, archivedIds]);

  const isCompact = user?.chatListView === 'compact';

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Top Own ID, Vibe Bar & Filter Pills */}
      <div className="relative px-4 md:px-5 pt-3.5 pb-3 border-b border-neo-border space-y-3 bg-neo-surface/50 flex-shrink-0">
        {user?.phone && (() => {
          const isAdmin = isSuperAdmin(user);
          const idBan = !isAdmin ? getAccountBanState(user) : { banned: false };
          const idWorldBan = !isAdmin && (Boolean(user?.worldChatBanned) || bannedWorldUserIds?.has(user?._id));
          const idGroupBan = !isAdmin && Boolean(user?.groupChatBanned);
          const idBadgeLabel = idBan.banned
            ? (idBan.type === 'temporary' ? 'TEMPORARY BANNED' : 'BANNED')
            : idWorldBan && idGroupBan
              ? 'WORLD & GROUP BANNED'
              : idWorldBan
                ? 'WORLD BANNED'
                : idGroupBan
                  ? 'GROUP BANNED'
                  : '';

          return (
          <div className={`relative flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-neo-bg/75 border shadow-sm ${idBan.banned ? 'border-rose-500/50' : 'border-neo-primary/35'}`}>
            <AnimatePresence>
              {showMoodPicker && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="absolute top-full left-0 right-0 mt-2 p-3 rounded-2xl bg-neo-surface border border-neo-border shadow-2xl z-40"
                >
                  <VibePicker
                    currentMood={user?.mood || ''}
                    onSelectMood={(value) => {
                      updateSettings({ mood: value });
                      setShowMoodPicker(false);
                    }}
                    accent="primary"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim">ID:</span>
              <span className={`text-xs font-mono font-bold tracking-wider truncate ${idBan.banned ? 'text-rose-400' : 'text-neo-primary'}`}>{user.phone}</span>
              {idBadgeLabel && (
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider flex-shrink-0 border ${
                  idBan.type === 'temporary'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-rose-500/25 border-rose-500/60 text-rose-200'
                }`}>
                  {idBadgeLabel}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.93 }}
                onClick={() => setShowMoodPicker((prev) => !prev)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-colors ${
                  user?.mood
                    ? 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-300'
                    : 'bg-neo-surface/70 border-neo-border text-neo-text-dim hover:text-neo-text hover:border-neo-primary/40'
                }`}
                title="Set your live Vibe badge"
              >
                {!user?.mood && <Sparkles size={11} className="text-amber-400" />}
                <span className="truncate max-w-[90px]">{user?.mood || 'Set Vibe'}</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.93 }}
                onClick={handleCopyMyId}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-neo-surface/70 hover:bg-neo-primary/20 border border-neo-border hover:border-neo-primary/40 text-[10px] font-bold uppercase tracking-wider text-neo-text-dim hover:text-neo-primary transition-colors"
                title="Copy your 10-digit Cosmify ID"
              >
                {copiedId ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                <span>{copiedId ? 'Copied' : 'Copy'}</span>
              </motion.button>
              {Boolean(user?.pinLockHash) && (user?.appLockEnabled || lockedIds.size > 0) && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.93 }}
                  onClick={() => lockAppNow?.()}
                  className="flex items-center justify-center p-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-300 transition-colors"
                  title="Lock Cosmify / Re-lock Protected Chats"
                >
                  <Lock size={12} />
                </motion.button>
              )}
            </div>
          </div>
          );
        })()}

        {/* Enable Push / System Notifications Banner */}
        {notifPermission === 'default' && !notifDismissed && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-400/40">
            <div className="flex items-center gap-2 min-w-0">
              <Bell size={14} className="text-emerald-400 flex-shrink-0" />
              <span className="text-[11px] font-semibold text-neo-text truncate">
                Get notifications
              </span>
            </div>
            <div className="flex items-center gap-1 flex-shrink-0">
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="px-2.5 py-1 rounded-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[10px] font-black uppercase tracking-wider"
              >
                Allow
              </button>
              <button
                type="button"
                onClick={dismissNotifBanner}
                title="Dismiss"
                className="p-1 rounded-full text-neo-text-dim hover:text-neo-text"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'All' },
            { id: 'unread', label: unreadTotal > 0 ? `Unread (${unreadTotal})` : 'Unread' },
            { id: 'groups', label: 'Groups' },
            ...(archivedTotal > 0 || filterMode === 'archived'
              ? [{ id: 'archived', label: `Archived (${archivedTotal})` }]
              : [])
          ].map((tab) => {
            const active = filterMode === tab.id;
            return (
              <motion.button
                key={tab.id}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => setFilterMode(tab.id)}
                className={`relative px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors border ${
                  active
                    ? 'text-black border-transparent font-semibold'
                    : 'bg-transparent text-neo-text-dim border-neo-border hover:text-neo-text hover:border-neo-primary/40'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="chatFilterPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="absolute inset-0 rounded-full bg-neo-primary"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Ban Notice or 24h Status / Stories Strip */}
      {(() => {
        const isAdmin = isSuperAdmin(user);
        const accountBan = user && !isAdmin ? getAccountBanState(user) : { banned: false };
        const isWorldBanned = !isAdmin && (Boolean(user?.worldChatBanned) || bannedWorldUserIds?.has(user?._id));
        const isGroupBanned = !isAdmin && Boolean(user?.groupChatBanned);

        if (accountBan.banned || isWorldBanned || isGroupBanned) {
          return (
            <div className="px-4 md:px-6 py-3 border-b border-rose-500/35 bg-rose-500/15 flex items-center justify-between gap-2.5 flex-shrink-0">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-rose-500/25 border border-rose-500/50 text-rose-300 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Ban size={16} />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-black uppercase tracking-wider text-rose-200">
                    {accountBan.banned
                      ? accountBan.type === 'temporary'
                        ? 'You Are Temporarily Banned'
                        : 'You Are Permanently Banned'
                      : isWorldBanned && isGroupBanned
                        ? 'Banned From World & Group Chats'
                        : isWorldBanned
                          ? 'Banned From World Chat'
                          : 'Banned From Group Chats'}
                  </p>
                  <p className="text-[11px] text-rose-100/90 leading-snug">
                    {accountBan.banned
                      ? `You are banned for: ${accountBan.reason || 'Policy violation'}${
                          accountBan.type === 'temporary' && accountBan.expiresAtMs
                            ? ` (until ${new Date(accountBan.expiresAtMs).toLocaleString()})`
                            : ''
                        }.`
                      : isWorldBanned
                        ? `You are banned for: ${user?.worldChatBanReason || 'World Chat safety violation'}.`
                        : 'You are banned from sending or creating Group Chats by Admin.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={openChatWith606}
                className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[9px] font-black uppercase tracking-wider flex-shrink-0 shadow"
              >
                Ask 606
              </button>
            </div>
          );
        }

        return (
          <div className="px-4 md:px-6 py-3 border-b border-neo-border bg-neo-surface/40 flex items-center gap-3 overflow-x-auto no-scrollbar flex-shrink-0">
            {(() => {
              const ownIndex = activeStories.findIndex((s) => s.owner._id === user?._id);
              const hasOwn = ownIndex !== -1;
              return (
                <div className="flex flex-col items-center gap-1 flex-shrink-0 relative">
                  <button
                    type="button"
                    onClick={() =>
                      hasOwn
                        ? setStoryModal({ open: true, mode: 'view', index: ownIndex })
                        : setStoryModal({ open: true, mode: 'create', index: 0 })
                    }
                    className={`relative w-12 h-12 rounded-full p-[2px] transition-transform active:scale-95 ${
                      hasOwn
                        ? 'bg-neo-primary'
                        : 'border-2 border-dashed border-neo-border hover:border-neo-primary'
                    }`}
                    title={hasOwn ? 'View My Status' : 'Add 24h Status'}
                  >
                    <img
                      src={user?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.username || 'me'}`}
                      alt="My Status"
                      className="w-full h-full rounded-full object-cover bg-neo-bg border-2 border-neo-surface"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setStoryModal({ open: true, mode: 'create', index: 0 })}
                    title="Update Status"
                    className="absolute bottom-4 right-0 w-5 h-5 rounded-full bg-rose-500 text-white border-2 border-neo-surface flex items-center justify-center shadow"
                  >
                    <Plus size={11} strokeWidth={3} />
                  </button>
                  <span className="text-[10px] font-semibold text-neo-text-dim truncate max-w-[54px]">
                    {hasOwn ? 'My Status' : 'Add Status'}
                  </span>
                </div>
              );
            })()}

        {activeStories
          .filter((s) => s.owner._id !== user?._id)
          .map((item, idx) => {
            const realIdx = activeStories.findIndex((x) => x.owner._id === item.owner._id);
            return (
              <motion.button
                key={item.owner._id}
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 380, damping: 24, delay: Math.min(idx * 0.04, 0.2) }}
                whileHover={{ y: -2, scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => setStoryModal({ open: true, mode: 'view', index: realIdx })}
                className="flex flex-col items-center gap-1 flex-shrink-0 group"
              >
                <div className="w-12 h-12 rounded-full p-[2px] bg-pink-500">
                  <img
                    src={
                      item.owner.avatar ||
                      `https://api.dicebear.com/7.x/avataaars/svg?seed=${item.owner.username || 'user'}`
                    }
                    alt={item.owner.username}
                    className="w-full h-full rounded-full object-cover bg-neo-bg border-2 border-neo-surface"
                  />
                </div>
                <span className="text-[10px] font-medium text-neo-text truncate max-w-[56px]">
                  {item.owner.username}
                </span>
              </motion.button>
            );
          })}
          </div>
        );
      })()}

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto px-3 md:px-4 py-2 space-y-1.5 custom-scrollbar">
        <AnimatePresence mode="popLayout">
          {filteredChats.length > 0 ? (
            filteredChats.map((chat, idx) => {
              const other = chat.otherParticipant;
              const isSelected = selectedChat?._id === chat._id;
              const unreadCount = chat.unreadCounts?.[user._id] || 0;
              const isPinned = pinnedIds.has(chat._id);
              const isMuted = mutedIds.has(chat._id);
              const isChatLocked = Boolean(user?.pinLockHash && lockedIds.has(chat._id));
              const { isBlockedByMe, isHardBlockedByOther } = getChatBlockState(chat, user, other);
              let draftText = '';
              try {
                // draftTick dependency triggers fresh read when drafts change
                draftText = (draftTick >= 0 && localStorage.getItem(`cosmify_draft_${chat._id}`)) || '';
              } catch {
                draftText = '';
              }

              const typingEntries = !isHardBlockedByOther && chat.typing ? Object.entries(chat.typing) : [];
              const activeTyper = typingEntries.find(([uid, ts]) => uid !== user._id && typeof ts === 'number' && nowMs - ts < 5000);
              const myBan = !isSuperAdmin(user) ? getAccountBanState(user) : { banned: false };
              const isLockedNon606 = myBan.banned && (chat.isGroup || !isPrimarySupport606(other));

              return (
                <motion.div
                  key={chat._id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{
                    type: 'spring',
                    stiffness: 380,
                    damping: 28,
                    delay: Math.min(idx * 0.025, 0.2)
                  }}
                  whileHover={{ x: 3 }}
                  whileTap={{ scale: 0.985 }}
                  onTouchStart={(e) => startLongPress(e, chat)}
                  onTouchMove={handleLongPressMove}
                  onTouchEnd={clearLongPress}
                  onTouchCancel={clearLongPress}
                  onMouseDown={(e) => startLongPress(e, chat)}
                  onMouseMove={handleLongPressMove}
                  onMouseUp={clearLongPress}
                  onMouseLeave={clearLongPress}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    clearLongPress();
                    setActionChat({ chat, confirmDelete: false });
                  }}
                  onClick={() => {
                    if (suppressNextClickRef.current) {
                      suppressNextClickRef.current = false;
                      return;
                    }
                    handleSelectChatClick(chat);
                  }}
                  className={`select-none flex items-center gap-3.5 px-3.5 ${isCompact ? 'py-2.5' : 'py-3.5'} cursor-pointer rounded-2xl transition-colors duration-200 relative group overflow-hidden ${
                    isSelected
                      ? 'bg-neo-primary/15 border border-neo-primary/55 shadow-md shadow-neo-primary/15'
                      : 'bg-neo-bg/45 hover:bg-neo-surface border border-neo-border/45 hover:border-neo-primary/40'
                  }`}
                >
                  {isSelected && (
                    <motion.div
                      layoutId="selectedChatAccent"
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      className="absolute left-0 top-0 bottom-0 w-1.5 bg-neo-primary"
                    />
                  )}

                  <div className={`relative ${isCompact ? 'w-11 h-11' : 'w-13 h-13'} rounded-full overflow-hidden border-2 ${isSelected ? 'border-neo-primary' : 'border-neo-border'} flex-shrink-0 group-hover:border-neo-primary/60 transition-colors`}>
                    <img
                      src={chat.isGroup
                        ? (chat.groupAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${chat.groupSeed || chat._id}`)
                        : isHardBlockedByOther
                          ? BLOCKED_AVATAR_URL
                          : (other?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${other?.username || 'user'}`)}
                      onError={(e) => {
                        const fallback = chat.isGroup
                          ? `https://api.dicebear.com/7.x/bottts/svg?seed=${chat.groupSeed || chat._id}`
                          : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(other?.username || 'user')}`;
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      alt={chat.isGroup ? chat.groupName : (other?.username || 'User')}
                      className="w-full h-full object-cover"
                    />
                    {!chat.isGroup && !isHardBlockedByOther && other?.status === 'online' && other?.lastSeenPrivacy !== 'nobody' && (
                      <>
                        <span className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 bg-emerald-400/70 rounded-full animate-ping" />
                        <span className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full ring-2 ring-neo-surface" />
                      </>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center mb-0.5">
                      <div className="flex items-center gap-1.5 flex-1 min-w-0">
                        {other?.isBanned ? (
                          <div className="bg-red-500/10 border border-red-500/30 px-2 py-0.5 rounded-md flex items-center gap-1.5 shadow-sm">
                            <h4 className="font-bold text-[13px] text-red-500 uppercase tracking-widest truncate max-w-[120px]">
                              Banned User
                            </h4>
                          </div>
                        ) : hasBlueId(other) ? (
                          <div className="bg-white px-2 py-0.5 rounded-md flex items-center gap-1.5 shadow-sm border border-black/5">
                            <h4 className="font-bold text-[13px] text-black truncate max-w-[130px]">
                              {chat.isGroup ? chat.groupName : (other?.username || (isHardBlockedByOther ? 'Cosmify User' : other?.phone))}
                            </h4>
                            <VerificationBadge user={other} size={13} />
                          </div>
                        ) : (
                          <h4 className={`font-semibold text-[14px] md:text-[15px] truncate transition-colors flex items-center gap-1.5 ${isSelected || unreadCount > 0 ? 'text-neo-text' : 'text-neo-text/90'}`}>
                            {chat.isGroup && <Users size={13} className="text-neo-primary flex-shrink-0" />}
                            <span className="truncate">
                              {chat.isGroup
                                ? chat.groupName
                                : (other?.username || (isHardBlockedByOther ? 'Cosmify User' : (other?.phone ? `ID: ${other.phone}` : 'Unknown User')))}
                            </span>
                            {isBlockedByMe && (
                              <span className="px-1.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-[9px] font-black uppercase text-rose-400 flex-shrink-0">
                                Blocked
                              </span>
                            )}
                            {!chat.isGroup && !isBlockedByMe && !isHardBlockedByOther && other?.mood && (
                              <span
                                title={other.mood}
                                className="px-1.5 py-0.5 rounded-full bg-neo-primary/15 text-[10px] font-bold text-neo-primary flex-shrink-0"
                              >
                                {other.mood}
                              </span>
                            )}
                          </h4>
                        )}
                      </div>
                      <div className="flex items-center gap-1 ml-2 flex-shrink-0">
                        {chat.streak?.count >= 1 && !isHardBlockedByOther && !isChatLocked && (
                          <span
                            title={`${chat.streak.count}-day chat streak`}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-[9px] font-black text-amber-300"
                          >
                            🔥{chat.streak.count}
                          </span>
                        )}
                        {isChatLocked && <Lock size={11} className="text-amber-400" />}
                        {isPinned && <Pin size={11} className="text-neo-primary" />}
                        {isMuted && <BellOff size={11} className="text-neo-text-dim" />}
                        <span className={`text-[10px] font-bold tracking-tighter ${unreadCount > 0 ? 'text-neo-primary' : 'text-neo-text-dim'}`}>
                          {formatChatTime(chat.updatedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isChatLocked ? (
                          <p className="inline-flex items-center gap-1 text-[12px] font-semibold text-amber-300/90 truncate">
                            <Lock size={11} className="flex-shrink-0" />
                            <span>Locked Message</span>
                          </p>
                        ) : (
                          <>
                            {!activeTyper && !draftText && chat.lastMessage?.senderId === user._id && (
                              <div className="flex-shrink-0">
                                {chat.lastMessage?.status === 'sending' ? (
                                  <Clock size={10} className="text-neo-primary" />
                                ) : chat.lastMessage?.status === 'seen' ? (
                                  <CheckCheck size={12} className="text-neo-cyan" />
                                ) : (
                                  <Check size={12} className="text-neo-text-dim" />
                                )}
                              </div>
                            )}
                            {activeTyper ? (
                              <p className="text-[12px] text-neo-primary font-semibold italic truncate">
                                typing...
                              </p>
                            ) : draftText ? (
                              <p className="text-[12px] truncate">
                                <span className="text-neo-pink font-bold mr-1">Draft:</span>
                                <span className="text-neo-text-dim">{draftText}</span>
                              </p>
                            ) : (
                              <p className={`text-[13px] truncate transition-colors ${unreadCount > 0 ? 'text-neo-text font-medium' : 'text-neo-text-dim'}`}>
                                {chat.lastMessage?.text || 'Start a conversation'}
                              </p>
                            )}
                          </>
                        )}
                      </div>

                      {isLockedNon606 ? (
                        <span className="flex-shrink-0 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-black uppercase">
                          Only 606
                        </span>
                      ) : unreadCount > 0 && (
                        <motion.div
                          initial={{ scale: 0.7 }}
                          animate={{ scale: 1 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                          className="flex-shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 flex items-center justify-center shadow-lg shadow-rose-500/30"
                        >
                          <span className="text-[10px] font-black text-white">{unreadCount > 99 ? '99+' : unreadCount}</span>
                        </motion.div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center opacity-85">
              {filterMode === 'archived'
                ? <Archive size={36} className="text-amber-400 mb-3 opacity-80" />
                : <MessageSquarePlus size={36} className="text-cyan-400 mb-3 opacity-80 animate-bounce" />}
              <p className="text-xs font-bold uppercase tracking-widest text-neo-text mb-1">
                {filterMode === 'unread' ? 'All Caught Up' : filterMode === 'groups' ? 'No Groups Yet' : filterMode === 'archived' ? 'No Archived Chats' : 'No Conversations Yet'}
              </p>
              <p className="text-[11px] text-neo-text-dim max-w-[220px] mb-4">
                Use Find People to connect with a friend&apos;s 10-digit Cosmify ID or start a group.
              </p>
              {onOpenFindPeople && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={onOpenFindPeople}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-neo-primary text-black text-xs font-black uppercase tracking-wider shadow-lg"
                >
                  <UserSearch size={14} /> Find People
                </motion.button>
              )}
            </div>
          )}
        </AnimatePresence>
      </div>

      <StoryModal
        isOpen={storyModal.open}
        mode={storyModal.mode}
        stories={activeStories}
        initialIndex={storyModal.index}
        currentUserId={user?._id}
        onClose={() => setStoryModal((prev) => ({ ...prev, open: false }))}
        onSaveStory={handleSaveStory}
        onDeleteStory={handleDeleteStory}
        onReplyToStory={handleReplyToStory}
      />

      {/* Long-Press / Right-Click Chat Action Sheet */}
      <AnimatePresence>
        {actionChat && (() => {
          const target = actionChat.chat;
          const other = target.otherParticipant;
          const isPinnedTarget = pinnedIds.has(target._id);
          const isMutedTarget = mutedIds.has(target._id);
          const isArchivedTarget = archivedIds.has(target._id);
          const unreadTarget = (target.unreadCounts?.[user?._id] || 0) > 0;
          const { isBlockedByMe: isBlockedTarget, isHardBlockedByOther: isHardBlockedTarget } = getChatBlockState(target, user, other);
          const displayName = target.isGroup
            ? target.groupName
            : (other?.username || (isHardBlockedTarget ? 'Cosmify User' : other?.phone) || 'Conversation');

          const handleToggleUnread = async () => {
            await updateDoc(doc(db, 'conversations', target._id), {
              [`unreadCounts.${user._id}`]: unreadTarget ? 0 : 1
            });
            setActionChat(null);
          };

          const handleToggleBlockTarget = async () => {
            if (!other?._id) return;
            await toggleUserBlock(user, other._id, target._id);
            setActionChat(null);
          };

          const handleConfirmDelete = async () => {
            setDeletingChat(true);
            try {
              await deleteConversation(target, user, updateSettings);
              setChats((prev) => prev.filter((c) => c._id !== target._id));
              if (selectedChat?._id === target._id) {
                setSelectedChat(null);
              }
              setActionChat(null);
            } catch (err) {
              console.error('Delete chat failed:', err);
              setDeletingChat(false);
            } finally {
              setDeletingChat(false);
            }
          };

          return (
            <div className="fixed inset-0 z-[140] flex items-end sm:items-center justify-center p-3">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => !deletingChat && setActionChat(null)}
                className="absolute inset-0 bg-black/70 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className="relative w-full max-w-sm bg-neo-surface border border-neo-border rounded-3xl shadow-2xl overflow-hidden p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-neo-border">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={
                        target.isGroup
                          ? (target.groupAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${target.groupSeed || target._id}`)
                          : isHardBlockedTarget
                            ? BLOCKED_AVATAR_URL
                            : (other?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${other?.username || 'user'}`)
                      }
                      alt=""
                      className="w-10 h-10 rounded-full object-cover border border-neo-border flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-black text-neo-text truncate">{displayName}</p>
                      <p className="text-[11px] text-neo-text-dim truncate">
                        {target.isGroup ? `${target.participantIds?.length || 0} members` : (isHardBlockedTarget ? 'Direct Chat' : (other?.phone || 'Direct Chat'))}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={deletingChat}
                    onClick={() => setActionChat(null)}
                    className="p-1.5 rounded-full text-neo-text-dim hover:text-neo-text hover:bg-neo-text/10"
                  >
                    <X size={17} />
                  </button>
                </div>

                {!actionChat.confirmDelete ? (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleChatArrayPreference(user, 'pinnedChats', target._id, updateSettings);
                        setActionChat(null);
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl hover:bg-neo-bg/80 text-sm font-semibold text-neo-text transition-colors text-left"
                    >
                      <Pin size={16} className="text-neo-primary" />
                      <span>{isPinnedTarget ? 'Unpin Chat' : 'Pin Chat to Top'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleChatArrayPreference(user, 'mutedChats', target._id, updateSettings);
                        setActionChat(null);
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl hover:bg-neo-bg/80 text-sm font-semibold text-neo-text transition-colors text-left"
                    >
                      {isMutedTarget ? <Bell size={16} className="text-amber-400" /> : <BellOff size={16} className="text-neo-text-dim" />}
                      <span>{isMutedTarget ? 'Unmute Notifications' : 'Mute Notifications'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleChatArrayPreference(user, 'archivedChats', target._id, updateSettings);
                        setActionChat(null);
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl hover:bg-neo-bg/80 text-sm font-semibold text-neo-text transition-colors text-left"
                    >
                      <Archive size={16} className="text-cyan-400" />
                      <span>{isArchivedTarget ? 'Unarchive Chat' : 'Archive Chat'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const isCurrentlyLocked = Boolean(user?.pinLockHash && lockedIds.has(target._id));
                        setActionChat(null);
                        if (!user?.pinLockHash) {
                          setChatPinPrompt({ type: 'setup_and_lock', chatId: target._id });
                        } else if (isCurrentlyLocked) {
                          setChatPinPrompt({ type: 'unlock_setting', chatId: target._id });
                        } else {
                          await toggleChatLock?.(target._id);
                        }
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl hover:bg-neo-bg/80 text-sm font-semibold text-neo-text transition-colors text-left"
                    >
                      <Lock size={16} className="text-amber-400" />
                      <span>{user?.pinLockHash && lockedIds.has(target._id) ? 'Remove Chat PIN Lock' : 'Lock Chat with PIN'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleUnread}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl hover:bg-neo-bg/80 text-sm font-semibold text-neo-text transition-colors text-left"
                    >
                      {unreadTarget ? <MailOpen size={16} className="text-emerald-400" /> : <Mail size={16} className="text-emerald-400" />}
                      <span>{unreadTarget ? 'Mark as Read' : 'Mark as Unread'}</span>
                    </button>

                    {!target.isGroup && other?._id && (
                      <button
                        type="button"
                        onClick={handleToggleBlockTarget}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl transition-colors text-sm font-bold text-left ${
                          isBlockedTarget
                            ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                            : 'bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                        }`}
                      >
                        <ShieldOff size={16} />
                        <span>{isBlockedTarget ? `Unblock ${other.username || 'User'}` : `Block ${other.username || 'User'}`}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActionChat({ chat: target, confirmDelete: true })}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 text-sm font-bold transition-colors text-left"
                    >
                      <Trash2 size={16} />
                      <span>{target.isGroup && target.createdBy !== user?._id ? 'Leave & Remove Chat' : 'Delete Chat'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    <p className="text-xs text-neo-text leading-relaxed">
                      {target.isGroup && target.createdBy !== user?._id
                        ? `Leave "${displayName}" and remove it from your chat list?`
                        : `Permanently delete this conversation and all messages with "${displayName}"?`}
                    </p>
                    {!(target.isGroup && target.createdBy !== user?._id) && (
                      <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-[11px] font-semibold text-rose-300 leading-snug">
                        Warning: This will permanently delete all chats and messages on both ends ({target.isGroup ? 'for everyone in the group' : 'for both you and ' + displayName}). This cannot be undone.
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={deletingChat}
                        onClick={() => setActionChat({ chat: target, confirmDelete: false })}
                        className="flex-1 py-2.5 rounded-2xl bg-neo-bg border border-neo-border text-xs font-bold text-neo-text hover:border-neo-primary/50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deletingChat}
                        onClick={handleConfirmDelete}
                        className="flex-1 py-2.5 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50"
                      >
                        {deletingChat ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      <PinLockModal
        isOpen={Boolean(chatPinPrompt)}
        mode={chatPinPrompt?.type === 'setup_and_lock' ? 'setup' : 'enter'}
        title={
          chatPinPrompt?.type === 'setup_and_lock'
            ? 'Lock Chat with PIN'
            : chatPinPrompt?.type === 'unlock_setting'
              ? 'Remove Chat Lock'
              : (chatPinPrompt?.chat?.isGroup
                  ? chatPinPrompt?.chat?.groupName
                  : (chatPinPrompt?.chat?.otherParticipant?.username || 'Locked Chat'))
        }
        subtitle={
          chatPinPrompt?.type === 'setup_and_lock'
            ? 'Create a 4-digit PIN to lock this conversation'
            : chatPinPrompt?.type === 'unlock_setting'
              ? 'Enter your 4-digit PIN to remove chat lock'
              : 'Enter your 4-digit PIN to open this chat'
        }
        storedHash={user?.pinLockHash || ''}
        userId={user?._id || ''}
        onClose={() => setChatPinPrompt(null)}
        onVerified={async () => {
          const current = chatPinPrompt;
          setChatPinPrompt(null);
          if (current?.type === 'open' && current.chat) {
            unlockChatSession?.(current.chat._id);
            await handleSelectChatClick(current.chat, true);
          } else if (current?.type === 'unlock_setting' && current.chatId) {
            await toggleChatLock?.(current.chatId);
          }
        }}
        onSavePin={async (nextHash) => {
          const current = chatPinPrompt;
          setChatPinPrompt(null);
          if (nextHash && current?.chatId) {
            await updateSettings({ pinLockHash: nextHash });
            await toggleChatLock?.(current.chatId);
          }
        }}
      />
    </div>
  );
};

export default ChatList;
