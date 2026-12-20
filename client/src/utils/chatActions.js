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
