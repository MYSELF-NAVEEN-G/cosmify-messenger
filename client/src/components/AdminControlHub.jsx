import { useMemo, useState } from 'react';
import {
  Search,
  Shield,
  Ban,
  Clock,
  Users,
  Globe,
  CheckCircle2,
  XCircle,
  MessageSquare,
  EyeOff,
  Unlock,
  Bot
} from 'lucide-react';
import { addDoc, collection, getDocs, query, serverTimestamp, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useChat } from '../context/ChatContext';
import { getBlueIdStatus, getVerificationBadge, VERIFICATION_BADGES } from '../utils/chatActions';
import { getAccountBanState, isSuperAdmin } from '../utils/worldModeration';
import VerificationBadge from './VerificationBadge';

const TEMP_DURATIONS = [
  { label: '1h', ms: 60 * 60 * 1000 },
  { label: '6h', ms: 6 * 60 * 60 * 1000 },
  { label: '24h', ms: 24 * 60 * 60 * 1000 },
  { label: '3d', ms: 3 * 24 * 60 * 60 * 1000 },
  { label: '7d', ms: 7 * 24 * 60 * 60 * 1000 }
];

/**
 * Super-Admin Command Center strictly for Cosmify IDs 606 and 1234567890.
 * - View all Cosmify users (even hidden accounts)
 * - Grant/remove Blue (Users), Red (Celebs/Popular), and Green (Special Persons) verification
 * - Issue Permanent, Temporary, Group Chat, or World Chat bans & unbans
 */
const AdminControlHub = ({ onSwitchToChat }) => {
  const {
    user,
    chats = [],
    setSelectedChat,
    allUsers = [],
    bannedWorldUserIds = new Set(),
    is606AiEnabled = true,
    toggle606AI,
    adminApplyUserAction
  } = useChat();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'verified' | 'banned' | 'hidden'
  const [tempBanTargetId, setTempBanTargetId] = useState('');
  const [busyUid, setBusyUid] = useState('');
  const [statusBanner, setStatusBanner] = useState('');

  const isAllowed = isSuperAdmin(user);

  const stats = useMemo(() => {
    let verified = 0;
    let banned = 0;
    let requested = 0;
    allUsers.forEach((u) => {
      const badge = getVerificationBadge(u);
      if (badge !== 'none') verified += 1;
      if (badge === 'none' && getBlueIdStatus(u) === 'pending') requested += 1;
      const ab = getAccountBanState(u);
      if (ab.banned || u.groupChatBanned || bannedWorldUserIds.has(u._id)) banned += 1;
    });
    return { total: allUsers.length, verified, banned, requested };
  }, [allUsers, bannedWorldUserIds]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsers.filter((u) => {
      const badge = getVerificationBadge(u);
      const isRequested = badge === 'none' && getBlueIdStatus(u) === 'pending';
      const ab = getAccountBanState(u);
      const isAnyBanned = ab.banned || Boolean(u.groupChatBanned) || bannedWorldUserIds.has(u._id);

      if (filter === 'requested' && !isRequested) return false;
      if (filter === 'verified' && badge === 'none') return false;
      if (filter === 'banned' && !isAnyBanned) return false;
      if (filter === 'hidden' && !u.hideFromDiscovery) return false;

      if (!q) return true;
      return (
        (u.username || '').toLowerCase().includes(q) ||
        String(u.phone || '').toLowerCase().includes(q) ||
        String(u.secondaryPhone || '').toLowerCase().includes(q) ||
        String(u.requestedVerificationBadge || '').toLowerCase().includes(q) ||
        badge.includes(q)
      );
    });
  }, [allUsers, search, filter, bannedWorldUserIds]);

  const runAction = async (targetUid, label, payload) => {
    setBusyUid(targetUid);
    setStatusBanner('');
    try {
      await adminApplyUserAction(targetUid, payload);
      setStatusBanner(label);
      setTempBanTargetId('');
    } catch (err) {
      setStatusBanner(err?.message || 'Action failed.');
    } finally {
      setBusyUid('');
    }
  };

  const handleOpenChat = async (targetUser) => {
    if (!user?._id || !targetUser?._id || targetUser._id === user._id || !db) return;
    const existing = chats.find((c) => !c.isGroup && c.participantIds?.includes(targetUser._id));
    if (existing) {
      setSelectedChat(existing);
      onSwitchToChat?.();
      return;
    }

    const snap = await getDocs(query(collection(db, 'conversations'), where('participantIds', 'array-contains', user._id)));
    let found = null;
    snap.forEach((d) => {
      const data = d.data();
      if (!data.isGroup && data.participantIds?.includes(targetUser._id)) {
        found = { _id: d.id, ...data, otherParticipant: targetUser };
      }
    });

    if (found) {
      setSelectedChat(found);
    } else {
      const newChat = {
        isGroup: false,
        participantIds: [user._id, targetUser._id],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        unreadCounts: { [user._id]: 0, [targetUser._id]: 0 },
        lastMessage: { text: 'Message from Cosmify Admin', senderId: 'system', createdAt: serverTimestamp() }
      };
      const ref = await addDoc(collection(db, 'conversations'), newChat);
      setSelectedChat({ _id: ref.id, ...newChat, otherParticipant: targetUser });
    }
    onSwitchToChat?.();
  };

  if (!isAllowed) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-center">
        <p className="text-xs font-bold text-rose-400">
          Access restricted to Cosmify Admin (ID 606).
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Admin Summary & Badge Legend */}
      <div className="px-3.5 pt-3 pb-2.5 border-b border-neo-border bg-neo-bg/65 space-y-2.5 flex-shrink-0">
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2 rounded-2xl bg-neo-surface border border-neo-border text-center">
            <p className="text-sm font-black text-neo-text">{stats.total}</p>
            <p className="text-[9px] font-bold uppercase tracking-wider text-neo-text-dim">All Users</p>
          </div>
          <div className="p-2 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-center">
            <p className="text-sm font-black text-blue-400">{stats.verified}</p>
            <p className="text-[9px] font-bold uppercase tracking-wider text-blue-300">Verified</p>
          </div>
          <div className="p-2 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-center">
            <p className="text-sm font-black text-rose-400">{stats.banned}</p>
            <p className="text-[9px] font-bold uppercase tracking-wider text-rose-300">Restricted</p>
          </div>
        </div>

        {/* 606 AI Support Auto-Reply Toggle */}
        <div className="p-2.5 rounded-2xl bg-neo-surface border border-neo-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0 ${is606AiEnabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-neo-bg text-neo-text-dim'}`}>
              <Bot size={15} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-wider text-neo-text truncate">
                606 AI Query &amp; Ban Reply
              </p>
              <p className="text-[9px] text-neo-text-dim truncate">
                Auto-guides users on queries &amp; what to do after ban
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggle606AI}
            className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border flex-shrink-0 transition-colors ${
              is606AiEnabled
                ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                : 'bg-neo-bg text-neo-text-dim border-neo-border'
            }`}
          >
            {is606AiEnabled ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Color Legend */}
        <div className="flex flex-wrap items-center gap-1.5 text-[9px] font-bold">
          <span className="px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30">
            🔵 Blue · Users
          </span>
          <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 border border-rose-500/30">
            🔴 Red · Celebs / Popular
          </span>
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            🟢 Green · Special Persons
          </span>
        </div>

        {/* Search */}
        <div className="flex items-center h-9 px-3 rounded-full bg-neo-surface border border-neo-border focus-within:border-amber-400">
          <Search size={14} className="text-neo-text-dim flex-shrink-0" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search any Cosmify name or ID..."
            className="flex-1 bg-transparent outline-none px-2 text-xs text-neo-text placeholder:text-neo-text-dim"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: `Everyone (${stats.total})` },
            { id: 'requested', label: `Requested (${stats.requested})` },
            { id: 'verified', label: `Verified (${stats.verified})` },
            { id: 'banned', label: `Banned (${stats.banned})` },
            { id: 'hidden', label: 'Hidden Privacy' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider whitespace-nowrap border ${
                filter === tab.id
                  ? 'bg-amber-400 text-slate-950 border-amber-400'
                  : 'bg-neo-surface text-neo-text-dim border-neo-border hover:text-neo-text'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {statusBanner && (
          <p className="text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 rounded-xl px-2.5 py-1.5">
            ✓ {statusBanner}
          </p>
        )}
      </div>

      {/* Full Cosmify Directory List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
        {filteredUsers.map((u) => {
          const isSelf = u._id === user?._id;
          const badge = getVerificationBadge(u);
          const isRequested = badge === 'none' && getBlueIdStatus(u) === 'pending';
          const reqTier = ['blue', 'red', 'green'].includes(u.requestedVerificationBadge)
            ? u.requestedVerificationBadge
            : 'blue';
          const reqMeta = VERIFICATION_BADGES[reqTier];
          const accountBan = getAccountBanState(u);
          const isGroupBanned = Boolean(u.groupChatBanned);
          const isWorldBanned = bannedWorldUserIds.has(u._id) || Boolean(u.worldChatBanned);
          const isBusy = busyUid === u._id;

          return (
            <div
              key={u._id}
              className="p-3 rounded-2xl bg-neo-surface/90 border border-neo-border space-y-2.5 shadow-sm"
            >
              {/* User Identity Row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative flex-shrink-0">
                    <img
                      src={u.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.username || 'u'}`}
                      alt=""
                      className="w-10 h-10 rounded-full object-cover border border-neo-border"
                    />
                    {u.status === 'online' && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-neo-surface" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="text-xs font-black text-neo-text truncate">
                        {u.username || 'Cosmify User'}
                      </span>
                      <VerificationBadge user={u} size={13} />
                      {isSelf && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-300 text-[8px] font-black uppercase">
                          You
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] font-mono text-neo-text-dim truncate">
                      ID: {u.phone || '—'} {u.hideFromDiscovery ? '· 🔒 Hidden' : ''}
                    </p>
                  </div>
                </div>

                {!isSelf && (
                  <button
                    type="button"
                    onClick={() => handleOpenChat(u)}
                    className="p-1.5 rounded-xl bg-neo-bg border border-neo-border hover:border-neo-primary text-neo-text-dim hover:text-neo-primary flex-shrink-0"
                    title="Message User"
                  >
                    <MessageSquare size={14} />
                  </button>
                )}
              </div>

              {/* Pending Blue / Red / Green Verification Request Banner */}
              {isRequested && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/45 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      ⏳ Requested {reqMeta?.shortLabel || 'Blue'} ID ({reqMeta?.label || 'Verified User'})
                    </span>
                  </div>
                  {u.blueIdReason && (
                    <p className="text-[10px] text-amber-100/90 leading-snug">
                      Note: &ldquo;{u.blueIdReason}&rdquo;
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(
                          u._id,
                          `Approved ${reqMeta?.shortLabel || 'Blue'} verification for ${u.username || u.phone}`,
                          { verificationBadge: reqTier }
                        )
                      }
                      className="py-1.5 px-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[9px] font-black uppercase tracking-wider disabled:opacity-50"
                    >
                      ✓ Approve {reqMeta?.shortLabel || 'Blue'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(
                          u._id,
                          `Rejected verification request from ${u.username || u.phone}`,
                          { rejectVerificationRequest: true }
                        )
                      }
                      className="py-1.5 px-2 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 hover:bg-rose-500 hover:text-white text-[9px] font-black uppercase tracking-wider disabled:opacity-50"
                    >
                      ✕ Reject
                    </button>
                  </div>
                </div>
              )}

              {/* Active Ban Status Badges */}
              {(accountBan.banned || isGroupBanned || isWorldBanned || u.hideFromDiscovery) && (
                <div className="flex flex-wrap gap-1">
                  {accountBan.banned && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9px] font-black uppercase">
                      {accountBan.type === 'temporary'
                        ? `Temp Ban · ${new Date(accountBan.expiresAtMs).toLocaleDateString()}`
                        : 'Permanent Ban'}
                    </span>
                  )}
                  {isGroupBanned && (
                    <span className="px-2 py-0.5 rounded-full bg-orange-500/20 border border-orange-400/40 text-orange-300 text-[9px] font-black uppercase">
                      Group Banned
                    </span>
                  )}
                  {isWorldBanned && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[9px] font-black uppercase">
                      World Banned
                    </span>
                  )}
                  {u.hideFromDiscovery && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-500/20 border border-slate-400/30 text-slate-300 text-[9px] font-bold inline-flex items-center gap-0.5">
                      <EyeOff size={9} /> Hidden
                    </span>
                  )}
                </div>
              )}

              {/* Verification Plate Controls: Blue / Red / Green / Remove */}
              <div className="grid grid-cols-4 gap-1">
                {[
                  { id: 'blue', label: 'Blue', cls: 'text-blue-400 border-blue-500/40', activeCls: 'bg-blue-500 text-white border-blue-500' },
                  { id: 'red', label: 'Red', cls: 'text-rose-400 border-rose-500/40', activeCls: 'bg-rose-500 text-white border-rose-500' },
                  { id: 'green', label: 'Green', cls: 'text-emerald-300 border-emerald-500/40', activeCls: 'bg-emerald-500 text-slate-950 border-emerald-500' },
                  { id: 'none', label: 'Take', cls: 'text-neo-text-dim border-neo-border', activeCls: 'bg-neo-bg text-neo-text border-neo-primary/50' }
                ].map((opt) => {
                  const active = badge === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(
                          u._id,
                          opt.id === 'none'
                            ? `Removed verification from ${u.username || u.phone}`
                            : `Granted ${opt.label} verification to ${u.username || u.phone}`,
                          { verificationBadge: opt.id }
                        )
                      }
                      className={`py-1.5 px-1 rounded-xl text-[9px] font-black uppercase tracking-wide border flex items-center justify-center gap-1 transition-all disabled:opacity-50 ${
                        active ? opt.activeCls : `bg-neo-bg/70 ${opt.cls} hover:brightness-125`
                      }`}
                    >
                      {opt.id === 'none' ? <XCircle size={10} /> : <CheckCircle2 size={10} />}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Ban Controls (Permanent, Temporary, Group Chat, World Chat) */}
              {!isSelf && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    {accountBan.banned ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runAction(
                            u._id,
                            accountBan.type === 'temporary'
                              ? `Removed temporary ban for ${u.username || u.phone}`
                              : `Removed permanent ban for ${u.username || u.phone}`,
                            { accountBan: null }
                          )
                        }
                        className="py-1.5 px-2 rounded-xl bg-emerald-500 text-slate-950 text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1"
                      >
                        <Unlock size={10} />{' '}
                        {accountBan.type === 'temporary' ? 'Remove Temp Ban' : 'Remove Perm Ban'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          runAction(u._id, `Permanently banned ${u.username || u.phone}`, {
                            accountBan: {
                              type: 'permanent',
                              reason: 'Permanently banned by Cosmify Admin',
                              bannedBy: user.phone,
                              atMs: Date.now()
                            }
                          })
                        }
                        className="py-1.5 px-2 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 hover:bg-rose-500 hover:text-white text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1"
                      >
                        <Ban size={10} /> Perm Ban
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setTempBanTargetId((prev) => (prev === u._id ? '' : u._id))}
                      className="py-1.5 px-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 hover:bg-amber-400 hover:text-slate-950 text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1"
                    >
                      <Clock size={10} /> {accountBan.type === 'temporary' ? 'Edit Temp Ban' : 'Temp Ban'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(
                          u._id,
                          isGroupBanned
                            ? `Allowed ${u.username || u.phone} in Group Chats`
                            : `Banned ${u.username || u.phone} from Group Chats`,
                          { groupChatBanned: !isGroupBanned }
                        )
                      }
                      className={`py-1.5 px-2 rounded-xl border text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 ${
                        isGroupBanned
                          ? 'bg-orange-500 text-slate-950 border-orange-500'
                          : 'bg-neo-bg/70 border-neo-border text-neo-text-dim hover:text-neo-text'
                      }`}
                    >
                      <Users size={10} /> {isGroupBanned ? 'Unban Group' : 'Ban Group'}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        runAction(
                          u._id,
                          isWorldBanned
                            ? `Unblocked ${u.username || u.phone} from World Chat`
                            : `Banned ${u.username || u.phone} from World Chat`,
                          { worldChatBanned: !isWorldBanned }
                        )
                      }
                      className={`py-1.5 px-2 rounded-xl border text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 ${
                        isWorldBanned
                          ? 'bg-emerald-500 text-slate-950 border-emerald-500'
                          : 'bg-neo-bg/70 border-neo-border text-neo-text-dim hover:text-neo-text'
                      }`}
                    >
                      <Globe size={10} /> {isWorldBanned ? 'Unban World' : 'Ban World'}
                    </button>
                  </div>

                  {/* Quick Temporary Ban Duration Selector */}
                  {tempBanTargetId === u._id && (
                    <div className="p-2 rounded-xl bg-neo-bg border border-amber-400/40 flex items-center justify-between gap-1">
                      <span className="text-[9px] font-black uppercase text-amber-300 flex items-center gap-1">
                        <Shield size={10} /> Duration:
                      </span>
                      <div className="flex items-center gap-1 flex-wrap">
                        {accountBan.type === 'temporary' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runAction(u._id, `Removed temporary ban for ${u.username || u.phone}`, {
                                accountBan: null
                              })
                            }
                            className="px-2 py-0.5 rounded-lg bg-emerald-500 text-slate-950 text-[9px] font-black hover:brightness-110"
                          >
                            Remove
                          </button>
                        )}
                        {TEMP_DURATIONS.map((d) => (
                          <button
                            key={d.label}
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              runAction(u._id, `Temporarily banned ${u.username || u.phone} for ${d.label}`, {
                                accountBan: {
                                  type: 'temporary',
                                  reason: `Temporarily suspended for ${d.label} by Cosmify Admin`,
                                  expiresAtMs: Date.now() + d.ms,
                                  bannedBy: user.phone,
                                  atMs: Date.now()
                                }
                              })
                            }
                            className="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 text-[9px] font-black hover:brightness-110"
                          >
                            {d.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default AdminControlHub;
