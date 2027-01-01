// Synchronous salted PIN hashing that works across HTTPS, localhost, and LAN HTTP origins.

const mixHash = (input, seed) => {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
  }
  return (h >>> 0).toString(16).padStart(8, '0');
};

export const isValidPinFormat = (pin) => /^\d{4}$/.test(String(pin || ''));

export const hashPin = (pin, userId = '') => {
  const cleanPin = String(pin || '').trim();
  const salt = String(userId || 'cosmify').trim();
  const payload = `cosmify:pin:v1:${salt}:${cleanPin}`;
  const partA = mixHash(payload, 0x811c9dc5);
  const partB = mixHash(`${cleanPin}:${payload}:lock`, 0x9e3779b9);
  const partC = mixHash(`${salt}:${partA}:${partB}`, 0x243f6a88);
  return `v1:${partA}${partB}${partC}`;
};

export const verifyPin = (pin, storedHash, userId = '') => {
  if (!storedHash || !isValidPinFormat(pin)) return false;
  return hashPin(pin, userId) === storedHash;
};
