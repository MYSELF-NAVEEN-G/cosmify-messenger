import { useEffect, useState, useMemo } from 'react';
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
import { Plus, CheckCheck, Check, Clock, CheckCircle2, Users, Copy, MessageSquarePlus, Pin, BellOff, Archive, Sparkles, UserSearch } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import StoryModal from './StoryModal';
import { moodPresets } from '../utils/themes';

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
  const { chats, setChats, setSelectedChat, selectedChat, user, updateSettings } = useChat();
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unread' | 'groups' | 'archived'
  const [copiedId, setCopiedId] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [storyModal, setStoryModal] = useState({ open: false, mode: 'view', index: 0 });
  const [showMoodPicker, setShowMoodPicker] = useState(false);
  const [draftTick, setDraftTick] = useState(0);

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

  const handleSelectChatClick = async (chat) => {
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
      if (!chat.isGroup && other?.activeStory && other.activeStory.expiresAtMs > now) {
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
        {user?.phone && (
          <div className="relative flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-neo-bg/75 border border-neo-primary/35 shadow-sm">
            <AnimatePresence>
              {showMoodPicker && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="absolute top-full left-0 right-0 mt-2 p-2.5 rounded-2xl bg-neo-surface border border-neo-border shadow-2xl z-40 flex flex-wrap gap-1.5"
                >
                  {moodPresets.map((m) => {
                    const value = m.emoji ? `${m.emoji} ${m.label}` : '';
                    const isActive = (user?.mood || '') === value;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          updateSettings({ mood: value });
                          setShowMoodPicker(false);
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                          isActive
                            ? 'bg-neo-primary text-black border-neo-primary'
                            : 'bg-neo-bg/70 text-neo-text border-neo-border hover:border-neo-primary/50'
                        }`}
                      >
                        {m.emoji ? `${m.emoji} ${m.label}` : m.label}
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim">ID:</span>
              <span className="text-xs font-mono font-bold text-neo-primary tracking-wider truncate">{user.phone}</span>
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
                className={`relative px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-colors border ${
                  active
                    ? 'text-white border-transparent'
                    : 'bg-transparent text-neo-text-dim border-neo-border hover:text-neo-text hover:border-neo-primary/40'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="chatFilterPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="absolute inset-0 rounded-full bg-neo-primary shadow-md shadow-neo-primary/25"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* 24h Status / Stories Strip */}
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
              let draftText = '';
              try {
                // draftTick dependency triggers fresh read when drafts change
                draftText = (draftTick >= 0 && localStorage.getItem(`cosmify_draft_${chat._id}`)) || '';
              } catch {
                draftText = '';
              }

              const typingEntries = chat.typing ? Object.entries(chat.typing) : [];
              const activeTyper = typingEntries.find(([uid, ts]) => uid !== user._id && typeof ts === 'number' && nowMs - ts < 5000);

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
                  onClick={() => handleSelectChatClick(chat)}
                  className={`flex items-center gap-3.5 px-3.5 ${isCompact ? 'py-2.5' : 'py-3.5'} cursor-pointer rounded-2xl transition-colors duration-200 relative group overflow-hidden ${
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
                        : (other?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${other?.username || 'user'}`)}
                      alt="Identity"
                      className="w-full h-full object-cover"
                    />
                    {!chat.isGroup && other?.status === 'online' && other?.lastSeenPrivacy !== 'nobody' && (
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
                        ) : other?.isPremium ? (
                          <div className="bg-white px-2 py-0.5 rounded-md flex items-center gap-1.5 shadow-sm border border-black/5">
                            <h4 className="font-bold text-[13px] text-black truncate max-w-[130px]">
                              {chat.isGroup ? chat.groupName : (other?.username || other?.phone)}
                            </h4>
                            <CheckCircle2 size={13} className="text-blue-500 fill-blue-500/10 shrink-0" />
                          </div>
                        ) : (
                          <h4 className={`font-semibold text-[14px] md:text-[15px] truncate transition-colors flex items-center gap-1.5 ${isSelected || unreadCount > 0 ? 'text-neo-text' : 'text-neo-text/90'}`}>
                            {chat.isGroup && <Users size={13} className="text-neo-primary flex-shrink-0" />}
                            <span className="truncate">
                              {chat.isGroup
                                ? chat.groupName
                                : (other?.username || (other?.phone ? `ID: ${other.phone}` : 'Unknown User'))}
                            </span>
                            {!chat.isGroup && other?.mood && (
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
                        {isPinned && <Pin size={11} className="text-neo-primary" />}
                        {isMuted && <BellOff size={11} className="text-neo-text-dim" />}
                        <span className={`text-[10px] font-bold tracking-tighter ${unreadCount > 0 ? 'text-neo-primary' : 'text-neo-text-dim'}`}>
                          {formatChatTime(chat.updatedAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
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
                          <p className={`text-[13px] truncate font-light transition-all ${unreadCount > 0 ? 'text-neo-text font-normal' : 'text-neo-text-dim opacity-75 group-hover:opacity-100'}`}>
                            {chat.lastMessage?.text || 'Signal established...'}
                          </p>
                        )}
                      </div>

                      {unreadCount > 0 && (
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
    </div>
  );
};

export default ChatList;
