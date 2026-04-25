import CryptoJS from 'crypto-js';

// In a real production app, you would exchange keys using Diffie-Hellman
// For this implementation, we use a derived key from the chatId to ensure 
// messages are encrypted per-chat.
const SECRET_PREFIX = 'jojo_e2ee_';

export const encryptMessage = (text: string, chatId: string): string => {
  try {
    const key = SECRET_PREFIX + chatId;
    return CryptoJS.AES.encrypt(text, key).toString();
  } catch (error) {
    console.error('Encryption error:', error);
    return text;
  }
};

export const decryptMessage = (encryptedText: string, chatId: string): string => {
  if (!encryptedText || typeof encryptedText !== 'string') return encryptedText || '';
  
  // Quick check: encrypted strings usually don't have spaces and are base64-like
  // If it has spaces, it's definitely not one of our encrypted messages
  if (encryptedText.includes(' ')) return encryptedText;

  try {
    const key = SECRET_PREFIX + chatId;
    const bytes = CryptoJS.AES.decrypt(encryptedText, key);
    
    // If sigBytes is negative or zero, decryption definitely failed
    if (bytes.sigBytes <= 0) {
      return encryptedText;
    }

    let originalText = '';
    try {
      originalText = bytes.toString(CryptoJS.enc.Utf8);
    } catch (e) {
      return encryptedText;
    }
    
    // If toString returns empty but we had sigBytes, it might be malformed UTF-8
    if (!originalText && encryptedText) {
      return encryptedText;
    }
    
    return originalText || encryptedText;
  } catch (error) {
    // If decryption fails or toString(Utf8) throws, return original
    return encryptedText;
  }
};
