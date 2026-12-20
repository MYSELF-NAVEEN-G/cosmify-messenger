import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { useChat } from '../context/ChatContext';
import { db } from '../firebase';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  increment,
  where
} from 'firebase/firestore';
import {
  Sparkles,
  Plus,
  Gamepad2,
  Grid3X3,
  Swords,
  Flame,
  SpellCheck,
  Radio,
  MessageSquare,
  Search,
  UserSearch,
  Phone,
  CheckCircle2,
  Copy,
  Check,
  X,
  Users,
  Puzzle,
  Zap,
  Scale,
  Hash,
  Shuffle
} from 'lucide-react';
import { moodPresets } from '../utils/themes';
import { ARCADE_GAMES, createGamePayload } from '../utils/games';
import StoryModal from './StoryModal';

export const FindPeopleHub = ({ onSwitchToChat }) => {
  const { user, chats, setSelectedChat } = useChat();
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const cleanDigits = search.replace(/\D/g, '');
  const showDirectorySearch = cleanDigits.length === 10;

  const handleSearch = async (queryText) => {
    setSearch(queryText);
    const digits = queryText.replace(/\D/g, '');

    if (digits.length !== 10 || queryText.trim().length > 14) {
      setSearchResults([]);
      return;
    }

    try {
      setLoading(true);
      const usersRef = collection(db, 'users');
      const q1 = query(usersRef, where('phone', '==', digits));
      const q2 = query(usersRef, where('secondaryPhone', '==', digits));

      const [snap1, snap2] = await Promise.all([getDocs(q1), getDocs(q2)]);
      const combined = [...snap1.docs, ...snap2.docs].map((d) => ({ ...d.data(), _id: d.id }));
      const results = Array.from(new Map(combined.map((u) => [u._id, u])).values()).filter(
        (u) => u._id !== user?._id
      );
      setSearchResults(results);
    } catch (err) {
      console.error('Find people search failed:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleStartChat = async (targetUser) => {
    if (!user?._id || !targetUser?._id) return;
    try {
      const existing = chats.find((c) => !c.isGroup && c.participantIds?.includes(targetUser._id));
      if (existing) {
        setSelectedChat(existing);
        setSearch('');
        setSearchResults([]);
        onSwitchToChat?.();
        return;
      }

      const chatsRef = collection(db, 'conversations');
      const q = query(chatsRef, where('participantIds', 'array-contains', user._id));
      const snapshot = await getDocs(q);

      let existingChatDoc = null;
      snapshot.forEach((d) => {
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
            text: 'Tap to start chatting',
            senderId: 'system',
            createdAt: serverTimestamp()
          }
        };
        const docRef = await addDoc(collection(db, 'conversations'), newChat);
        setSelectedChat({ _id: docRef.id, ...newChat, otherParticipant: targetUser });
      }

      setSearch('');
      setSearchResults([]);
      onSwitchToChat?.();
    } catch (err) {
      console.error('Failed to start chat:', err);
      alert('Could not start chat. Please check your internet or Firebase indexes.');
    }
  };

  const handleCopyMyId = () => {
    if (!user?.phone) return;
    navigator.clipboard.writeText(user.phone);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const matchingChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((chat) => {
      if (!q) return true;
      const name = chat.isGroup ? (chat.groupName || '') : (chat.otherParticipant?.username || '');
      const phone = chat.otherParticipant?.phone || '';
      const lastText = chat.lastMessage?.text || '';
      return (
        name.toLowerCase().includes(q) ||
        phone.includes(q.replace(/\D/g, '') || '__nomatch__') ||
        lastText.toLowerCase().includes(q)
      );
    });
  }, [chats, search]);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Search Bar Header */}
      <div className="px-4 md:px-5 pt-4 pb-3 border-b border-neo-border space-y-2.5 flex-shrink-0">
        <div className="relative group">
          <div className="relative flex items-center h-[44px] bg-neo-bg/70 border border-neo-border rounded-full px-4 group-focus-within:border-neo-primary transition-all">
            <Search
              size={17}
              className="text-neo-text-dim group-focus-within:text-neo-primary transition-colors flex-shrink-0"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search name or 10-digit ID..."
              autoFocus
              className="flex-1 bg-transparent border-none focus:ring-0 outline-none px-3 py-1.5 text-[13px] md:text-[14px] text-neo-text placeholder:text-neo-text-dim font-light"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSearchResults([]);
                }}
                className="p-1 rounded-full text-neo-text-dim hover:text-neo-text transition-colors"
                title="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>
        <p className="px-1 text-[10px] text-neo-text-dim font-medium">
          Enter a full <span className="text-neo-primary font-bold">10-digit Cosmify ID</span> to discover new users, or search existing chats.
        </p>
      </div>

      {/* Results Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar">
        {showDirectorySearch && (
          <div className="space-y-2">
            <p className="px-1 text-[10px] font-black uppercase tracking-widest text-neo-primary">
              Directory Lookup · {cleanDigits}
            </p>
            {loading ? (
              <div className="flex justify-center py-4">
                <div className="w-6 h-6 border-2 border-neo-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : searchResults.length > 0 ? (
              searchResults.map((u, idx) => (
                <motion.button
                  key={u._id}
                  type="button"
                  initial={{ opacity: 0, y: 10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 26, delay: idx * 0.04 }}
                  whileHover={{ x: 4, scale: 1.01 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => handleStartChat(u)}
                  className="w-full flex items-center gap-3 px-4 py-3 bg-neo-primary/10 border border-neo-primary/40 rounded-2xl hover:border-neo-primary text-left group transition-colors shadow-sm"
                >
                  <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-neo-border group-hover:border-neo-primary flex-shrink-0 transition-colors">
                    <img
                      src={u.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.username}`}
                      alt={u.username}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className="font-bold text-sm text-neo-text truncate">{u.username}</h4>
                      {u.isPremium && <CheckCircle2 size={13} className="text-blue-500 flex-shrink-0" />}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-neo-text-dim font-bold">
                      <Phone size={10} /> {u.phone}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-neo-primary text-black text-[10px] font-black uppercase flex-shrink-0">
                    Chat
                  </span>
                </motion.button>
              ))
            ) : (
              <p className="text-center text-neo-text-dim text-xs py-4 bg-neo-bg/40 rounded-2xl border border-neo-border">
                No user found with ID {cleanDigits}
              </p>
            )}
          </div>
        )}

        {/* Quick Share Own ID Card */}
        {user?.phone && !search && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="p-3.5 rounded-3xl bg-amber-500/15 border border-amber-400/45 flex items-center justify-between gap-3 shadow-sm"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-amber-500 flex items-center justify-center text-slate-950 flex-shrink-0 shadow-md shadow-amber-500/25">
                <UserSearch size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">Share Your ID</p>
                <p className="text-xs font-mono font-bold text-neo-text truncate">{user.phone}</p>
              </div>
            </div>
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={handleCopyMyId}
              className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 flex-shrink-0 shadow-md shadow-amber-500/25"
            >
              {copiedId ? <Check size={12} /> : <Copy size={12} />}
              {copiedId ? 'Copied' : 'Copy'}
            </motion.button>
          </motion.div>
        )}

        {/* Existing Contacts / Matching Chats */}
        <div className="space-y-2">
          <p className="px-1 text-[10px] font-black uppercase tracking-widest text-neo-text-dim">
            {search ? `Matching Conversations (${matchingChats.length})` : `Your Contacts & Groups (${matchingChats.length})`}
          </p>
          {matchingChats.length > 0 ? (
            <div className="space-y-1.5">
              {matchingChats.map((chat, idx) => {
                const other = chat.otherParticipant;
                return (
                  <motion.button
                    key={chat._id}
                    type="button"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      type: 'spring',
                      stiffness: 380,
                      damping: 28,
                      delay: Math.min(idx * 0.03, 0.24)
                    }}
                    whileHover={{ x: 4, scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      setSelectedChat(chat);
                      onSwitchToChat?.();
                    }}
                    className="w-full p-3 rounded-2xl bg-neo-bg/65 hover:bg-neo-surface border border-neo-border/60 hover:border-neo-primary/60 flex items-center gap-3 text-left transition-colors shadow-sm"
                  >
                    <img
                      src={
                        chat.isGroup
                          ? (chat.groupAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${chat.groupSeed || chat._id}`)
                          : (other?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${other?.username || 'user'}`)
                      }
                      alt=""
                      className="w-10 h-10 rounded-full object-cover border-2 border-neo-primary/35 flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-neo-text truncate flex items-center gap-1.5">
                        {chat.isGroup && <Users size={12} className="text-neo-primary flex-shrink-0" />}
                        <span className="truncate">
                          {chat.isGroup ? chat.groupName : (other?.username || other?.phone || 'User')}
                        </span>
                      </p>
                      <p className="text-[11px] text-neo-text-dim truncate">
                        {chat.isGroup ? `${chat.participantIds?.length || 0} members` : (other?.phone || 'Cosmify Contact')}
                      </p>
                    </div>
                    <MessageSquare size={15} className="text-neo-cyan flex-shrink-0" />
                  </motion.button>
                );
              })}
            </div>
          ) : (
            !showDirectorySearch && (
              <p className="text-center text-xs text-neo-text-dim py-6">
                No matching contacts. Type a full 10-digit ID above to find someone new!
              </p>
            )
          )}
        </div>
      </div>
    </div>
  );
};

export const OrbitHub = ({ onSwitchToChat }) => {
  const { user, chats, setSelectedChat, updateSettings } = useChat();
  const [storyModal, setStoryModal] = useState({ open: false, mode: 'view', index: 0 });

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

  const onlineFriends = useMemo(
    () =>
      chats.filter(
        (c) =>
          !c.isGroup &&
          c.otherParticipant &&
          (c.otherParticipant.status === 'online' || c.otherParticipant.mood)
      ),
    [chats]
  );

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
    const preview = storyItem.story.text ? `"${storyItem.story.text.slice(0, 40)}"` : 'your photo status';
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
    onSwitchToChat?.();
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-5 custom-scrollbar">
      {/* Vibe Broadcast Bento Card */}
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
        className="p-4 rounded-3xl bg-emerald-500/15 border border-emerald-400/45 space-y-3 shadow-md shadow-emerald-500/10"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex items-center justify-center">
              <span className="absolute inline-flex h-5 w-5 rounded-full bg-emerald-400/45 animate-ping" />
              <Radio size={15} className="relative text-emerald-400" />
            </span>
            <span className="text-[11px] font-black uppercase tracking-widest text-neo-text">
              Your Live Vibe
            </span>
          </div>
          {user?.mood && (
            <motion.span
              key={user.mood}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 450, damping: 22 }}
              className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-bold shadow"
            >
              {user.mood}
            </motion.span>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {moodPresets.map((m) => {
            const val = m.emoji ? `${m.emoji} ${m.label}` : '';
            const active = (user?.mood || '') === val;
            return (
              <motion.button
                key={m.id}
                type="button"
                whileHover={{ scale: 1.07 }}
                whileTap={{ scale: 0.92 }}
                onClick={() => updateSettings({ mood: val })}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                  active
                    ? 'bg-emerald-400 text-slate-950 border-emerald-400 shadow-sm shadow-emerald-500/30'
                    : 'bg-neo-surface/85 border-neo-border text-neo-text-dim hover:border-emerald-400/50 hover:text-neo-text'
                }`}
              >
                {m.emoji ? `${m.emoji} ${m.label}` : m.label}
              </motion.button>
            );
          })}
        </div>
      </motion.div>

      {/* Stories Bento Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-black uppercase tracking-widest text-neo-text-dim">
            24h Cosmic Stories ({activeStories.length})
          </span>
          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => setStoryModal({ open: true, mode: 'create', index: 0 })}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-pink-500 text-white text-[10px] font-black uppercase tracking-wider shadow-md shadow-pink-500/25"
          >
            <Plus size={12} /> Post Story
          </motion.button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {activeStories.length > 0 ? (
            activeStories.map((item, idx) => (
              <motion.button
                key={item.owner._id}
                type="button"
                initial={{ opacity: 0, y: 14, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 26, delay: idx * 0.04 }}
                whileHover={{ y: -3, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                onClick={() => setStoryModal({ open: true, mode: 'view', index: idx })}
                className="relative h-32 rounded-3xl overflow-hidden border border-neo-border p-3 flex flex-col justify-between text-left group hover:border-neo-primary transition-colors shadow-sm"
                style={{
                  background:
                    item.story.type === 'image'
                      ? '#050505'
                      : item.story.bgGradient
                }}
              >
                {item.story.type === 'image' && item.story.image && (
                  <img
                    src={item.story.image}
                    alt=""
                    className="absolute inset-0 w-full h-full object-cover opacity-75 group-hover:scale-105 transition-transform"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                <div className="relative z-10 flex items-center gap-2">
                  <img
                    src={item.owner.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${item.owner.username}`}
                    alt=""
                    className="w-7 h-7 rounded-full object-cover border-2 border-white/80"
                  />
                  <span className="text-[11px] font-bold text-white truncate">
                    {item.owner._id === user?._id ? 'You' : item.owner.username}
                  </span>
                </div>
                <p className="relative z-10 text-xs font-semibold text-white line-clamp-2 drop-shadow">
                  {item.story.text || '📷 Photo Status'}
                </p>
              </motion.button>
            ))
          ) : (
            <motion.button
              type="button"
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setStoryModal({ open: true, mode: 'create', index: 0 })}
              className="col-span-2 p-6 rounded-3xl border-2 border-dashed border-neo-border hover:border-neo-primary/60 flex flex-col items-center gap-2 text-center transition-colors"
            >
              <Sparkles size={22} className="text-neo-primary animate-pulse" />
              <p className="text-xs font-bold text-neo-text">No active stories yet</p>
              <p className="text-[10px] text-neo-text-dim">Tap to share a 24h status card or photo</p>
            </motion.button>
          )}
        </div>
      </div>

      {/* Live Radar Friends */}
      <div className="space-y-2.5">
        <span className="px-1 text-[11px] font-black uppercase tracking-widest text-neo-text-dim block">
          Live Radar ({onlineFriends.length})
        </span>
        {onlineFriends.length > 0 ? (
          <div className="space-y-2">
            {onlineFriends.map((chat, idx) => {
              const other = chat.otherParticipant;
              return (
                <motion.button
                  key={chat._id}
                  type="button"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 26, delay: Math.min(idx * 0.04, 0.24) }}
                  whileHover={{ x: 4, scale: 1.01 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    setSelectedChat(chat);
                    onSwitchToChat?.();
                  }}
                  className="w-full p-3 rounded-2xl bg-neo-bg/65 border border-neo-border hover:border-neo-primary/50 flex items-center justify-between gap-3 transition-colors text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative flex-shrink-0">
                      <img
                        src={other.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${other.username}`}
                        alt=""
                        className="w-10 h-10 rounded-full object-cover border border-neo-border"
                      />
                      {other.status === 'online' && (
                        <>
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-neo-primary/60 animate-ping" />
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-neo-primary ring-2 ring-neo-surface" />
                        </>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-neo-text truncate">{other.username}</p>
                      <p className="text-[10px] text-neo-primary font-semibold truncate">
                        {other.mood || 'Online now'}
                      </p>
                    </div>
                  </div>
                  <MessageSquare size={15} className="text-neo-text-dim flex-shrink-0" />
                </motion.button>
              );
            })}
          </div>
        ) : (
          <p className="text-center py-4 text-[11px] text-neo-text-dim">
            Friends who are online or set a Vibe appear here.
          </p>
        )}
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

export const ArcadeHub = ({ onSwitchToChat }) => {
  const { user, chats, selectedChat, setSelectedChat } = useChat();
  const [targetChatId, setTargetChatId] = useState(selectedChat?._id || chats[0]?._id || '');
  const [launching, setLaunching] = useState('');

  const effectiveTarget = chats.find((c) => c._id === targetChatId) || selectedChat || chats[0];

  const sendArcadeGame = async (gameType) => {
    if (!effectiveTarget?._id || !user?._id) return;
    setLaunching(gameType);
    try {
      const { gamePayload, previewLabel } = createGamePayload(gameType, user);

      await addDoc(collection(db, 'messages'), {
        conversationId: effectiveTarget._id,
        senderId: user._id,
        senderName: user.username,
        senderAvatar: user.avatar,
        text: '',
        game: gamePayload,
        createdAt: serverTimestamp(),
        status: 'sent'
      });

      const unreadPatch = {};
      (effectiveTarget.participantIds || [])
        .filter((id) => id !== user._id)
        .forEach((id) => { unreadPatch[`unreadCounts.${id}`] = increment(1); });

      await updateDoc(doc(db, 'conversations', effectiveTarget._id), {
        lastMessage: {
          text: previewLabel,
          senderId: user._id,
          createdAt: serverTimestamp(),
          status: 'sent'
        },
        updatedAt: serverTimestamp(),
        ...unreadPatch
      });

      setSelectedChat(effectiveTarget);
      onSwitchToChat?.();
    } finally {
      setLaunching('');
    }
  };

  const iconCfg = {
    quiz: {
      icon: Puzzle,
      color: 'text-slate-950',
      iconBg: 'bg-amber-400 border-amber-300',
      cardBg: 'bg-amber-500/15 border-amber-400/50 hover:border-amber-400 hover:bg-amber-500/25',
      badgeCls: 'bg-amber-400 text-slate-950 border-amber-300'
    },
    math: {
      icon: Zap,
      color: 'text-slate-950',
      iconBg: 'bg-cyan-400 border-cyan-300',
      cardBg: 'bg-cyan-500/15 border-cyan-400/50 hover:border-cyan-400 hover:bg-cyan-500/25',
      badgeCls: 'bg-cyan-400 text-slate-950 border-cyan-300'
    },
    wyr: {
      icon: Scale,
      color: 'text-white',
      iconBg: 'bg-violet-500 border-violet-400',
      cardBg: 'bg-violet-500/15 border-violet-400/50 hover:border-violet-400 hover:bg-violet-500/25',
      badgeCls: 'bg-violet-500 text-white border-violet-400'
    },
    guess: {
      icon: Hash,
      color: 'text-slate-950',
      iconBg: 'bg-emerald-400 border-emerald-300',
      cardBg: 'bg-emerald-500/15 border-emerald-400/50 hover:border-emerald-400 hover:bg-emerald-500/25',
      badgeCls: 'bg-emerald-400 text-slate-950 border-emerald-300'
    },
    ttt: {
      icon: Grid3X3,
      color: 'text-white',
      iconBg: 'bg-sky-500 border-sky-400',
      cardBg: 'bg-sky-500/15 border-sky-400/50 hover:border-sky-400 hover:bg-sky-500/25',
      badgeCls: 'bg-sky-500 text-white border-sky-400'
    },
    rps: {
      icon: Swords,
      color: 'text-white',
      iconBg: 'bg-rose-500 border-rose-400',
      cardBg: 'bg-rose-500/15 border-rose-400/50 hover:border-rose-400 hover:bg-rose-500/25',
      badgeCls: 'bg-rose-500 text-white border-rose-400'
    },
    memory: {
      icon: Sparkles,
      color: 'text-white',
      iconBg: 'bg-fuchsia-500 border-fuchsia-400',
      cardBg: 'bg-fuchsia-500/15 border-fuchsia-400/50 hover:border-fuchsia-400 hover:bg-fuchsia-500/25',
      badgeCls: 'bg-fuchsia-500 text-white border-fuchsia-400'
    },
    hangman: {
      icon: SpellCheck,
      color: 'text-slate-950',
      iconBg: 'bg-lime-400 border-lime-300',
      cardBg: 'bg-lime-500/15 border-lime-400/50 hover:border-lime-400 hover:bg-lime-500/25',
      badgeCls: 'bg-lime-400 text-slate-950 border-lime-300'
    },
    tod: {
      icon: Flame,
      color: 'text-white',
      iconBg: 'bg-orange-500 border-orange-400',
      cardBg: 'bg-orange-500/15 border-orange-400/50 hover:border-orange-400 hover:bg-orange-500/25',
      badgeCls: 'bg-orange-500 text-white border-orange-400'
    }
  };

  const launchSurpriseGame = () => {
    if (!effectiveTarget || launching) return;
    const pick = ARCADE_GAMES[Math.floor(Math.random() * ARCADE_GAMES.length)];
    if (pick) sendArcadeGame(pick.id);
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 custom-scrollbar">
      {/* Arcade Hero Header + Surprise Challenge */}
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
        className="relative overflow-hidden p-4 rounded-3xl bg-rose-500/15 border border-rose-400/50 flex items-center justify-between gap-3 shadow-lg shadow-rose-500/10"
      >
        <div className="flex items-center gap-3 min-w-0">
          <motion.div
            animate={{ y: [0, -4, 0], rotate: [0, -8, 8, 0] }}
            transition={{ repeat: Infinity, duration: 3.4, ease: 'easeInOut' }}
            className="w-11 h-11 rounded-2xl bg-rose-500 flex items-center justify-center flex-shrink-0 shadow-md shadow-rose-500/30"
          >
            <Gamepad2 size={22} className="text-white" />
          </motion.div>
          <div className="min-w-0">
            <p className="text-sm font-black uppercase italic text-neo-text truncate">9 Live Chat Games</p>
            <p className="text-[11px] text-neo-text-dim truncate">Drop an instant duel in any chat</p>
          </div>
        </div>
        <motion.button
          type="button"
          disabled={!effectiveTarget || Boolean(launching)}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.92, rotate: -6 }}
          onClick={launchSurpriseGame}
          className="px-3 py-2 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-rose-500/30 disabled:opacity-40 flex-shrink-0 transition-colors"
          title="Send a random game challenge"
        >
          <Shuffle size={12} />
          <span>Surprise</span>
        </motion.button>
      </motion.div>

      {/* Target Avatar Chip Carousel */}
      {chats.length > 0 && (
        <div className="space-y-2">
          <div className="px-1 flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-neo-text-dim">
              Challenge Opponent
            </span>
            <span className="text-[10px] font-bold text-rose-400 truncate max-w-[160px]">
              {effectiveTarget?.isGroup
                ? effectiveTarget.groupName
                : (effectiveTarget?.otherParticipant?.username || effectiveTarget?.otherParticipant?.phone || '')}
            </span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            {chats.map((c) => {
              const selected = effectiveTarget?._id === c._id;
              const label = c.isGroup
                ? c.groupName
                : (c.otherParticipant?.username || c.otherParticipant?.phone || 'Friend');
              const avatarSrc = c.isGroup
                ? (c.groupAvatar || `https://api.dicebear.com/7.x/bottts/svg?seed=${c.groupSeed || c._id}`)
                : (c.otherParticipant?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${c.otherParticipant?.username || 'user'}`);
              return (
                <motion.button
                  key={c._id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setTargetChatId(c._id)}
                  className={`relative px-2.5 py-1.5 rounded-2xl border flex items-center gap-2 flex-shrink-0 transition-colors ${
                    selected
                      ? 'bg-rose-500/20 border-rose-400 text-neo-text shadow-md shadow-rose-500/15'
                      : 'bg-neo-bg/60 border-neo-border text-neo-text-dim hover:border-rose-400/50 hover:text-neo-text'
                  }`}
                >
                  <img
                    src={avatarSrc}
                    alt=""
                    className={`w-6 h-6 rounded-full object-cover border ${
                      selected ? 'border-rose-400' : 'border-neo-border'
                    }`}
                  />
                  <span className="text-[11px] font-bold max-w-[96px] truncate">{label}</span>
                  {selected && (
                    <motion.span
                      layoutId="arcadeTargetCheck"
                      transition={{ type: 'spring', stiffness: 450, damping: 28 }}
                      className="w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center flex-shrink-0"
                    >
                      <Check size={10} />
                    </motion.span>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2-Column Bento Arcade Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        {ARCADE_GAMES.map((c, idx) => {
          const cfg = iconCfg[c.id] || {
            icon: Gamepad2,
            color: 'text-neo-primary',
            iconBg: 'bg-neo-surface border-neo-border',
            cardBg: 'bg-neo-bg/70 border-neo-border hover:border-neo-primary/60',
            badgeCls: 'bg-neo-surface/80 text-neo-text-dim border-neo-border/60'
          };
          const Icon = cfg.icon;
          const isLaunching = launching === c.id;
          return (
            <motion.button
              key={c.id}
              type="button"
              initial={{ opacity: 0, y: 14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                type: 'spring',
                stiffness: 380,
                damping: 26,
                delay: idx * 0.035
              }}
              whileHover={{ y: -4, scale: 1.03 }}
              whileTap={{ scale: 0.95 }}
              disabled={!effectiveTarget || isLaunching}
              onClick={() => sendArcadeGame(c.id)}
              className={`relative overflow-hidden p-3.5 rounded-3xl border text-left flex flex-col justify-between gap-3 transition-all disabled:opacity-40 group shadow-sm hover:shadow-xl ${cfg.cardBg}`}
            >
              <div className="flex items-center justify-between w-full">
                <motion.div
                  animate={isLaunching ? { rotate: 360, scale: 1.15 } : { rotate: 0, scale: 1 }}
                  transition={{ duration: 0.45 }}
                  className={`w-9 h-9 rounded-2xl border flex items-center justify-center group-hover:scale-110 transition-transform ${cfg.iconBg}`}
                >
                  <Icon size={18} className={cfg.color} />
                </motion.div>
                <span className={`px-2 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-wider ${cfg.badgeCls}`}>
                  {c.badge}
                </span>
              </div>
              <div>
                <p className="text-xs font-black text-neo-text truncate">{c.title}</p>
                <p className="text-[10px] text-neo-text-dim truncate mt-0.5">{c.desc}</p>
              </div>
            </motion.button>
          );
        })}
      </div>

      {chats.length === 0 && (
        <p className="text-center text-xs text-neo-text-dim py-4">
          Start a conversation first to challenge a friend!
        </p>
      )}
    </div>
  );
};
