import { getBlueIdStatus, getVerificationMeta } from './chatActions.js';
import { getAccountBanState } from './worldModeration.js';

const GEMINI_KEY = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_GEMINI_API_KEY : '';

export const SUPPORT_606_QUICK_PROMPTS = [
  { id: 'ban', label: '🔓 What to do after ban?', text: 'What should I do after being banned and how do I get unbanned?', banOnly: false },
  { id: 'appeal', label: '📸 How to appeal', text: 'How do I appeal my ban to ID 606?', banOnly: true },
  { id: 'verify', label: '🔵 Blue / Red / Green ID', text: 'How do I get Blue, Red, or Green verification?', banOnly: false },
  { id: 'world', label: '🛡️ World Chat Rules', text: 'What are the rules for World Chat and warnings?', banOnly: false },
  { id: 'themes', label: '🎨 Create 1 Theme', text: 'How can I create and publish 1 custom theme?', banOnly: false },
  { id: 'calls', label: '📞 Call / Mic Help', text: 'Why are voice or video calls not connecting?', banOnly: false },
  { id: 'update', label: '🛠️ Request Update', text: 'I want to suggest a feature update or modification.', banOnly: false }
];

const formatExpiry = (ms) => {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return '';
  }
};

function buildBanGuidance(user) {
  const accountBan = getAccountBanState(user);
  const isWorldBanned = Boolean(user?.worldChatBanned);
  const isGroupBanned = Boolean(user?.groupChatBanned);
  const warnings = Number(user?.worldChatWarnings || 0);

  if (!accountBan.banned && !isWorldBanned && !isGroupBanned) {
    return (
      `✅ Good news — your ID (${user?.phone || 'account'}) currently has NO active ban!\n\n` +
      `If you ever get banned in the future:\n` +
      `1. Stay on this ID 606 chat (banned accounts can only message 606).\n` +
      `2. Send a screenshot of what you messaged / the warning notice.\n` +
      `3. Write clearly what happened and why it won't happen again.\n` +
      `4. Wait for ID 606 to review and lift the ban.`
    );
  }

  const lines = ['🛡️ Here is your current status & exact steps to get unbanned:\n'];

  if (accountBan.banned) {
    const kind = accountBan.type === 'temporary' ? 'Temporary Account Ban' : 'Permanent Account Ban';
    lines.push(`• Status: ${kind}`);
    lines.push(`• Reason: ${accountBan.reason || 'Policy violation'}`);
    if (accountBan.type === 'temporary' && accountBan.expiresAtMs) {
      lines.push(`• Auto-Unlock Time: ${formatExpiry(accountBan.expiresAtMs)}`);
    }
  }
  if (isWorldBanned) {
    lines.push(`• World Chat: Blocked (${warnings}/2 warnings · ${user?.worldChatBanReason || 'Safety violation'})`);
  }
  if (isGroupBanned) {
    lines.push('• Group Chats: Sending & creating groups restricted by Admin.');
  }

  lines.push('\n📌 What to do next:');
  lines.push('1. Explain clearly right here what you messaged or did and why the violation happened.');
  lines.push('2. Tap the 📎 attachment button and send a screenshot of your flagged message / warning screen.');
  lines.push('3. Avoid spamming — ID 606 reviews all messages in this chat and uses "Remove Temp Ban / Remove Perm Ban / Allow World" once approved.');
  lines.push('4. For Temporary Bans, your access also unlocks automatically when the timer expires.');

  return lines.join('\n');
}

function buildLocal606Reply({ text = '', hasImage = false, user }) {
  const q = String(text || '').trim().toLowerCase();
  const accountBan = getAccountBanState(user);
  const isWorldBanned = Boolean(user?.worldChatBanned);
  const isGroupBanned = Boolean(user?.groupChatBanned);
  const anyBan = accountBan.banned || isWorldBanned || isGroupBanned;

  if (hasImage && !q) {
    return anyBan
      ? `🤖 Screenshot received by 606 AI! Please add a short message explaining what happened & why you should be unbanned so ID 606 can review and remove your ban.`
      : `🤖 Image received! Tell ID 606 what query, bug, or modification you need help with regarding this screenshot.`;
  }

  if (
    /(unban|unblock|ban|banned|suspend|suspended|warning|appeal|blocked|mistake|sorry|forgive|remove temp|what to do)/.test(q) ||
    (anyBan && /(why|help|how|please|pls|screenshot|did|reason)/.test(q))
  ) {
    if (hasImage) {
      return (
        `🤖 Appeal & screenshot logged for ID 606 review!\n\n` +
        buildBanGuidance(user)
      );
    }
    return `🤖 ${buildBanGuidance(user)}`;
  }

  if (/(blue|red|green|verify|verification|badge|tick|celeb|special)/.test(q)) {
    const meta = getVerificationMeta(user);
    const status = getBlueIdStatus(user);
    const currentNote = meta
      ? `You currently have ${meta.shortLabel} ID (${meta.label}) active.`
      : status === 'pending'
        ? 'Your verification request is currently Pending admin review.'
        : 'You do not have an active badge yet.';

    return (
      `🤖 Verification Badges Guide:\n` +
      `${currentNote}\n\n` +
      `• 🔵 Blue ID — Verified Users\n` +
      `• 🔴 Red ID — Celebrities / Popular creators\n` +
      `• 🟢 Green ID — Special Persons\n\n` +
      `To apply: Open Settings → Verification ID, pick Blue / Red / Green, add your reason, and submit. ID 606 reviews all requests.`
    );
  }

  if (/(world|global|number|phone|profanity|abus|ai shield)/.test(q)) {
    return (
      `🤖 World Chat Safety Rules:\n` +
      `• AI Shield scans all languages for profanity, harassment & unsafe photos and deletes violations immediately.\n` +
      `• After 2 warnings, your ID is blocked from World Chat.\n` +
      `• Mobile numbers and Cosmify IDs are hidden and strictly blocked in World Chat.\n` +
      `• Only ID 606 can unblock a banned World Chat ID after reviewing your screenshot.`
    );
  }

  if (/(theme|wallpaper|colour|color|plate|publish|create theme)/.test(q)) {
    return (
      `🤖 Cosmify Theme Studio Guide:\n` +
      `• Tap any theme to choose "Apply Full Theme" (colours + wallpaper) or "Only Colours" (clean background).\n` +
      `• Tap "Create 1 Theme" inside Themes to design your own color plates & optional background photo.\n` +
      `• Every user can publish 1 custom theme visible to all Cosmify users under the Community 🌍 tab.`
    );
  }

  if (/(call|audio|video|mic|microphone|camera|hotspot|wifi)/.test(q)) {
    return (
      `🤖 Voice & Video Call Help:\n` +
      `• Allow Microphone & Camera permissions in your browser settings.\n` +
      `• Note: Direct calling works best when both users share the same Wi-Fi / hotspot unless a TURN relay is configured.\n` +
      `• Blocked contacts cannot place calls until unblocked.`
    );
  }

  if (/(game|arcade|sticker|doodle|poll|capsule|ghost|whisper|feature|privacy|hide)/.test(q)) {
    return (
      `🤖 Cosmify Features Quick Guide:\n` +
      `• Arcade (🎮): 9 multiplayer games (/quiz, /math, /wyr, /guess, /ttt, /rps, /memory, /word, /tod).\n` +
      `• Cosmic Actions (+): Send Neon Doodles, Polls, Time Capsules, Ghost 10s & Whisper messages.\n` +
      `• Privacy (Settings → Privacy): Hide yourself from Find New, toggle Last Seen, or block contacts.`
    );
  }

  if (/(update|modify|modification|bug|problem|issue|feature request|suggest|feedback|change)/.test(q)) {
    return (
      `🤖 Query / Update Request Logged!\n` +
      `Your message for ID 606 has been recorded in this chat. Please include a clear description (or screenshot) of the update or modification you want, and ID 606 will review it shortly.`
    );
  }

  if (/^(hi|hello|hey|hlo|yo|namaste|vanakkam|hai)\b/i.test(q)) {
    return anyBan
      ? `🤖 Hi ${user?.username || ''}! ${buildBanGuidance(user)}`
      : `🤖 Hello ${user?.username || 'there'}! I'm Cosmify 606 AI Assistant.\n` +
        `Ask me anything about:\n` +
        `• Ban appeals & what to do after a ban\n` +
        `• Blue / Red / Green ID verification\n` +
        `• World Chat AI safety rules\n` +
        `• Creating & publishing 1 custom theme\n` +
        `• App features, privacy, calls, or update requests!`;
  }

  return (
    `🤖 Thanks for messaging ID 606! Your query has been received.\n\n` +
    (anyBan
      ? buildBanGuidance(user)
      : `You can tap one of the quick topic buttons below (Ban Help, Verification IDs, World Chat Rules, Themes, Calls) or leave full details here for ID 606 to review!`)
  );
}

/**
 * Generates an intelligent reply as Cosmify ID 606 AI Assistant.
 * Uses Gemini Flash if VITE_GEMINI_API_KEY is present, with instant deterministic fallback.
 */
export const generate606AIReply = async ({ text = '', hasImage = false, user }) => {
  const localReply = buildLocal606Reply({ text, hasImage, user });
  if (!GEMINI_KEY || !String(text || '').trim()) {
    return localReply;
  }

  const accountBan = getAccountBanState(user);
  const meta = getVerificationMeta(user);
  const contextSummary = [
    `User: ${user?.username || 'Cosmify User'} (ID: ${user?.phone || 'N/A'})`,
    `Account Ban: ${accountBan.banned ? `${accountBan.type} (${accountBan.reason})` : 'none'}`,
    `World Chat Ban: ${user?.worldChatBanned ? `yes (${user?.worldChatWarnings || 0}/2 warnings)` : 'no'}`,
    `Group Chat Ban: ${user?.groupChatBanned ? 'yes' : 'no'}`,
    `Verification Badge: ${meta ? `${meta.shortLabel} (${meta.label})` : getBlueIdStatus(user)}`
  ].join(' | ');

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text:
                    `You are Cosmify ID 606 AI Support Assistant. Answer concisely (under 110 words), friendly, clear, and helpful.\n` +
                    `App facts: Only ID 606 can unblock banned users after reviewing their explanation & screenshot; banned users can only chat with ID 606; World Chat uses AI moderation (ban after 2 warnings, mobile numbers hidden & blocked); Verification tiers are Blue (Users), Red (Celebs/Popular), Green (Special Persons); Users can publish 1 custom theme with color plates; Privacy settings allow hiding from Find New.\n` +
                    `Current User State: ${contextSummary}\n` +
                    `Has attached image: ${hasImage}\n` +
                    `User message: ${JSON.stringify(text)}`
                }
              ]
            }
          ],
          generationConfig: { temperature: 0.3, maxOutputTokens: 240 }
        })
      }
    );
    clearTimeout(timer);
    if (!res.ok) return localReply;
    const data = await res.json();
    const aiText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return aiText ? (aiText.startsWith('🤖') ? aiText : `🤖 ${aiText}`) : localReply;
  } catch {
    return localReply;
  }
};
