import { useEffect, useState, useMemo } from 'react';
import { useChat } from '../context/ChatContext';
import { db } from '../firebase';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  onSnapshot,
  orderBy,
  serverTimestamp,
  doc,
  getDoc,
  updateDoc
} from 'firebase/firestore';
import { Search, Plus, Phone, CheckCheck, Check, Clock, CheckCircle2, X, Users, Copy, MessageSquarePlus, Pin, BellOff, Archive, Sparkles } from 'lucide-react';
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

const ChatList = () => {
  const { chats, setChats, setSelectedChat, selectedChat, user, updateSettings } = useChat();
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'unread' | 'groups' | 'archived'
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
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

  const handleSearch = async (queryText) => {
    setSearch(queryText);
    const cleanDigits = queryText.replace(/\D/g, '');

    if (cleanDigits.length !== 10 || queryText.trim().length > 14) {
      setSearchResults([]);
      return;
    }

    try {
      setLoading(true);
      const usersRef = collection(db, 'users');
      const q1 = query(usersRef, where('phone', '==', cleanDigits));
      const q2 = query(usersRef, where('secondaryPhone', '==', cleanDigits));

      const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);

      const combined = [...snap1.docs, ...snap2.docs].map(d => ({ ...d.data(), _id: d.id }));
      const results = Array.from(new Map(combined.map(u => [u._id, u])).values())
        .filter(u => u._id !== user._id);

      setSearchResults(results);
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartChat = async (targetUser) => {
    try {
      // 1. Check local state FIRST (only 1-on-1 DMs, never groups!)
      const existing = chats.find(c => !c.isGroup && c.participantIds?.includes(targetUser._id));
      if (existing) {
        setSelectedChat(existing);
        setSearch('');
        setSearchResults([]);
        return;
      }

      // 2. Double check on server if not found locally
      const chatsRef = collection(db, 'conversations');
      const q = query(chatsRef, where('participantIds', 'array-contains', user._id));
      const snapshot = await getDocs(q);

      let existingChatDoc = null;
      snapshot.forEach(d => {
        const data = d.data();
        if (!data.isGroup && data.participantIds?.includes(targetUser._id)) {
          existingChatDoc = { _id: d.id, ...data, otherParticipant: targetUser };
        }
      });

      if (existingChatDoc) {
        setSelectedChat(existingChatDoc);
      } else {
        const newChat = {
          isGroup: false,
          participantIds: [user._id, targetUser._id],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          unreadCounts: { [user._id]: 0, [targetUser._id]: 0 },
          lastMessage: {
            text: "Tap to start chatting",
            senderId: "system",
            createdAt: serverTimestamp()
          }
        };
        const docRef = await addDoc(collection(db, 'conversations'), newChat);
        setSelectedChat({ _id: docRef.id, ...newChat, otherParticipant: targetUser });
      }

      setSearch('');
      setSearchResults([]);
    } catch (error) {
      console.error('Failed to start chat:', error);
      alert("Could not start chat. Please check your internet or Firebase indexes.");
    }
  };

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
    const q = search.trim().toLowerCase();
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

        if (!q) return true;
        const name = chat.isGroup
          ? (chat.groupName || '')
          : (chat.otherParticipant?.username || '');
        const phone = chat.otherParticipant?.phone || '';
        const lastText = chat.lastMessage?.text || '';
        return (
          name.toLowerCase().includes(q) ||
          phone.includes(q.replace(/\D/g, '') || '__nomatch__') ||
          lastText.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aPinned = pinnedIds.has(a._id) ? 1 : 0;
        const bPinned = pinnedIds.has(b._id) ? 1 : 0;
        return bPinned - aPinned;
      });
  }, [chats, filterMode, search, user?._id, pinnedIds, archivedIds]);

  const isCompact = user?.chatListView === 'compact';
  const cleanDigits = search.replace(/\D/g, '');
  const showDirectorySearch = cleanDigits.length === 10;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Search Bar & Filter Pills */}
      <div className="px-4 md:px-6 pt-5 pb-3 border-b border-neo-border space-y-3">
        <div className="relative group">
          <div className="relative flex items-center h-[44px] bg-neo-bg/60 border border-neo-border rounded-full px-4 group-focus-within:border-neo-primary transition-all">
            <Search
              size={17}
              className="text-neo-text-dim group-focus-within:text-neo-primary transition-colors flex-shrink-0"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search chats or 10-digit ID..."
              className="flex-1 bg-transparent border-none focus:ring-0 outline-none px-3 py-1.5 text-[13px] md:text-[14px] text-neo-text placeholder:text-neo-text-dim font-light"
            />
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); setSearchResults([]); }}
                className="p-1 rounded-full text-neo-text-dim hover:text-neo-text transition-colors"
                title="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'All' },
            { id: 'unread', label: unreadTotal > 0 ? `Unread (${unreadTotal})` : 'Unread' },
            { id: 'groups', label: 'Groups' },
            ...(archivedTotal > 0 || filterMode === 'archived'
              ? [{ id: 'archived', label: `Archived (${archivedTotal})` }]
              : [])
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterMode(tab.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-all border ${
                filterMode === tab.id
                  ? 'bg-neo-primary text-black border-neo-primary'
                  : 'bg-transparent text-neo-text-dim border-neo-border hover:text-neo-text'
              }`}
            >
              {tab.label}
            </button>
          ))}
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
                    ? 'bg-gradient-to-tr from-neo-primary via-neo-cyan to-neo-pink'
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
                className="absolute bottom-4 right-0 w-5 h-5 rounded-full bg-neo-primary text-black border-2 border-neo-surface flex items-center justify-center shadow"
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
          .map((item) => {
            const realIdx = activeStories.findIndex((x) => x.owner._id === item.owner._id);
            return (
              <button
                key={item.owner._id}
                type="button"
                onClick={() => setStoryModal({ open: true, mode: 'view', index: realIdx })}
                className="flex flex-col items-center gap-1 flex-shrink-0 group"
              >
                <div className="w-12 h-12 rounded-full p-[2px] bg-gradient-to-tr from-neo-primary via-neo-cyan to-neo-pink group-hover:scale-105 transition-transform">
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
              </button>
            );
          })}
      </div>

      {/* Results or Chat List */}
      <div className="flex-1 overflow-y-auto px-3 md:px-4 py-2 space-y-1.5 custom-scrollbar">
        {/* Global Directory Match (when 10-digit ID is entered) */}
        {showDirectorySearch && (
          <div className="mb-3 space-y-2">
            <p className="px-2 text-[10px] font-black uppercase tracking-widest text-neo-primary">
              Directory Lookup · {cleanDigits}
            </p>
            {loading ? (
              <div className="flex justify-center py-4">
                <div className="w-6 h-6 border-2 border-neo-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : searchResults.length > 0 ? (
              searchResults.map((u) => (
                <motion.div
                  key={u._id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  onClick={() => handleStartChat(u)}
                  className="flex items-center gap-3 px-4 py-3 bg-neo-primary/5 border border-neo-primary/30 rounded-2xl hover:border-neo-primary cursor-pointer group transition-all"
                >
                  <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-neo-border group-hover:border-neo-primary transition-all flex-shrink-0">
                    <img src={u.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.username}`} alt={u.username} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    {u.isBanned ? (
                      <div className="bg-red-500/10 border border-red-500/30 px-2 py-0.5 rounded-md inline-flex items-center gap-1.5 mb-0.5">
                        <h4 className="font-bold text-[13px] text-red-500 uppercase tracking-widest">Banned User</h4>
                      </div>
                    ) : u.isPremium ? (
                      <div className="bg-white px-2 py-0.5 rounded-md inline-flex items-center gap-1.5 shadow-sm border border-black/5 mb-0.5">
                        <h4 className="font-bold text-[13px] text-black">{u.username}</h4>
                        <CheckCircle2 size={13} className="text-blue-500 fill-blue-500/10 shrink-0" />
                      </div>
                    ) : (
                      <h4 className="font-semibold text-[14px] text-neo-text truncate text-left">{u.username}</h4>
                    )}
                    <div className="flex items-center gap-1.5 text-[11px] text-neo-text-dim font-bold uppercase tracking-widest">
                      <Phone size={10} /> {u.phone}
                    </div>
                  </div>
                  <Plus size={18} className="text-neo-primary opacity-60 group-hover:opacity-100" />
                </motion.div>
              ))
            ) : (
              <p className="text-center text-neo-text-dim text-[11px] py-3 uppercase tracking-widest opacity-60">
                No user found with ID {cleanDigits}
              </p>
            )}
          </div>
        )}

        <AnimatePresence mode="popLayout">
          {filteredChats.length > 0 ? (
            filteredChats.map((chat) => {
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
                  onClick={() => handleSelectChatClick(chat)}
                  className={`flex items-center gap-3.5 px-3.5 ${isCompact ? 'py-2.5' : 'py-3.5'} cursor-pointer rounded-2xl transition-all duration-200 relative group overflow-hidden ${
                    isSelected
                      ? 'bg-neo-primary/10 border border-neo-primary/30'
                      : 'hover:bg-neo-text/5 border border-transparent'
                  }`}
                >
                  {isSelected && (
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-neo-primary" />
                  )}

                  <div className={`relative ${isCompact ? 'w-11 h-11' : 'w-13 h-13'} rounded-full overflow-hidden border-2 border-neo-border flex-shrink-0 group-hover:border-neo-primary/40 transition-colors`}>
                    <img
                      src={chat.isGroup
                        ? (chat.groupAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${chat.groupSeed || chat._id}`)
                        : (other?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${other?.username || 'user'}`)}
                      alt="Identity"
                      className="w-full h-full object-cover"
                    />
                    {!chat.isGroup && other?.status === 'online' && other?.lastSeenPrivacy !== 'nobody' && (
                      <span className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 bg-neo-primary rounded-full ring-2 ring-neo-surface" />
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
                        <div className="flex-shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-neo-primary flex items-center justify-center shadow-lg shadow-neo-primary/30">
                          <span className="text-[10px] font-black text-black">{unreadCount > 99 ? '99+' : unreadCount}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })
          ) : !showDirectorySearch && (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center opacity-60">
              {filterMode === 'archived'
                ? <Archive size={36} className="text-neo-primary mb-3 opacity-60" />
                : <MessageSquarePlus size={36} className="text-neo-primary mb-3 opacity-60" />}
              <p className="text-xs font-bold uppercase tracking-widest text-neo-text mb-1">
                {search ? 'No Matching Chats' : filterMode === 'unread' ? 'All Caught Up' : filterMode === 'groups' ? 'No Groups Yet' : filterMode === 'archived' ? 'No Archived Chats' : 'No Conversations Yet'}
              </p>
              <p className="text-[11px] text-neo-text-dim max-w-[220px]">
                {search
                  ? 'Enter a full 10-digit Cosmify ID above to find a new contact.'
                  : 'Enter a friend\'s 10-digit Cosmify ID in the search bar or create a group.'}
              </p>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Own ID & Live Vibe Footer Bar */}
      {user?.phone && (
        <div className="relative px-4 py-2.5 border-t border-neo-border bg-neo-surface/80 flex items-center justify-between gap-2">
          <AnimatePresence>
            {showMoodPicker && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                className="absolute bottom-full left-3 right-3 mb-2 p-2.5 rounded-2xl bg-neo-surface border border-neo-border shadow-2xl z-40 flex flex-wrap gap-1.5"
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

          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim">ID:</span>
            <span className="text-xs font-mono font-bold text-neo-primary tracking-wider truncate">{user.phone}</span>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => setShowMoodPicker((prev) => !prev)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[10px] font-bold transition-colors ${
                user?.mood
                  ? 'bg-neo-primary/15 border-neo-primary/40 text-neo-primary'
                  : 'bg-neo-text/5 border-transparent text-neo-text-dim hover:text-neo-text'
              }`}
              title="Set your live Vibe badge"
            >
              {!user?.mood && <Sparkles size={11} />}
              <span className="truncate max-w-[95px]">{user?.mood || 'Set Vibe'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyMyId}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-neo-text/5 hover:bg-neo-primary/15 text-[10px] font-bold uppercase tracking-wider text-neo-text-dim hover:text-neo-primary transition-colors"
              title="Copy your 10-digit Cosmify ID"
            >
              {copiedId ? <Check size={12} className="text-neo-primary" /> : <Copy size={12} />}
              <span>{copiedId ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}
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
