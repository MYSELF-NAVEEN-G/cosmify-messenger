import { storage } from '../firebase';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';

/**
 * Compresses and resizes an image File using an HTML5 Canvas.
 * Returns a Blob and a Data URL suitable for both fast Storage upload and Firestore fallback.
 */
export const compressImage = (file, { maxDim = 1200, quality = 0.8 } = {}) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Image compression failed.'));
              return;
            }
            resolve({ blob, dataUrl });
          },
          'image/jpeg',
          quality
        );
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
};

/**
 * Uploads an image to Firebase Storage, and if Storage is unavailable/unconfigured/unauthorized
 * (common on Spark plan without Storage enabled), automatically falls back to a compact
 * Firestore-safe compressed Data URL.
 */
export const uploadImageWithFallback = async (file, storagePath, onProgress) => {
  // 1. First compress for fast upload (max 1200px)
  const { blob, dataUrl: standardDataUrl } = await compressImage(file, { maxDim: 1200, quality: 0.82 });

  // 2. Try Firebase Storage if initialized
  if (storage) {
    try {
      const storageRef = ref(storage, storagePath);
      const url = await new Promise((resolve, reject) => {
        const task = uploadBytesResumable(storageRef, blob);
        const timeoutId = setTimeout(() => {
          task.cancel();
          reject(new Error('storage/timeout'));
        }, 12000);

        task.on(
          'state_changed',
          (snap) => {
            if (snap.totalBytes > 0) {
              onProgress?.(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
            }
          },
          (err) => {
            clearTimeout(timeoutId);
            reject(err);
          },
          async () => {
            clearTimeout(timeoutId);
            try {
              const downloadUrl = await getDownloadURL(task.snapshot.ref);
              resolve(downloadUrl);
            } catch (err) {
              reject(err);
            }
          }
        );
      });

      onProgress?.(100);
      return url;
    } catch (storageErr) {
      console.warn('Firebase Storage unavailable, using compressed inline fallback:', storageErr?.code || storageErr?.message);
    }
  }

  // 3. Fallback: ensure data URL fits comfortably inside Firestore's 1MB doc limit (< 700KB)
  onProgress?.(85);
  if (standardDataUrl.length <= 700_000) {
    onProgress?.(100);
    return standardDataUrl;
  }

  const { dataUrl: compactDataUrl } = await compressImage(file, { maxDim: 800, quality: 0.65 });
  if (compactDataUrl.length <= 850_000) {
    onProgress?.(100);
    return compactDataUrl;
  }

  const { dataUrl: smallDataUrl } = await compressImage(file, { maxDim: 540, quality: 0.55 });
  onProgress?.(100);
  return smallDataUrl;
};

/**
 * Uploads an audio Blob to Firebase Storage, falling back to a base64 data URL
 * if Storage is unavailable and the audio fits within Firestore document limits.
 */
export const uploadAudioWithFallback = async (blob, storagePath) => {
  if (storage) {
    try {
      const storageRef = ref(storage, storagePath);
      const url = await new Promise((resolve, reject) => {
        const task = uploadBytesResumable(storageRef, blob);
        const timeoutId = setTimeout(() => {
          task.cancel();
          reject(new Error('storage/timeout'));
        }, 12000);

        task.on(
          'state_changed',
          null,
          (err) => {
            clearTimeout(timeoutId);
            reject(err);
          },
          async () => {
            clearTimeout(timeoutId);
            try {
              resolve(await getDownloadURL(task.snapshot.ref));
            } catch (err) {
              reject(err);
            }
          }
        );
      });
      return url;
    } catch (storageErr) {
      console.warn('Audio Storage unavailable, checking inline fallback:', storageErr?.code || storageErr?.message);
    }
  }

  return new Promise((resolve, reject) => {
    if (blob.size > 650_000) {
      reject(new Error('Voice note is too long without Firebase Storage enabled.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to encode audio.'));
    reader.onloadend = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
};

