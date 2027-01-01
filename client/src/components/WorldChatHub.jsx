import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  ShieldAlert,
  Ban,
  Send,
  Image as ImageIcon,
  X,
  Flag,
  EyeOff,
  Trash2,
  Info,
  Lock,
  Globe,
  PhoneOff,
  MessageCircle,
  Unlock,
  Shield,
  Clock
} from 'lucide-react';
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where
} from 'firebase/firestore';
import { db } from '../firebase';
import { useChat } from '../context/ChatContext';
import { getVerificationBadge, hasBlueId } from '../utils/chatActions';
import VerificationBadge from './VerificationBadge';
import { uploadImageWithFallback } from '../utils/mediaUpload';
import {
  ADMIN_MOD_ID,
  WORLD_CHAT_CONVERSATION_ID,
  WORLD_CHAT_MAX_WARNINGS,
  WORLD_CHAT_RETENTION_DAYS,
  WORLD_CHAT_RETENTION_MS,
  WORLD_CHAT_SAFETY_PROTOCOLS,
  detectMobileNumber,
  evaluateWorldTextLocal,
  isModerator606,
  maskNumbersForDisplay,
  moderateWorldImage,
  moderateWorldText
} from '../utils/worldModeration';

const getMessageCreatedAtMs = (data) => {
  if (!data) return 0;
  if (typeof data.createdAtMs === 'number' && data.createdAtMs > 0) {
    return data.createdAtMs;
  }
  const ts = data.createdAt;
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.toDate === 'function') return ts.toDate().getTime();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  const parsed = new Date(ts).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
};

const formatTime = (ts) => {
  if (!ts) return '';
  const d = typeof ts.toDate === 'function' ? ts.toDate() : ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
  if (!d || Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

/**
 * Global Public World Chat Room with real-time multilingual AI moderation,
 * bad-photo scanning, strict mobile-number blocking/hiding, and 2-warning -> ban enforcement.
 */
const WorldChatHub = ({ onSwitchToChat }) => {
  const {
    user,
    chats = [],
    setSelectedChat,
    bannedWorldUserIds = new Set(),
    bannedWorldUsers = [],
    mod606User,
    acceptWorldChatRules,
    issueWorldChatViolation,
    unblockWorldChatUser
  } = useChat();

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [sending, setSending] = useState(false);
  const [scanningImg, setScanningImg] = useState(false);
  const [alertBanner, setAlertBanner] = useState(null); // { type: 'warn' | 'ban' | 'block', title, message }
  const [showSafetyModal, setShowSafetyModal] = useState(false);
  const [showAdmin606Modal, setShowAdmin606Modal] = useState(false);
  const [openingAppeal, setOpeningAppeal] = useState(false);
  const [unblockingUid, setUnblockingUid] = useState('');
  const [hiddenSenders, setHiddenSenders] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('cosmify_world_hidden') || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch {
      return [];
    }
  });
  const [reportedIds, setReportedIds] = useState(() => new Set());
  const [nowMs, setNowMs] = useState(() => Date.now());

  const bottomRef = useRef(null);
  const imageInputRef = useRef(null);
  const lastSentAtRef = useRef(0);
  const lastSentTextRef = useRef('');
  const deletedBadIdsRef = useRef(new Set());

  const warnings = Number(user?.worldChatWarnings || 0);
  const isAdmin606 = isModerator606(user);
  const isBanned = Boolean(user?.worldChatBanned) && !isAdmin606 && bannedWorldUserIds.has(user?._id);
  const rulesAccepted = Boolean(user?.worldChatRulesAccepted);
  const warningLog = useMemo(
    () => (Array.isArray(user?.worldChatWarningLog) ? user.worldChatWarningLog : []),
    [user?.worldChatWarningLog]
  );

  const livePhoneCheck = useMemo(() => detectMobileNumber(text), [text]);

  // Real-time stream + AI Sentinel that deletes unsafe or >3-day-old messages immediately
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!user?._id || !db) return;

    const q = query(
      collection(db, 'messages'),
      where('conversationId', '==', WORLD_CHAT_CONVERSATION_ID),
      orderBy('createdAt', 'asc')
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const clean = [];
        const cutoffMs = Date.now() - WORLD_CHAT_RETENTION_MS;

        snap.docs.forEach((docSnap) => {
          const data = docSnap.data() || {};
          const msgId = docSnap.id;
          const msgCreatedAtMs = getMessageCreatedAtMs(data);
          const isExpired = msgCreatedAtMs > 0 && msgCreatedAtMs < cutoffMs;

          const textEval = evaluateWorldTextLocal(data.text || '');
          const nameEval = evaluateWorldTextLocal(data.senderName || '');
          const isFromBannedUser = bannedWorldUserIds.has(data.senderId);
          const tooManyReports = Array.isArray(data.reportedBy) && data.reportedBy.length >= 2;

          if (isExpired || !textEval.safe || !nameEval.safe || isFromBannedUser || tooManyReports) {
            if (!deletedBadIdsRef.current.has(msgId)) {
              deletedBadIdsRef.current.add(msgId);
              deleteDoc(doc(db, 'messages', msgId)).catch(() => {});
            }
            return;
          }

          clean.push({
            _id: msgId,
            ...data,
            msgCreatedAtMs,
            senderName: maskNumbersForDisplay(data.senderName || 'Cosmify User'),
            text: maskNumbersForDisplay(data.text || '')
          });
        });

        setMessages(clean);
      },
      (err) => {
        console.error('World Chat listener error:', err);
      }
    );

    return () => unsub();
  }, [user?._id, bannedWorldUserIds]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const showTimedAlert = (payload) => {
    setAlertBanner(payload);
  };

  const triggerViolation = async (reason, category, preview = '') => {
    const res = await issueWorldChatViolation(reason, category, preview);
    if (res.banned) {
      showTimedAlert({
        type: 'ban',
        title: '🚫 Cosmify ID Banned from World Chat',
        message: `You exceeded ${WORLD_CHAT_MAX_WARNINGS} warnings (${reason}). Only ID ${ADMIN_MOD_ID} can unblock you.`
      });
    } else {
      showTimedAlert({
        type: 'warn',
        title: `⚠️ Warning ${res.warnings} of ${WORLD_CHAT_MAX_WARNINGS}${res.warnings === WORLD_CHAT_MAX_WARNINGS ? ' (Final Warning!)' : ''}`,
        message: `${reason} Your Cosmify ID will be banned after ${WORLD_CHAT_MAX_WARNINGS} warnings.`
      });
    }
  };

  const handleOpenAppeal606 = async () => {
    if (!user?._id || !db || openingAppeal) return;
    setOpeningAppeal(true);
    try {
      let target606 = mod606User;
      if (!target606?._id) {
        const snap1 = await getDocs(query(collection(db, 'users'), where('phone', '==', ADMIN_MOD_ID)));
        if (!snap1.empty) {
          const d = snap1.docs[0];
          target606 = { _id: d.id, ...d.data() };
        }
      }
      if (!target606?._id) {
        showTimedAlert({
          type: 'block',
          title: `ID ${ADMIN_MOD_ID} Not Found`,
          message: `Could not locate moderator ID ${ADMIN_MOD_ID}. Search "${ADMIN_MOD_ID}" in Find People.`
        });
        return;
      }

      const existing = chats.find((c) => !c.isGroup && c.participantIds?.includes(target606._id));
      if (existing) {
        setSelectedChat(existing);
        onSwitchToChat?.();
        return;
      }

      const q = query(collection(db, 'conversations'), where('participantIds', 'array-contains', user._id));
      const snap = await getDocs(q);
      let foundChat = null;
      snap.forEach((d) => {
        const data = d.data();
        if (!data.isGroup && data.participantIds?.includes(target606._id)) {
          foundChat = { _id: d.id, ...data, otherParticipant: target606 };
        }
      });

      if (foundChat) {
        setSelectedChat(foundChat);
      } else {
        const newChat = {
          isGroup: false,
          participantIds: [user._id, target606._id],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          unreadCounts: { [user._id]: 0, [target606._id]: 0 },
          lastMessage: {
            text: `Unblock Request for World Chat`,
            senderId: 'system',
            createdAt: serverTimestamp()
          }
        };
        const docRef = await addDoc(collection(db, 'conversations'), newChat);
        setSelectedChat({ _id: docRef.id, ...newChat, otherParticipant: target606 });
      }
      onSwitchToChat?.();
    } catch (err) {
      console.error('Failed to open chat with 606:', err);
      showTimedAlert({
        type: 'block',
        title: 'Could Not Open Appeal Chat',
        message: `Please search ID "${ADMIN_MOD_ID}" in Find People and send your screenshot.`
      });
    } finally {
      setOpeningAppeal(false);
    }
  };

  const handleAdmin606Unblock = async (targetUid) => {
    if (!isAdmin606 || !targetUid) return;
    setUnblockingUid(targetUid);
    try {
      await unblockWorldChatUser(targetUid);
      showTimedAlert({
        type: 'block',
        title: 'User Unblocked by 606',
        message: 'Permission granted. That Cosmify ID can now rejoin World Chat.'
      });
    } catch (err) {
      showTimedAlert({
        type: 'block',
        title: 'Unblock Failed',
        message: err?.message || 'Only ID 606 can grant unblock permission.'
      });
    } finally {
      setUnblockingUid('');
    }
  };

  const handlePickImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isBanned) return;

    if (!file.type.startsWith('image/')) {
      showTimedAlert({
        type: 'block',
        title: 'Invalid File',
        message: 'Only safe JPG, PNG, or WebP images are allowed in World Chat.'
      });
      return;
    }

    setScanningImg(true);
    setAlertBanner(null);
    try {
      const check = await moderateWorldImage(file);
      if (!check.safe) {
        setImageFile(null);
        setImagePreview('');
        await triggerViolation(check.reason, check.violationType || 'bad_photo', `[Photo: ${file.name || 'image'}]`);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => setImagePreview(String(reader.result || ''));
      reader.readAsDataURL(file);
      setImageFile(file);
    } finally {
      setScanningImg(false);
    }
  };

  const clearPendingImage = () => {
    setImageFile(null);
    setImagePreview('');
  };

  const handleSend = async (e) => {
    e?.preventDefault?.();
    if (!user?._id || isBanned || !rulesAccepted || sending || scanningImg) return;

    const trimmed = text.trim();
    if (!trimmed && !imageFile) return;

    const now = Date.now();
    if (now - lastSentAtRef.current < 2000) {
      showTimedAlert({
        type: 'block',
        title: 'Anti-Spam Cooldown',
        message: 'Please wait 2 seconds between messages in World Chat.'
      });
      return;
    }

    if (trimmed && trimmed === lastSentTextRef.current && now - lastSentAtRef.current < 8000) {
      showTimedAlert({
        type: 'block',
        title: 'Duplicate Message Blocked',
        message: 'Please avoid repeating identical messages.'
      });
      return;
    }

    setSending(true);
    setAlertBanner(null);

    try {
      if (trimmed) {
        const aiResult = await moderateWorldText(trimmed);
        if (!aiResult.safe) {
          setText('');
          if (aiResult.countsTowardBan) {
            await triggerViolation(aiResult.reason, aiResult.violationType || 'bad_word', trimmed);
          } else {
            showTimedAlert({
              type: 'block',
              title: '📵 Blocked by World Chat Privacy Shield',
              message: aiResult.reason
            });
          }
          return;
        }
      }

      let imageUrl = '';
      if (imageFile) {
        const imgRecheck = await moderateWorldImage(imageFile);
        if (!imgRecheck.safe) {
          clearPendingImage();
          await triggerViolation(imgRecheck.reason, imgRecheck.violationType || 'bad_photo', `[Photo: ${imageFile.name || 'image'}]`);
          return;
        }
        imageUrl = await uploadImageWithFallback(
          imageFile,
          `world_chat/${user._id}_${Date.now()}.jpg`
        );
      }

      const safeSenderName = maskNumbersForDisplay(user.username || 'Cosmify User');
      await addDoc(collection(db, 'messages'), {
        conversationId: WORLD_CHAT_CONVERSATION_ID,
        senderId: user._id,
        senderName: safeSenderName,
        senderAvatar: user.avatar || '',
        senderBlueVerified: hasBlueId(user),
        senderBadge: getVerificationBadge(user),
        text: trimmed,
        ...(imageUrl ? { imageUrl } : {}),
        aiModerated: true,
        reportedBy: [],
        createdAtMs: Date.now(),
        createdAt: serverTimestamp()
      });

      lastSentAtRef.current = Date.now();
      lastSentTextRef.current = trimmed;
      setText('');
      clearPendingImage();
    } catch (err) {
      console.error('World Chat send error:', err);
      showTimedAlert({
        type: 'block',
        title: 'Send Failed',
        message: 'Could not deliver message. Check connection and try again.'
      });
    } finally {
      setSending(false);
    }
  };

  const handleReportMessage = async (msg) => {
    if (!msg?._id || !user?._id || msg.senderId === user._id) return;
    setReportedIds((prev) => new Set(prev).add(msg._id));
    try {
      const nextCount = (msg.reportedBy?.length || 0) + 1;
      await updateDoc(doc(db, 'messages', msg._id), {
        reportedBy: arrayUnion(user._id)
      });
      if (nextCount >= 2) {
        await deleteDoc(doc(db, 'messages', msg._id));
      }
      showTimedAlert({
        type: 'block',
        title: 'Message Reported & Hidden',
        message: 'AI Shield & community moderation removed this message from your view.'
      });
    } catch {
      // Hidden locally even if document was already deleted
    }
  };

  const handleHideSender = (senderId) => {
    if (!senderId || senderId === user?._id) return;
    setHiddenSenders((prev) => {
      const next = prev.includes(senderId) ? prev : [...prev, senderId];
      try {
        localStorage.setItem('cosmify_world_hidden', JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const handleDeleteOwnMessage = async (msgId) => {
    if (!msgId) return;
    try {
      await deleteDoc(doc(db, 'messages', msgId));
    } catch (err) {
      console.error('Delete own World Chat message failed:', err);
    }
  };

  const visibleMessages = useMemo(
    () => {
      const cutoffMs = nowMs - WORLD_CHAT_RETENTION_MS;
      return messages.filter((m) => {
        if (m.msgCreatedAtMs > 0 && m.msgCreatedAtMs < cutoffMs) return false;
        return (
          !hiddenSenders.includes(m.senderId) &&
          !reportedIds.has(m._id) &&
          !(Array.isArray(m.reportedBy) && m.reportedBy.includes(user?._id))
        );
      });
    },
    [messages, hiddenSenders, reportedIds, user?._id, nowMs]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col relative">
      {/* AI Shield & Warning Status Strip */}
      <div className="px-3.5 py-2.5 border-b border-neo-border bg-neo-bg/65 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[9px] font-black uppercase tracking-wider truncate">
            <ShieldCheck size={12} className="flex-shrink-0" />
            <span className="truncate">AI Shield · All Languages</span>
          </span>
          <span
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-sky-500/15 border border-sky-400/35 text-sky-300 text-[9px] font-black uppercase tracking-wider"
            title="All mobile numbers and Cosmify IDs are hidden and blocked"
          >
            <PhoneOff size={11} /> No Numbers
          </span>
          <span
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[9px] font-black uppercase tracking-wider"
            title={`World Chat messages stay for ${WORLD_CHAT_RETENTION_DAYS} days`}
          >
            <Clock size={11} /> {WORLD_CHAT_RETENTION_DAYS}d History
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {isAdmin606 && (
            <button
              type="button"
              onClick={() => setShowAdmin606Modal(true)}
              className="px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider inline-flex items-center gap-1 shadow"
              title="Only ID 606 can unblock blocked World Chat users"
            >
              <Shield size={11} /> 606 Admin ({bannedWorldUsers.length})
            </button>
          )}
          <span
            className={`px-2 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border ${
              isBanned
                ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                : warnings >= WORLD_CHAT_MAX_WARNINGS
                  ? 'bg-rose-500/15 border-rose-400/45 text-rose-300'
                  : warnings === 1
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-neo-surface border-neo-border text-neo-text-dim'
            }`}
          >
            {isBanned ? 'Blocked' : `Warn ${warnings}/${WORLD_CHAT_MAX_WARNINGS}`}
          </span>
          <button
            type="button"
            onClick={() => setShowSafetyModal(true)}
            className="p-1.5 rounded-full bg-neo-surface border border-neo-border hover:border-neo-primary text-neo-text-dim hover:text-neo-primary transition-colors"
            title="World Chat Safety Protocols"
          >
            <Info size={13} />
          </button>
        </div>
      </div>

      {/* Active Violation / Safety Alert Banner */}
      <AnimatePresence>
        {alertBanner && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`mx-3 mt-2.5 p-3 rounded-2xl border flex items-start justify-between gap-2 flex-shrink-0 ${
              alertBanner.type === 'ban'
                ? 'bg-rose-500/20 border-rose-500/60 text-rose-100'
                : alertBanner.type === 'warn'
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-100'
                  : 'bg-rose-500/15 border-rose-400/45 text-rose-200'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <ShieldAlert size={16} className="mt-0.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-wide">{alertBanner.title}</p>
                <p className="text-[11px] opacity-90 leading-snug">{alertBanner.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAlertBanner(null)}
              className="p-1 rounded-full hover:bg-black/20 flex-shrink-0"
            >
              <X size={13} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Area: Rules Gate OR Live World Chat Feed */}
      {!rulesAccepted && !isBanned ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col justify-center custom-scrollbar">
          <div className="p-4 rounded-3xl bg-neo-surface/90 border border-neo-border space-y-3.5 shadow-xl">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300 flex-shrink-0">
                <Globe size={20} />
              </div>
              <div>
                <h4 className="text-sm font-black uppercase tracking-tight text-neo-text">
                  World Chat Safety Protocol
                </h4>
                <p className="text-[10px] text-neo-text-dim">
                  AI-monitored public room · Privacy protected
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {WORLD_CHAT_SAFETY_PROTOCOLS.map((rule) => (
                <div
                  key={rule.title}
                  className="p-2.5 rounded-2xl bg-neo-bg/75 border border-neo-border/80 space-y-0.5"
                >
                  <p className="text-[11px] font-black text-neo-primary">{rule.title}</p>
                  <p className="text-[10px] text-neo-text-dim leading-snug">{rule.desc}</p>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={acceptWorldChatRules}
              className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black uppercase tracking-widest shadow-lg transition-colors"
            >
              I Agree &amp; Enter World Chat
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Messages Stream */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
            {visibleMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 gap-2 opacity-80">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                  <Globe size={22} />
                </div>
                <p className="text-xs font-black text-neo-text uppercase tracking-wider">
                  Welcome to World Chat
                </p>
                <p className="text-[11px] text-neo-text-dim max-w-[230px]">
                  Say hello to everyone! All numbers are hidden and AI Shield protects every language.
                </p>
              </div>
            ) : (
              visibleMessages.map((msg) => {
                const isOwn = msg.senderId === user?._id;
                return (
                  <div
                    key={msg._id}
                    className={`group flex items-start gap-2 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <img
                      src={
                        msg.senderAvatar ||
                        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(msg.senderName || 'user')}`
                      }
                      alt=""
                      className="w-7 h-7 rounded-full object-cover border border-neo-border flex-shrink-0 mt-0.5"
                    />

                    <div className={`max-w-[78%] flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
                      <div className="flex items-center gap-1 px-1 mb-0.5">
                        <span className="text-[10px] font-bold text-neo-text-dim truncate max-w-[140px]">
                          {isOwn ? 'You' : msg.senderName}
                        </span>
                        <VerificationBadge
                          user={{ _id: msg.senderId }}
                          badgeType={msg.senderBadge || (msg.senderBlueVerified ? 'blue' : '')}
                          size={10}
                        />
                        <span className="text-[9px] text-neo-text-dim/70">
                          {formatTime(msg.createdAt)}
                        </span>
                      </div>

                      <div
                        className={`relative rounded-2xl px-3 py-2 text-xs leading-relaxed shadow-sm border ${
                          isOwn
                            ? 'rounded-tr-sm border-white/10'
                            : 'rounded-tl-sm border-neo-border/80'
                        }`}
                        style={{
                          background: isOwn ? 'var(--color-neo-msg-own)' : 'var(--color-neo-msg-other)',
                          color: 'var(--color-neo-text)'
                        }}
                      >
                        {msg.imageUrl && (
                          <img
                            src={msg.imageUrl}
                            alt="Shared attachment"
                            className="rounded-xl max-h-48 w-full object-cover mb-1.5 border border-white/10"
                          />
                        )}
                        {msg.text && (
                          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                        )}
                      </div>

                      {/* Quick Safety Controls (Delete own / Report or Hide other) */}
                      <div className="flex items-center gap-2 px-1 mt-0.5 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        {isOwn ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteOwnMessage(msg._id)}
                            className="text-[9px] text-neo-text-dim hover:text-rose-400 inline-flex items-center gap-0.5"
                            title="Delete message"
                          >
                            <Trash2 size={10} /> Delete
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReportMessage(msg)}
                              className="text-[9px] text-neo-text-dim hover:text-amber-400 inline-flex items-center gap-0.5"
                              title="Report unsafe message"
                            >
                              <Flag size={10} /> Report
                            </button>
                            <button
                              type="button"
                              onClick={() => handleHideSender(msg.senderId)}
                              className="text-[9px] text-neo-text-dim hover:text-rose-400 inline-flex items-center gap-0.5"
                              title="Hide all messages from this user"
                            >
                              <EyeOff size={10} /> Hide
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Composer or Banned Lockout with 606 Appeal Flow */}
          {isBanned ? (
            <div className="p-3.5 border-t border-rose-500/40 bg-rose-500/15 space-y-2.5 flex-shrink-0">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-rose-500 text-white flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Ban size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black uppercase tracking-wider text-rose-200 flex items-center gap-1">
                    <Lock size={12} /> Blocked from World Chat
                  </p>
                  <p className="text-[11px] text-rose-100/90 leading-snug mt-0.5">
                    Only <span className="font-black text-amber-300">ID {ADMIN_MOD_ID}</span> can unblock your account.
                    Take a screenshot of what you messaged below and send it to <span className="font-black text-amber-300">ID {ADMIN_MOD_ID}</span> to request permission.
                  </p>
                </div>
              </div>

              {warningLog.length > 0 && (
                <div className="p-2.5 rounded-2xl bg-black/45 border border-rose-500/35 space-y-1.5 max-h-28 overflow-y-auto custom-scrollbar">
                  <p className="text-[9px] font-black uppercase tracking-wider text-amber-300">
                    📸 Screenshot This · Flagged Messages ({warningLog.length})
                  </p>
                  {warningLog.map((entry, idx) => (
                    <div key={`${entry.atMs || idx}`} className="text-[10px] text-rose-100/90 border-l-2 border-rose-400 pl-2">
                      <p className="font-bold">
                        #{idx + 1}: {entry.preview ? `"${maskNumbersForDisplay(entry.preview)}"` : entry.category}
                      </p>
                      <p className="text-[9px] text-rose-200/75">{entry.reason}</p>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={openingAppeal}
                onClick={handleOpenAppeal606}
                className="w-full py-2.5 px-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg transition-colors disabled:opacity-60"
              >
                <MessageCircle size={14} />
                <span>{openingAppeal ? 'Opening Chat with 606...' : `Message ID ${ADMIN_MOD_ID} with Screenshot`}</span>
              </button>
            </div>
          ) : (
            <div className="p-2.5 border-t border-neo-border bg-neo-bg/65 space-y-2 flex-shrink-0">
              {livePhoneCheck.detected && (
                <p className="text-[10px] font-bold text-rose-400 px-2 flex items-center gap-1">
                  <PhoneOff size={11} /> Mobile numbers cannot be sent in World Chat.
                </p>
              )}

              {imagePreview && (
                <div className="relative inline-flex items-center gap-2 p-1.5 rounded-2xl bg-neo-surface border border-neo-border">
                  <img src={imagePreview} alt="Preview" className="w-12 h-12 rounded-xl object-cover" />
                  <span className="text-[10px] font-bold text-emerald-300 pr-2">
                    AI Verified Safe
                  </span>
                  <button
                    type="button"
                    onClick={clearPendingImage}
                    className="p-1 rounded-full bg-rose-500 text-white"
                    title="Remove photo"
                  >
                    <X size={11} />
                  </button>
                </div>
              )}

              <form onSubmit={handleSend} className="flex items-center gap-1.5">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handlePickImage}
                />
                <button
                  type="button"
                  disabled={scanningImg || sending}
                  onClick={() => imageInputRef.current?.click()}
                  className="p-2.5 rounded-2xl bg-neo-surface border border-neo-border hover:border-neo-primary text-neo-text-dim hover:text-neo-primary transition-colors flex-shrink-0 disabled:opacity-50"
                  title="Send AI-checked photo"
                >
                  <ImageIcon size={17} />
                </button>
                <input
                  type="text"
                  maxLength={400}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={scanningImg ? 'AI scanning photo...' : 'Message World Chat (no numbers/abuse)...'}
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-2xl bg-neo-surface border border-neo-border text-xs text-neo-text placeholder:text-neo-text-dim focus:outline-none focus:border-neo-primary"
                />
                <button
                  type="submit"
                  disabled={sending || scanningImg || (!text.trim() && !imageFile)}
                  className="p-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex-shrink-0 disabled:opacity-45 transition-colors shadow"
                  title="Send to World Chat"
                >
                  <Send size={17} />
                </button>
              </form>
            </div>
          )}
        </>
      )}

      {/* Safety Protocols Reference Modal */}
      <AnimatePresence>
        {showSafetyModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowSafetyModal(false)}
            className="absolute inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl bg-neo-surface border border-neo-border p-4 space-y-3 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-neo-text flex items-center gap-1.5">
                  <ShieldCheck size={15} className="text-emerald-400" /> World Chat Safety Rules
                </h4>
                <button
                  type="button"
                  onClick={() => setShowSafetyModal(false)}
                  className="p-1 rounded-full text-neo-text-dim hover:text-neo-text"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="space-y-2">
                {WORLD_CHAT_SAFETY_PROTOCOLS.map((rule) => (
                  <div key={rule.title} className="p-2.5 rounded-2xl bg-neo-bg/75 border border-neo-border">
                    <p className="text-[11px] font-bold text-neo-primary">{rule.title}</p>
                    <p className="text-[10px] text-neo-text-dim">{rule.desc}</p>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setShowSafetyModal(false)}
                className="w-full py-2.5 rounded-2xl bg-neo-primary text-black text-[11px] font-black uppercase tracking-widest"
              >
                Got It
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ID 606 Exclusive Unblock Control Modal */}
      <AnimatePresence>
        {isAdmin606 && showAdmin606Modal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowAdmin606Modal(false)}
            className="absolute inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm max-h-[82vh] flex flex-col rounded-3xl bg-neo-surface border border-amber-400/50 p-4 space-y-3 shadow-2xl"
            >
              <div className="flex items-center justify-between flex-shrink-0">
                <h4 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <Shield size={15} /> ID {ADMIN_MOD_ID} Unblock Permission
                </h4>
                <button
                  type="button"
                  onClick={() => setShowAdmin606Modal(false)}
                  className="p-1 rounded-full text-neo-text-dim hover:text-neo-text"
                >
                  <X size={15} />
                </button>
              </div>

              <p className="text-[10px] text-neo-text-dim flex-shrink-0">
                Only ID {ADMIN_MOD_ID} can review screenshot appeals and allow blocked users back into World Chat.
              </p>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 custom-scrollbar">
                {bannedWorldUsers.length === 0 ? (
                  <p className="text-center py-6 text-xs text-neo-text-dim">
                    No users are currently blocked from World Chat.
                  </p>
                ) : (
                  bannedWorldUsers.map((bu) => (
                    <div
                      key={bu._id}
                      className="p-3 rounded-2xl bg-neo-bg/80 border border-neo-border space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={bu.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${bu.username}`}
                            alt=""
                            className="w-8 h-8 rounded-full object-cover border border-neo-border flex-shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-neo-text truncate">
                              {maskNumbersForDisplay(bu.username)}
                            </p>
                            <p className="text-[10px] text-rose-400 truncate">
                              {bu.warnings} warnings · {bu.banReason}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={unblockingUid === bu._id}
                          onClick={() => handleAdmin606Unblock(bu._id)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1 flex-shrink-0 disabled:opacity-50"
                        >
                          <Unlock size={11} />
                          <span>{unblockingUid === bu._id ? '...' : 'Allow'}</span>
                        </button>
                      </div>

                      {bu.warningLog?.length > 0 && (
                        <div className="text-[10px] text-neo-text-dim bg-black/25 rounded-xl p-2 space-y-1">
                          {bu.warningLog.slice(-2).map((w, idx) => (
                            <p key={idx} className="truncate">
                              • {w.preview ? `"${maskNumbersForDisplay(w.preview)}"` : w.reason}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default WorldChatHub;
