import {
  arrayRemove,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { db } from '../firebase';

export const BLOCK_MESSAGE_LIMIT = 3;

/**
 * Normalizes Blue ID verification status from Firestore user fields (`blueIdStatus` and `isPremium`).
 * Supports manual backend edits like "approved"/"agree" or "rejected"/"disagree" or toggling `isPremium`.
 */
export const getBlueIdStatus = (u) => {
  if (!u) return 'none';
  const raw = String(u.blueIdStatus || '').trim().toLowerCase();
  if (['approved', 'agreed', 'agree', 'verified', 'accepted', 'true'].includes(raw)) {
    return 'approved';
  }
  if (['rejected', 'disagreed', 'disagree', 'denied', 'declined', 'false'].includes(raw)) {
    return 'rejected';
  }
  if (u.isPremium === true) {
    return 'approved';
  }
  if (raw === 'pending') {
    return 'pending';
  }
  return 'none';
};

export const VERIFICATION_BADGES = {
  blue: {
    type: 'blue',
    label: 'Verified User',
    shortLabel: 'Blue',
    description: 'Blue Verification (Users)',
    iconClass: 'text-blue-500 fill-blue-500/10',
    pillClass: 'bg-blue-500/10 border-blue-500/25 text-blue-500'
  },
  red: {
    type: 'red',
    label: 'Celebrity / VIP',
    shortLabel: 'Red',
    description: 'Red Verification (Celebs & Popular)',
    iconClass: 'text-rose-500 fill-rose-500/15',
    pillClass: 'bg-rose-500/10 border-rose-500/30 text-rose-500'
  },
  green: {
    type: 'green',
    label: 'Special Person',
    shortLabel: 'Green',
    description: 'Green Verification (Special Persons)',
    iconClass: 'text-emerald-400 fill-emerald-400/15',
    pillClass: 'bg-emerald-500/10 border-emerald-400/30 text-emerald-400'
  }
};

export const getVerificationBadge = (u) => {
  if (!u) return 'none';
  const explicit = String(u.verificationBadge || '').trim().toLowerCase();
  if (explicit === 'blue' || explicit === 'red' || explicit === 'green') {
    return explicit;
  }
  if (explicit === 'none') {
    return 'none';
  }
  return getBlueIdStatus(u) === 'approved' ? 'blue' : 'none';
};

export const getVerificationMeta = (u) => {
  const type = typeof u === 'string' ? u : getVerificationBadge(u);
  return VERIFICATION_BADGES[type] || null;
};

export const hasBlueId = (u) => getVerificationBadge(u) !== 'none';

const formatLocalYmd = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
 * Computes daily chat streak update payload when a user sends a message.
 */
export const buildStreakPatch = (chat, senderId) => {
  if (!chat?._id || !senderId) return {};
  const now = new Date();
  const today = formatLocalYmd(now);
  const yestDate = new Date(now);
  yestDate.setDate(now.getDate() - 1);
  const yesterday = formatLocalYmd(yestDate);

  const prev = chat.streak || {};
  if (prev.lastDate === today) return {};
  const nextCount = prev.lastDate === yesterday ? (prev.count || 0) + 1 : 1;
  return {
    streak: {
      count: nextCount,
      lastDate: today,
      lastSenderId: senderId
    }
  };
};

/**
 * Extracts a clean 11-character YouTube video ID from any YouTube URL or raw ID.
 */
export const parseYouTubeVideoId = (input) => {
  if (!input || typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
  return match?.[1] || '';
};

export const BLOCKED_AVATAR_URL =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#334155"/><circle cx="32" cy="24" r="11" fill="#94a3b8"/><path d="M12 56c2-11 10-17 20-17s18 6 20 17" fill="#94a3b8"/></svg>'
  );

/**
 * Computes two-way block status and 3-message allowance state for a chat.
 */
export const getChatBlockState = (chat, currentUser, otherUserOverride = null) => {
  if (!chat || chat.isGroup || !currentUser?._id) {
    return {
      isBlockedByMe: false,
      isBlockedByOther: false,
      blockedSentCount: 0,
      remainingBlockedMessages: BLOCK_MESSAGE_LIMIT,
      isHardBlockedByOther: false
    };
  }
  const other = otherUserOverride || chat.otherParticipant;
  const isBlockedByMe = Boolean(other?._id && currentUser.blockedUsers?.includes(other._id));
  const isBlockedByOther = Boolean(other?._id && other.blockedUsers?.includes(currentUser._id));
  const blockedSentCount = isBlockedByOther ? (chat.blockMessageCounts?.[currentUser._id] || 0) : 0;
  const remainingBlockedMessages = Math.max(0, BLOCK_MESSAGE_LIMIT - blockedSentCount);
  const isHardBlockedByOther = isBlockedByOther && remainingBlockedMessages <= 0;

  return {
    isBlockedByMe,
    isBlockedByOther,
    blockedSentCount,
    remainingBlockedMessages,
    isHardBlockedByOther
  };
};

/**
 * Toggles blocking a target user ID on the current user's profile document
 * and resets that target user's post-block message counter on the 1-on-1 DM.
 */
export const toggleUserBlock = async (currentUser, targetUserId, conversationId = null) => {
  if (!currentUser?._id || !targetUserId) return false;
  const currentBlocked = Array.isArray(currentUser.blockedUsers) ? currentUser.blockedUsers : [];
  const isBlocked = currentBlocked.includes(targetUserId);
  const nextBlocked = isBlocked
    ? currentBlocked.filter((id) => id !== targetUserId)
    : [...currentBlocked, targetUserId];

  await updateDoc(doc(db, 'users', currentUser._id), {
    blockedUsers: nextBlocked
  });

  // Reset post-block message counter on the DM so any block cycle starts cleanly at 0/3
  try {
    if (conversationId) {
      await updateDoc(doc(db, 'conversations', conversationId), {
        [`blockMessageCounts.${targetUserId}`]: 0
      });
    } else {
      const q = query(
        collection(db, 'conversations'),
        where('participantIds', 'array-contains', currentUser._id)
      );
      const snap = await getDocs(q);
      const dmDoc = snap.docs.find((d) => {
        const data = d.data();
        return !data.isGroup && Array.isArray(data.participantIds) && data.participantIds.includes(targetUserId);
      });
      if (dmDoc) {
        await updateDoc(dmDoc.ref, {
          [`blockMessageCounts.${targetUserId}`]: 0
        });
      }
    }
  } catch (err) {
    console.warn('Could not reset block message count:', err);
  }

  return !isBlocked;
};

/**
 * Toggles a conversation ID inside a user preference array (pinnedChats, mutedChats, archivedChats).
 */
export const toggleChatArrayPreference = async (user, field, chatId, updateSettings) => {
  if (!user?._id || !chatId || !updateSettings) return;
  const existing = Array.isArray(user[field]) ? user[field] : [];
  const next = existing.includes(chatId)
    ? existing.filter((id) => id !== chatId)
    : [...existing, chatId];
  await updateSettings({ [field]: next });
};

/**
 * Clears all messages belonging to a conversation in Firestore 450-op batches.
 */
export const clearConversationMessages = async (conversationId) => {
  if (!conversationId) return;
  const q = query(collection(db, 'messages'), where('conversationId', '==', conversationId));
  const snapshot = await getDocs(q);
  const docs = snapshot.docs;

  for (let i = 0; i < docs.length; i += 450) {
    const batch = writeBatch(db);
    docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
};

/**
 * Deletes a conversation (or leaves a shared group if another member remains and user isn't creator),
 * removes its messages when deleted, and cleans user preference lists and local draft.
 */
export const deleteConversation = async (chat, user, updateSettings) => {
  if (!chat?._id || !user?._id) return;

  const isSharedGroupNonCreator =
    chat.isGroup &&
    chat.createdBy &&
    chat.createdBy !== user._id &&
    (chat.participantIds?.length || 0) > 1;

  if (isSharedGroupNonCreator) {
    await updateDoc(doc(db, 'conversations', chat._id), {
      participantIds: arrayRemove(user._id),
      admins: arrayRemove(user._id),
      lastMessage: {
        text: `${user.username || 'Member'} left the group`,
        senderId: 'system',
        createdAt: serverTimestamp()
      },
      updatedAt: serverTimestamp()
    });
  } else {
    await clearConversationMessages(chat._id);
    await deleteDoc(doc(db, 'conversations', chat._id));
  }

  try {
    localStorage.removeItem(`cosmify_draft_${chat._id}`);
  } catch {
    // Ignore storage access issues
  }

  if (updateSettings) {
    const patch = {};
    ['pinnedChats', 'mutedChats', 'archivedChats'].forEach((field) => {
      if (Array.isArray(user[field]) && user[field].includes(chat._id)) {
        patch[field] = user[field].filter((id) => id !== chat._id);
      }
    });
    if (Object.keys(patch).length > 0) {
      await updateSettings(patch);
    }
  }
};
