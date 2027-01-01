/**
 * Multilingual AI Safety Shield & Privacy Protocol for Cosmify World Chat.
 * - Blocks & masks mobile/phone numbers in World Chat.
 * - Detects profanity, slurs, harassment, NSFW text, and scams across languages
 *   (English, Tamil/Tanglish, Hindi/Hinglish, Telugu, Malayalam, Kannada, Spanish,
 *   French, Portuguese, German, Arabic, Russian, Indonesian, CJK + leet/obfuscation).
 * - Scans images for unsafe/NSFW content before upload (with optional Gemini Vision AI).
 */

const GEMINI_KEY = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_GEMINI_API_KEY : '';

// Unicode numeral ranges -> ASCII 0-9
const REGIONAL_DIGIT_GROUPS = [
  0x0660, // Arabic-Indic ٠-٩
  0x06f0, // Extended Arabic-Indic ۰-۹
  0x0966, // Devanagari ०-९
  0x0be6, // Tamil ௦-௯
  0x0c66, // Telugu ౦-౯
  0x0ce6, // Kannada ೦-೯
  0x0d66, // Malayalam ൦-൯
  0xff10  // Fullwidth ０-９
];

export const normalizeRegionalDigits = (input = '') => {
  let out = String(input);
  for (const base of REGIONAL_DIGIT_GROUPS) {
    let converted = '';
    for (const ch of out) {
      const code = ch.codePointAt(0);
      if (code >= base && code <= base + 9) {
        converted += String(code - base);
      } else {
        converted += ch;
      }
    }
    out = converted;
  }
  return out
    .replace(/\uFE0F|\u20E3/g, '') // Strip emoji keycap combiners so 9️⃣ -> 9
    .replace(/[\u200B-\u200D\uFEFF]/g, '');
};

const normalizeLeetAndText = (input = '') => {
  const folded = normalizeRegionalDigits(input)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const deLeeted = folded
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/@/g, 'a')
    .replace(/\$/g, 's')
    .replace(/!/g, 'i');

  const collapsed = deLeeted.replace(/(.)\1{2,}/g, '$1$1');
  const compactLatin = collapsed.replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const joinedWords = collapsed.replace(/[^a-z]/g, '');

  return { lower: folded, collapsed, compactLatin, joinedWords };
};

// Multilingual spelled-out number words (EN / HI / TA)
const NUMBER_WORDS = new Set([
  'zero', 'oh', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'double', 'triple',
  'shunya', 'ek', 'do', 'teen', 'char', 'paanch', 'panch', 'chhe', 'che', 'saat', 'aath', 'nau',
  'poojyam', 'onnu', 'ondru', 'rendu', 'irandu', 'moonu', 'naalu', 'anju', 'ainthu', 'aaru', 'ezhu', 'ettu', 'ombathu'
]);

/**
 * Strictly detects mobile / phone / contact number attempts (including spaced,
 * regional-script, emoji-keycap, leetspeak, or word-spelled digits).
 */
export const detectMobileNumber = (text = '') => {
  const raw = normalizeRegionalDigits(text);
  if (!raw.trim()) return { detected: false, reason: '' };

  // 1. Direct or separated digit runs with >= 7 digits (e.g. 9876543210, +91 98765-43210, 9 8 7 6 5 4 3 2 1 0)
  const sepMatches = raw.match(/(?:\+?\d[\d\s.\-()_*·•|/\\,]{5,}\d|\d{7,})/g) || [];
  for (const m of sepMatches) {
    const digitCount = m.replace(/\D/g, '').length;
    if (digitCount >= 7) {
      return {
        detected: true,
        reason: 'Mobile numbers and phone digits are strictly prohibited in World Chat.'
      };
    }
  }

  // 2. Total digit density in short "call / ping / whatsapp" style messages
  const allDigits = raw.replace(/\D/g, '');
  if (allDigits.length >= 9 && allDigits.length <= 16 && raw.length <= 45) {
    return {
      detected: true,
      reason: 'Mobile numbers cannot be shared in World Chat.'
    };
  }

  // 3. Lookalike letter-for-digit bypass inside numeric context (e.g. 9B76S4321O)
  const lookalikeTokenMatches = raw.match(/\b[0-9oOIlZzSsBbGg]{8,14}\b/g) || [];
  for (const tok of lookalikeTokenMatches) {
    const realDigits = (tok.match(/\d/g) || []).length;
    if (realDigits >= 5) {
      return {
        detected: true,
        reason: 'Obfuscated mobile numbers are not allowed in World Chat.'
      };
    }
  }

  // 4. Spelled-out number words (e.g. "nine eight seven six five four...")
  const tokens = raw.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  let streak = 0;
  for (const t of tokens) {
    if (NUMBER_WORDS.has(t)) {
      streak += 1;
      if (streak >= 6) {
        return {
          detected: true,
          reason: 'Spoken/spelled mobile numbers are blocked in World Chat.'
        };
      }
    } else {
      streak = 0;
    }
  }

  return { detected: false, reason: '' };
};

/**
 * Masks any phone/mobile or >=5-digit ID numbers when displaying text or names in World Chat.
 */
export const maskNumbersForDisplay = (text = '') => {
  const normalized = normalizeRegionalDigits(String(text || ''));
  return normalized
    .replace(/\+?\d[\d\s.\-()_*·•]{5,}\d/g, (m) => (m.replace(/\D/g, '').length >= 6 ? '[Number Hidden]' : m))
    .replace(/\b\d{5,}\b/g, '[Hidden]');
};

// External URL & Contact Solicitation patterns
const LINK_SPAM_REGEX = /(https?:\/\/|www\.|wa\.me\/|t\.me\/|discord\.gg\/|instagram\.com\/|snapchat\.com\/|bit\.ly\/)/i;
const CONTACT_SOLICIT_REGEX = /\b(whatsapp\s*me|call\s*me|text\s*me\s*at|telegram\s*me|ping\s*me\s*on|my\s*number\s*is|mob\s*no|phone\s*no|contact\s*me\s*at)\b/i;

// Multilingual exact-word patterns (profanity, harassment, sexual/NSFW, hate, violence across languages)
const LATIN_WORD_PATTERNS = [
  // English severe profanity, sexual & abuse
  /\b(f+u+c+k+|fck|fuk|fk|motherf\w*|mofo|b+i+t+c+h+|sh+i+t+|a+s+s+h+o+l+e+|b+a+s+t+a+r+d+|d+i+c+k+h*e*a*d*|c+o+c+k+|p+u+s+s+y+|c+u+n+t+|w+h+o+r+e+|s+l+u+t+|p+o+r+n+|x+n+x+x+|x+v+i+d+e+o+s+|n+u+d+e+s*|n+a+k+e+d+|s+e+x+t+i*n*g*|h+o+r+n+y+|r+a+p+e+|p+e+d+o+|k+y+s+|kill\s+yourself|die\s+bitch|retard\w*|f+a+g+g*o*t*|n+i+g+g+(?:a|er)+)\b/i,
  // Hindi / Hinglish abuse
  /\b(madarchod|maderchod|bhenchod|bhosdike|bsdk|chutiya|chutiyapa|chut|gaand|gandu|randi|harami|haramkhor|kutta|kamina|kameena|lauda|loda|lund|jhant|behenchod|teri\s+maa|teri\s+behen)\b/i,
  // Tamil / Tanglish abuse
  /\b(otha|oombu|punda|pundai|poolu|sunni|thevidiya|thevdiya|mayiru|myru|koodhi|koothi|baadu|loosu|thayoli|thayir|puluthi|pottai|oombuda|pundamavan|thevudiya)\b/i,
  // Telugu / Malayalam / Kannada transliterated abuse
  /\b(lanjakodaka|lanja|modda|pooka|puku|dengey|dengutha|myre|myru|thayoli|poori|kunna|kundi|sule|bolimaga|soole|shata)\b/i,
  // Spanish / Portuguese / French / German / Italian
  /\b(puta|puto|pendejo|cabron|mierda|chinga\w*|verga|caralho|porra|filho\s+da\s+puta|merde|putain|salope|connard|encule|scheisse|arschloch|hurensohn|schlampe|vaffanculo|cazzo|troia)\b/i,
  // Indonesian / Malay / Filipino
  /\b(anjing|bangsat|kontol|memek|ngentot|goblok|tolol|babi|putangina|gago|ulol)\b/i
];

// Native Unicode scripts (Hindi, Tamil, Telugu, Malayalam, Kannada, Arabic, Russian, CJK)
const NATIVE_SCRIPT_ABUSE_REGEX = new RegExp(
  [
    // Devanagari (Hindi)
    '(?:मादरचोद|बहनचोद|भोसड़ीके|चूतिया|गांडू|रंडी|हरामी|लौड़ा|चूत)',
    // Tamil
    '(?:ஒத்த|புண்டை|தேவிடியா|ஊம்பு|சுன்னி|மயிரு|கூதி|தாயோளி|பொட்டை)',
    // Telugu
    '(?:లంజ|పూకు|మొడ్డ|దెంగేయ్)',
    // Malayalam
    '(?:മൈര്|തായോളി|പൂറി|കുണ്ണ|കുണ്ടി)',
    // Kannada
    '(?:ಸೂಳೆ|ಬೋಳಿಮಗ|ಶಾಟ)',
    // Arabic
    '(?:كس امك|شرموطة|قحبة|ابن الكلب|منيوك|زب|طيز)',
    // Russian Cyrillic
    '(?:блядь|блять|сука|пиздец|нахуй|хуй|ебать|пидор|гандон)',
    // CJK (Chinese / Japanese / Korean)
    '(?:操你妈|傻逼|草泥马|他妈的|死ね|くそ|ばか|ちんこ|まんこ|씨발|개새끼|병신|존나)'
  ].join('|'),
  'u'
);

const CALL_GEMINI_TIMEOUT_MS = 3800;

async function callGeminiTextModeration(text) {
  if (!GEMINI_KEY || !text) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CALL_GEMINI_TIMEOUT_MS);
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
                  text: `You are a strict global chat AI safety moderator for ALL languages. Check this message for profanity, slurs, harassment, hate speech, sexual/NSFW content, scams, or sharing phone numbers/contacts.\nMessage: ${JSON.stringify(text)}\nRespond strictly with JSON only: {"safe":boolean,"category":"ok|bad_word|nsfw|hate|mobile_number|spam","reason":"short reason"}`
                }
              ]
            }
          ],
          generationConfig: { responseMimeType: 'application/json', temperature: 0 }
        })
      }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawJson) return null;
    const parsed = JSON.parse(rawJson);
    if (typeof parsed.safe === 'boolean') return parsed;
  } catch {
    // Fallback cleanly to deterministic local AI shield
  }
  return null;
}

async function callGeminiImageModeration(dataUrl) {
  if (!GEMINI_KEY || !dataUrl) return null;
  try {
    const base64 = dataUrl.split(',')[1];
    const mimeType = dataUrl.split(';')[0]?.replace('data:', '') || 'image/jpeg';
    if (!base64) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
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
                  text: 'Moderate this public chat image strictly. Reject nudity, sexual/suggestive imagery, graphic gore/violence, hate symbols, or phone number screenshots. Return JSON only: {"safe":boolean,"reason":"short reason"}'
                },
                { inline_data: { mime_type: mimeType, data: base64 } }
              ]
            }
          ],
          generationConfig: { responseMimeType: 'application/json', temperature: 0 }
        })
      }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const rawJson = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawJson) return null;
    const parsed = JSON.parse(rawJson);
    if (typeof parsed.safe === 'boolean') return parsed;
  } catch {
    // Fallback cleanly to local visual pixel analyzer
  }
  return null;
}

/**
 * Synchronous all-language safety check (used for real-time incoming message
 * AI Sentinel so unsafe messages are hidden/deleted immediately with zero lag).
 */
export const evaluateWorldTextLocal = (text = '') => {
  const trimmed = String(text || '').trim();
  if (!trimmed) {
    return { safe: true, violationType: null, countsTowardBan: false, reason: '' };
  }

  // 1. Mobile number check (always strictly blocked, does not leak)
  const phoneCheck = detectMobileNumber(trimmed);
  if (phoneCheck.detected) {
    return {
      safe: false,
      violationType: 'mobile_number',
      countsTowardBan: false,
      reason: phoneCheck.reason
    };
  }

  // 2. Contact solicitation / external phishing links
  if (LINK_SPAM_REGEX.test(trimmed) || CONTACT_SOLICIT_REGEX.test(trimmed)) {
    return {
      safe: false,
      violationType: 'link_spam',
      countsTowardBan: false,
      reason: 'External links and contact-sharing requests are blocked in World Chat.'
    };
  }

  // 3. Multilingual profanity / NSFW / hate / abuse
  if (NATIVE_SCRIPT_ABUSE_REGEX.test(trimmed)) {
    return {
      safe: false,
      violationType: 'bad_word',
      countsTowardBan: true,
      reason: 'Abusive or inappropriate language detected by AI Shield.'
    };
  }

  const { lower, collapsed, compactLatin, joinedWords } = normalizeLeetAndText(trimmed);
  for (const rx of LATIN_WORD_PATTERNS) {
    if (rx.test(lower) || rx.test(collapsed) || rx.test(compactLatin)) {
      return {
        safe: false,
        violationType: 'bad_word',
        countsTowardBan: true,
        reason: 'Abusive, explicit, or toxic language is banned in World Chat.'
      };
    }
  }

  // Catch spaced-out obfuscation like "f u c k" or "p o r n"
  if (
    joinedWords.length >= 4 &&
    /(fuck|bitch|pussy|whore|porn|xnxx|madarchod|bhenchod|chutiya|thevidiya|thayoli|pundai)/.test(joinedWords)
  ) {
    return {
      safe: false,
      violationType: 'bad_word',
      countsTowardBan: true,
      reason: 'Obfuscated profanity or explicit content detected by AI Shield.'
    };
  }

  return { safe: true, violationType: null, countsTowardBan: false, reason: '' };
};

/**
 * Full async AI moderation before sending text to World Chat.
 */
export const moderateWorldText = async (text = '') => {
  const local = evaluateWorldTextLocal(text);
  if (!local.safe) return local;

  const gemini = await callGeminiTextModeration(text);
  if (gemini && gemini.safe === false) {
    if (gemini.category === 'mobile_number' || gemini.category === 'spam') {
      return {
        safe: false,
        violationType: gemini.category,
        countsTowardBan: false,
        reason: gemini.reason || 'Blocked by World Chat Safety AI.'
      };
    }
    return {
      safe: false,
      violationType: gemini.category || 'bad_word',
      countsTowardBan: true,
      reason: gemini.reason || 'Flagged by World Chat AI Shield.'
    };
  }

  return local;
};

/**
 * Scans an image File before sending to World Chat using filename checks,
 * local Canvas YCbCr/HSV skin-exposure analysis, and optional Gemini Vision AI.
 */
export const moderateWorldImage = async (file) => {
  if (!file) return { safe: true, violationType: null, countsTowardBan: false, reason: '' };

  const fname = (file.name || '').toLowerCase();
  if (/(nude|naked|porn|xxx|nsfw|sex|hentai|gore|explicit|boob|dick|asshole)/.test(fname)) {
    return {
      safe: false,
      violationType: 'bad_photo',
      countsTowardBan: true,
      reason: 'Unsafe image filename or content rejected by AI Shield.'
    };
  }

  // Analyze pixels in Canvas + run optional Gemini Vision check
  const { safe: visualSafe, previewDataUrl, reason: visualReason } = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve({ safe: false, previewDataUrl: '', reason: 'Could not verify image safely.' });
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => resolve({ safe: false, previewDataUrl: '', reason: 'Invalid image file.' });
      img.onload = () => {
        try {
          const size = 96;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, size, size);

          const { data } = ctx.getImageData(0, 0, size, size);
          let skinPixels = 0;
          let centerSkinPixels = 0;
          let centerTotal = 0;
          const totalPixels = size * size;

          for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
              const i = (y * size + x) * 4;
              const r = data[i];
              const g = data[i + 1];
              const b = data[i + 2];

              // Classic YCbCr skin chrominance bounds
              const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
              const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
              const isSkin =
                r > 80 &&
                g > 40 &&
                b > 20 &&
                r > g &&
                r > b &&
                Math.abs(r - g) > 12 &&
                cb >= 77 &&
                cb <= 127 &&
                cr >= 133 &&
                cr <= 173;

              if (isSkin) skinPixels++;
              if (x >= 20 && x <= 76 && y >= 20 && y <= 76) {
                centerTotal++;
                if (isSkin) centerSkinPixels++;
              }
            }
          }

          const skinRatio = skinPixels / totalPixels;
          const centerSkinRatio = centerSkinPixels / Math.max(1, centerTotal);

          const previewCanvas = document.createElement('canvas');
          previewCanvas.width = Math.min(384, img.width || 384);
          previewCanvas.height = Math.round(previewCanvas.width * ((img.height || 384) / Math.max(1, img.width || 384)));
          previewCanvas.getContext('2d').drawImage(img, 0, 0, previewCanvas.width, previewCanvas.height);
          const smallDataUrl = previewCanvas.toDataURL('image/jpeg', 0.72);

          if (skinRatio > 0.52 && centerSkinRatio > 0.58) {
            resolve({
              safe: false,
              previewDataUrl: smallDataUrl,
              reason: 'Inappropriate or high-exposure photo blocked by AI Visual Shield.'
            });
            return;
          }

          resolve({ safe: true, previewDataUrl: smallDataUrl, reason: '' });
        } catch {
          resolve({ safe: true, previewDataUrl: '', reason: '' });
        }
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });

  if (!visualSafe) {
    return {
      safe: false,
      violationType: 'bad_photo',
      countsTowardBan: true,
      reason: visualReason
    };
  }

  const geminiVis = await callGeminiImageModeration(previewDataUrl);
  if (geminiVis && geminiVis.safe === false) {
    return {
      safe: false,
      violationType: 'bad_photo',
      countsTowardBan: true,
      reason: geminiVis.reason || 'Unsafe image detected by AI Vision Shield.'
    };
  }

  return { safe: true, violationType: null, countsTowardBan: false, reason: '' };
};

export const WORLD_CHAT_CONVERSATION_ID = 'world_chat_global';
export const WORLD_CHAT_MAX_WARNINGS = 2;
export const WORLD_CHAT_RETENTION_DAYS = 3;
export const WORLD_CHAT_RETENTION_MS = WORLD_CHAT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const ADMIN_MOD_ID = '606';
export const SUPER_ADMIN_IDS = new Set(['606', '1234567890']);

export const isPrimarySupport606 = (u) => {
  if (!u) return false;
  return (
    String(u.phone || '').trim() === ADMIN_MOD_ID ||
    String(u.secondaryPhone || '').trim() === ADMIN_MOD_ID
  );
};

export const isSuperAdmin = (u) => {
  if (!u) return false;
  return (
    SUPER_ADMIN_IDS.has(String(u.phone || '').trim()) ||
    SUPER_ADMIN_IDS.has(String(u.secondaryPhone || '').trim())
  );
};

export const isModerator606 = isSuperAdmin;

export const getAccountBanState = (u) => {
  if (!u) return { banned: false, type: null, reason: '', expiresAtMs: null };
  const ab = u.accountBan;
  if (ab && typeof ab === 'object') {
    if (ab.type === 'permanent') {
      return {
        banned: true,
        type: 'permanent',
        reason: ab.reason || 'Account permanently banned by Cosmify Admin.',
        expiresAtMs: null
      };
    }
    if (ab.type === 'temporary') {
      const exp = Number(ab.expiresAtMs || 0);
      if (exp > Date.now()) {
        return {
          banned: true,
          type: 'temporary',
          reason: ab.reason || 'Account temporarily suspended by Cosmify Admin.',
          expiresAtMs: exp
        };
      }
      return { banned: false, type: null, reason: '', expiresAtMs: null };
    }
  }
  if (u.isBanned === true) {
    return {
      banned: true,
      type: 'permanent',
      reason: u.banReason || 'Account banned by Cosmify Admin.',
      expiresAtMs: null
    };
  }
  return { banned: false, type: null, reason: '', expiresAtMs: null };
};

export const WORLD_CHAT_SAFETY_PROTOCOLS = [
  {
    title: 'AI Shield (All Languages)',
    desc: 'Every message & photo is scanned across all languages. Unsafe content is deleted immediately.'
  },
  {
    title: '2-Warning Permanent Ban',
    desc: '1st & 2nd violations issue strict warnings. After 2 warnings, your Cosmify ID is banned from World Chat.'
  },
  {
    title: 'No Mobile Numbers & Privacy Lock',
    desc: 'Cosmify IDs and phone numbers are hidden in World Chat. Sending mobile numbers or links is blocked.'
  },
  {
    title: 'Anti-Spam & Community Reporting',
    desc: '2-second flood cooldown plus 1-tap Report/Hide protects everyone in real time.'
  },
  {
    title: '3-Day Message History',
    desc: 'World Chat messages remain available for 3 days and are automatically deleted afterward.'
  }
];
