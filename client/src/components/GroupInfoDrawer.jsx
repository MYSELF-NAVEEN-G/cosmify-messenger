import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft, RotateCcw, Pencil, Check, Shield, ShieldOff,
  UserMinus, UserPlus, X, Search, Crown, UserX, LogOut, Trash2
} from 'lucide-react';
import { useChat } from '../context/ChatContext';
import { db } from '../firebase';
import {
  doc, updateDoc, getDoc, deleteDoc, collection, query,
  where, getDocs, arrayUnion, arrayRemove, writeBatch, serverTimestamp
} from 'firebase/firestore';
import { uploadImageWithFallback } from '../utils/mediaUpload';
import { hasBlueId } from '../utils/chatActions';
import VerificationBadge from './VerificationBadge';

const GroupInfoDrawer = ({ isOpen, onClose }) => {
  const { selectedChat, user, chats, setSelectedChat } = useChat();
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [groupSeed, setGroupSeed] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [editingDesc, setEditingDesc] = useState(false);
  const [members, setMembers] = useState([]);
  const [saving, setSaving] = useState(false);

  // Add member
  const [addSearch, setAddSearch] = useState('');
  const [addResults, setAddResults] = useState([]);
  const [addSearching, setAddSearching] = useState(false);
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [error, setError] = useState('');
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef();

  const isCreator = selectedChat?.createdBy === user?._id;
  const isAdmin = selectedChat?.admins?.includes(user?._id) || isCreator;
  const groupAvatar =
    selectedChat?.groupAvatar ||
    `https://api.dicebear.com/7.x/bottts/svg?seed=${groupSeed || selectedChat?.groupSeed || 'group'}`;

  const fetchMembers = useCallback(async () => {
    if (!selectedChat?.participantIds?.length) return;
    try {
      const results = await Promise.all(
        selectedChat.participantIds.map(async (uid) => {
          const snap = await getDoc(doc(db, 'users', uid));
          return snap.exists() ? { _id: uid, ...snap.data() } : null;
        })
      );
      setMembers(results.filter(Boolean));
    } catch (e) {
      console.error(e);
    }
  }, [selectedChat?.participantIds]);

  useEffect(() => {
    if (!selectedChat || !isOpen) return;
    setGroupName(selectedChat.groupName || '');
    setGroupDesc(selectedChat.groupDescription || '');
    setGroupSeed(selectedChat.groupSeed || 'group');
    setEditingName(false);
    setEditingDesc(false);
    setError('');
    fetchMembers();
  }, [selectedChat, isOpen, fetchMembers]);

  // Known contacts not yet in group
  const availableContacts = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    const map = new Map();
    chats.forEach(c => {
      if (!c.isGroup && c.otherParticipant?._id && !selectedChat?.participantIds?.includes(c.otherParticipant._id)) {
        map.set(c.otherParticipant._id, c.otherParticipant);
      }
    });
    const list = Array.from(map.values());
    if (!q) return list;
    return list.filter(u => u.username?.toLowerCase().includes(q) || u.phone?.includes(q));
  }, [chats, selectedChat?.participantIds, addSearch]);

  const saveField = async (field, value) => {
    const trimmed = value.trim();
    if (field === 'groupName' && !trimmed) {
      setError('Group name cannot be empty.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const convRef = doc(db, 'conversations', selectedChat._id);
      await updateDoc(convRef, { [field]: trimmed });
      setSelectedChat(prev => ({ ...prev, [field]: trimmed }));
      if (field === 'groupName') setEditingName(false);
      if (field === 'groupDescription') setEditingDesc(false);
    } catch (e) {
      console.error(e);
      setError('Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const changeAvatar = async () => {
    const newSeed = 'group' + Math.random().toString(36).substring(2);
    const newAvatar = `https://api.dicebear.com/7.x/bottts/svg?seed=${newSeed}`;
    setGroupSeed(newSeed);
    try {
      await updateDoc(doc(db, 'conversations', selectedChat._id), { groupAvatar: newAvatar, groupSeed: newSeed });
      setSelectedChat(prev => ({ ...prev, groupAvatar: newAvatar, groupSeed: newSeed }));
    } catch (e) {
      console.error(e);
      setError('Could not update group avatar.');
    }
  };

  const handleIconUpload = async (e) => {
    const file = e.target.files[0];
    if (!file || !selectedChat?._id) return;
    if (!file.type.startsWith('image/')) return setError('Please select an image file.');
    if (file.size > 5 * 1024 * 1024) return setError('Icon must be under 5MB.');

    setIsUploading(true);
    setUploadProgress(0);
    setError('');

    try {
      const downloadURL = await uploadImageWithFallback(
        file,
        `group-icons/${selectedChat._id}/${Date.now()}_${file.name}`,
        (progress) => setUploadProgress(progress)
      );
      await updateDoc(doc(db, 'conversations', selectedChat._id), { groupAvatar: downloadURL, groupSeed: null });
      setSelectedChat(prev => ({ ...prev, groupAvatar: downloadURL, groupSeed: null }));
    } catch (err) {
      console.error("Icon process error:", err);
      setError(err.message || "Failed to upload icon.");
    } finally {
      setIsUploading(false);
    }
    e.target.value = '';
  };

  const promoteAdmin = async (uid) => {
    await updateDoc(doc(db, 'conversations', selectedChat._id), { admins: arrayUnion(uid) });
    setSelectedChat(prev => ({ ...prev, admins: [...(prev.admins || []), uid] }));
  };

  const demoteAdmin = async (uid) => {
    await updateDoc(doc(db, 'conversations', selectedChat._id), { admins: arrayRemove(uid) });
    setSelectedChat(prev => ({ ...prev, admins: (prev.admins || []).filter(id => id !== uid) }));
  };

  const removeMember = async (uid) => {
    if (!isAdmin) return;
    if (uid === selectedChat?.createdBy) { setError("Can't remove group creator."); return; }
    if (!window.confirm('Remove this member from the group?')) return;
    await updateDoc(doc(db, 'conversations', selectedChat._id), {
      participantIds: arrayRemove(uid),
      admins: arrayRemove(uid)
    });
    setSelectedChat(prev => ({ ...prev, participantIds: prev.participantIds.filter(id => id !== uid) }));
    setMembers(prev => prev.filter(m => m._id !== uid));
  };

  const searchToAdd = async (val) => {
    setAddSearch(val);
    const clean = val.replace(/\D/g, '');
    if (clean.length !== 10) {
      setAddResults([]);
      return;
    }
    setAddSearching(true);
    try {
      const usersRef = collection(db, 'users');
      const [snap1, snap2] = await Promise.all([
        getDocs(query(usersRef, where('phone', '==', clean))),
        getDocs(query(usersRef, where('secondaryPhone', '==', clean)))
      ]);
      const combined = [...snap1.docs, ...snap2.docs].map(d => ({ ...d.data(), _id: d.id }));
      const unique = Array.from(new Map(combined.map(u => [u._id, u])).values())
        .filter(u => !selectedChat?.participantIds?.includes(u._id));
      setAddResults(unique);
    } catch (e) {
      console.error(e);
    } finally {
      setAddSearching(false);
    }
  };

  const addMember = async (newUser) => {
    await updateDoc(doc(db, 'conversations', selectedChat._id), {
      participantIds: arrayUnion(newUser._id),
      [`unreadCounts.${newUser._id}`]: 0
    });
    setSelectedChat(prev => ({ ...prev, participantIds: [...prev.participantIds, newUser._id] }));
    setMembers(prev => [...prev, newUser]);
    setAddSearch('');
    setAddResults([]);
    setShowAddPanel(false);
  };

  const handleLeaveGroup = async () => {
    if (!window.confirm(`Leave "${selectedChat?.groupName}"?`)) return;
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
      onClose();
      setSelectedChat(null);
    } catch (e) {
      console.error(e);
      setError('Failed to leave group.');
    }
  };

  const handleDeleteGroup = async () => {
    if (!isCreator) return;
    setDeletingGroup(true);
    try {
      const q = query(collection(db, 'messages'), where('conversationId', '==', selectedChat._id));
      const snap = await getDocs(q);
      for (let i = 0; i < snap.docs.length; i += 450) {
        const batch = writeBatch(db);
        snap.docs.slice(i, i + 450).forEach(d => batch.delete(d.ref));
        await batch.commit();
      }
      await deleteDoc(doc(db, 'conversations', selectedChat._id));
      setConfirmDeleteGroup(false);
      onClose();
      setSelectedChat(null);
    } catch (e) {
      console.error(e);
      setError('Failed to delete group.');
    } finally {
      setDeletingGroup(false);
    }
  };

  const memberRole = (uid) => {
    if (uid === selectedChat?.createdBy) return 'creator';
    if (selectedChat?.admins?.includes(uid)) return 'admin';
    return 'member';
  };

  const candidateUsers = addResults.length > 0 ? addResults : availableContacts;

  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: isOpen ? 0 : '100%' }}
      transition={{ type: 'spring', damping: 25, stiffness: 200 }}
      className="absolute inset-0 z-50 bg-neo-bg flex flex-col shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="h-[84px] bg-neo-surface flex items-center px-6 border-b border-neo-border flex-shrink-0">
        <div className="flex items-center gap-4 w-full">
          <button type="button" onClick={onClose} className="hover:bg-neo-text/10 p-2 rounded-full transition-colors text-neo-text">
            <ArrowLeft size={24} />
          </button>
          <h2 className="text-[20px] font-black uppercase italic tracking-tighter text-neo-text flex-1">Group Info</h2>
          {!isAdmin && <span className="text-[10px] text-neo-text-dim font-bold uppercase tracking-widest bg-neo-bg px-3 py-1 rounded-full border border-neo-border">Member</span>}
          {isAdmin && <span className="text-[10px] text-neo-primary font-bold uppercase tracking-widest bg-neo-primary/10 px-3 py-1 rounded-full border border-neo-primary/30 flex items-center gap-1"><Crown size={10} /> Admin</span>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {/* Avatar */}
        <div className="flex flex-col items-center pt-8 pb-6 border-b border-neo-border px-6">
          <div className="relative group mb-5">
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              accept="image/*"
              onChange={handleIconUpload}
            />
            <div className="w-32 h-32 rounded-full overflow-hidden border-4 border-neo-primary shadow-[0_0_30px_rgba(0,168,132,0.25)] bg-neo-surface relative">
              <img src={groupAvatar} alt="Group" className={`w-full h-full object-cover ${isUploading ? 'opacity-30' : ''}`} />
              {isUploading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <div className="w-8 h-8 border-4 border-neo-primary border-t-transparent rounded-full animate-spin mb-1" />
                  <span className="text-[10px] font-black text-neo-primary uppercase tracking-widest">{uploadProgress}%</span>
                </div>
              )}
            </div>
            {isAdmin && (
              <>
                <div
                  onClick={() => !isUploading && fileInputRef.current.click()}
                  className="absolute inset-0 bg-black/60 rounded-full flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer z-10"
                >
                  <Pencil size={22} className="text-neo-primary mb-1" />
                  <span className="text-[10px] text-white font-bold uppercase tracking-wider">Upload Photo</span>
                </div>
                <button
                  type="button"
                  onClick={changeAvatar}
                  disabled={isUploading}
                  className="absolute bottom-1 right-1 p-2 bg-neo-primary rounded-full text-black shadow-lg hover:scale-110 transition-all z-20 disabled:opacity-50"
                  title="Randomize Avatar"
                >
                  <RotateCcw size={14} />
                </button>
              </>
            )}
          </div>

          {/* Group Name */}
          <div className="w-full max-w-sm space-y-1 mb-4">
            <label className="text-[10px] text-neo-text-dim font-black uppercase tracking-[0.2em]">Group Name</label>
            <div className="flex items-center gap-2 border-b border-neo-border pb-2">
              {editingName && isAdmin ? (
                <input
                  value={groupName}
                  onChange={e => setGroupName(e.target.value)}
                  autoFocus
                  className="flex-1 bg-transparent text-neo-text text-[18px] font-bold outline-none"
                />
              ) : (
                <span className="flex-1 text-[18px] font-bold text-neo-text">{selectedChat?.groupName}</span>
              )}
              {isAdmin && (
                <div className="flex items-center gap-1">
                  {editingName ? (
                    <>
                      <button type="button" disabled={saving} onClick={() => saveField('groupName', groupName)} className="text-neo-primary p-1">
                        <Check size={18} />
                      </button>
                      <button type="button" onClick={() => { setEditingName(false); setGroupName(selectedChat?.groupName || ''); }} className="text-neo-text-dim p-1">
                        <X size={16} />
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setEditingName(true)} className="text-neo-primary p-1">
                      <Pencil size={16} className="opacity-60 hover:opacity-100" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Description */}
          <div className="w-full max-w-sm space-y-1">
            <label className="text-[10px] text-neo-text-dim font-black uppercase tracking-[0.2em]">Description</label>
            <div className="flex items-start gap-2 border-b border-neo-border pb-2">
              {editingDesc && isAdmin ? (
                <textarea
                  value={groupDesc}
                  onChange={e => setGroupDesc(e.target.value)}
                  autoFocus
                  rows={2}
                  className="flex-1 bg-transparent text-neo-text text-[14px] font-light outline-none resize-none"
                />
              ) : (
                <span className="flex-1 text-[14px] font-light text-neo-text-dim min-h-[1.5rem]">
                  {selectedChat?.groupDescription || (isAdmin ? 'Add a description...' : 'No description')}
                </span>
              )}
              {isAdmin && (
                <div className="flex items-center gap-1">
                  {editingDesc ? (
                    <>
                      <button type="button" disabled={saving} onClick={() => saveField('groupDescription', groupDesc)} className="text-neo-primary p-1">
                        <Check size={18} />
                      </button>
                      <button type="button" onClick={() => { setEditingDesc(false); setGroupDesc(selectedChat?.groupDescription || ''); }} className="text-neo-text-dim p-1">
                        <X size={16} />
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setEditingDesc(true)} className="text-neo-primary p-1 mt-0.5">
                      <Pencil size={16} className="opacity-60 hover:opacity-100" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Members */}
        <div className="px-6 pt-6 pb-4 max-w-xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xs font-black uppercase text-neo-primary tracking-[0.2em]">
              Members · {members.length}
            </h3>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAddPanel(!showAddPanel)}
                className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-neo-primary hover:opacity-80 transition-opacity"
              >
                <UserPlus size={14} /> {showAddPanel ? 'Close' : 'Add'}
              </button>
            )}
          </div>

          {/* Add member panel */}
          <AnimatePresence>
            {showAddPanel && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-4 overflow-hidden"
              >
                <div className="flex items-center gap-3 px-4 h-[42px] bg-neo-surface border border-neo-border rounded-full focus-within:border-neo-primary transition-all mb-2">
                  <Search size={14} className="text-neo-text-dim flex-shrink-0" />
                  <input
                    type="text"
                    value={addSearch}
                    onChange={e => searchToAdd(e.target.value)}
                    placeholder="Search name or 10-digit ID to add..."
                    autoFocus
                    className="flex-1 bg-transparent outline-none text-[13px] text-neo-text placeholder:text-neo-text-dim"
                  />
                  {addSearching && <div className="w-4 h-4 border-2 border-neo-primary border-t-transparent rounded-full animate-spin" />}
                </div>
                {candidateUsers.map(u => (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => addMember(u)}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-neo-surface transition-colors text-left"
                  >
                    <img src={u.avatar} alt="" className="w-9 h-9 rounded-full border border-neo-border object-cover" />
                    <div className="flex-1">
                      <p className="text-sm font-bold text-neo-text">{u.username}</p>
                      <p className="text-[10px] text-neo-text-dim font-mono">{u.phone}</p>
                    </div>
                    <span className="text-[10px] font-black text-neo-primary uppercase tracking-widest">Add</span>
                  </button>
                ))}
                {!addSearching && candidateUsers.length === 0 && (
                  <p className="text-center text-xs text-neo-text-dim py-2 italic">
                    {addSearch.replace(/\D/g, '').length === 10 ? 'No user found or already a member' : 'Type a 10-digit Cosmify ID to find new members'}
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Member list */}
          <div className="space-y-2">
            {members.map(m => {
              const role = memberRole(m._id);
              const isSelf = m._id === user._id;
              return (
                <div key={m._id} className="flex items-center gap-3 px-3 py-3 rounded-2xl hover:bg-neo-surface transition-colors group">
                  <div className="relative">
                    <img src={m.avatar} alt="" className="w-11 h-11 rounded-full border-2 border-neo-border object-cover" />
                    {role !== 'member' && (
                      <div className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center ${role === 'creator' ? 'bg-neo-secondary' : 'bg-neo-primary'}`}>
                        <Crown size={8} className="text-black" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-neo-text truncate flex items-center gap-1.5">
                      {m.username}{isSelf && <span className="text-neo-primary"> (You)</span>}
                      {m.isBanned ? (
                        <span className="flex items-center gap-1 bg-red-500/10 px-1.5 py-0.5 rounded border border-red-500/20">
                          <UserX size={10} className="text-red-500" />
                          <span className="text-[8px] font-black text-red-500 uppercase tracking-tighter">Banned</span>
                        </span>
                      ) : hasBlueId(m) && (
                        <VerificationBadge user={m} size={12} />
                      )}
                    </p>
                    <p className={`text-[10px] font-bold uppercase tracking-widest ${
                      role === 'creator' ? 'text-neo-secondary' : role === 'admin' ? 'text-neo-primary' : 'text-neo-text-dim/60'
                    }`}>
                      {role}
                    </p>
                  </div>

                  {/* Admin actions (always visible on mobile, hover-reveal on desktop) */}
                  {isAdmin && !isSelf && (
                    <div className="flex gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                      {role === 'member' && (
                        <button type="button" onClick={() => promoteAdmin(m._id)} title="Make Admin"
                          className="p-1.5 rounded-lg text-neo-primary hover:bg-neo-primary/10 transition-colors">
                          <Shield size={15} />
                        </button>
                      )}
                      {role === 'admin' && selectedChat?.createdBy !== m._id && (
                        <button type="button" onClick={() => demoteAdmin(m._id)} title="Remove Admin"
                          className="p-1.5 rounded-lg text-neo-text-dim hover:bg-neo-surface transition-colors">
                          <ShieldOff size={15} />
                        </button>
                      )}
                      {selectedChat?.createdBy !== m._id && (
                        <button type="button" onClick={() => removeMember(m._id)} title="Remove from group"
                          className="p-1.5 rounded-lg text-neo-pink hover:bg-neo-pink/10 transition-colors">
                          <UserMinus size={15} />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Group Danger / Exit Actions */}
          <div className="mt-8 pt-6 border-t border-neo-border space-y-3 pb-8">
            {!isCreator && (
              <button
                type="button"
                onClick={handleLeaveGroup}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-neo-pink/10 border border-neo-pink/30 text-neo-pink text-xs font-bold uppercase tracking-widest hover:bg-neo-pink/20 transition-colors"
              >
                <LogOut size={15} /> Leave Group
              </button>
            )}
            {isCreator && !confirmDeleteGroup && (
              <button
                type="button"
                onClick={() => setConfirmDeleteGroup(true)}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-neo-pink/10 border border-neo-pink/30 text-neo-pink text-xs font-bold uppercase tracking-widest hover:bg-neo-pink/20 transition-colors"
              >
                <Trash2 size={15} /> Delete Group
              </button>
            )}
            {isCreator && confirmDeleteGroup && (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/35 space-y-3">
                <p className="text-xs font-semibold text-rose-300 leading-snug">
                  Warning: Deleting &quot;{selectedChat?.groupName}&quot; permanently deletes this group and all messages on both ends (for all members). This cannot be undone.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={deletingGroup}
                    onClick={() => setConfirmDeleteGroup(false)}
                    className="flex-1 py-2 rounded-xl border border-neo-border bg-neo-bg text-xs font-bold text-neo-text"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={deletingGroup}
                    onClick={handleDeleteGroup}
                    className="flex-1 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black uppercase tracking-wider disabled:opacity-50"
                  >
                    {deletingGroup ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {error && (
          <p className="text-neo-pink text-xs font-bold uppercase tracking-widest text-center px-6 pb-4">{error}</p>
        )}
      </div>
    </motion.div>
  );
};

export default GroupInfoDrawer;
