import { CheckCircle2 } from 'lucide-react';
import { useChat } from '../context/ChatContext';
import { getVerificationMeta } from '../utils/chatActions';

/**
 * Displays Blue (Users), Red (Celebs / More Friends), or Green (Special Persons)
 * verification badges, auto-synced with live admin overrides from ChatContext.
 */
const VerificationBadge = ({ user: targetUser, badgeType = '', size = 13, showLabel = false, className = '' }) => {
  const { allUsersMap } = useChat();
  const liveUser = targetUser?._id && allUsersMap?.has(targetUser._id)
    ? allUsersMap.get(targetUser._id)
    : targetUser;

  const meta = getVerificationMeta(badgeType || liveUser);
  if (!meta) return null;

  if (showLabel) {
    return (
      <span
        title={meta.description}
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider ${meta.pillClass} ${className}`}
      >
        <CheckCircle2 size={size} className={meta.iconClass} />
        <span>{meta.label}</span>
      </span>
    );
  }

  return (
    <CheckCircle2
      size={size}
      title={meta.description}
      className={`${meta.iconClass} flex-shrink-0 ${className}`}
    />
  );
};

export default VerificationBadge;
