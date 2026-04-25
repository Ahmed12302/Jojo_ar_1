import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';

// ⚠️ SECURITY WARNING ⚠️
// Embedding the Service Account Private Key in the client-side code is NOT recommended for production apps.
// Ideally, this logic should reside in a secure backend (Firebase Cloud Functions).
// We are implementing this CLIENT-SIDE only per specific user request to avoid external scripts.

export const SERVICE_ACCOUNT = {
    "type": "service_account",
    "project_id": "gen-lang-client-0450684743",
    "private_key_id": "90950ff56b6c0851a3d04e8dea59b0ad95ec1661",
    "private_key": `-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQD05O/+kyuhs5cI\nRYfZtLEfUQCd2MWcpwFNgyKnUOLvju1fh+wBZp8WHQw4UnJ3EZ0HsOy2PHtsdFjz\n26tfmq+5GE52wWAdQwLiJAQKPxIPVMFGba9iEpJm/NCAlOVNj1PGRhaEGaRrstCU\nGzQzcpkvOGtrXVHGuACC8GN500Y0ywf5aBJS8i2eq4EhjXYGYUnfzC7IiCr+XuqU\nNGrXNnxU6wwK0WfQ70C7LDnFTWEhwIh/fk1Su7xTw6qjfRFxVk/iDQQMFBbJnqFp\nnN3sQx2UpMtS6vAOld1vVpuv8SB1nXZsKFZnoTyX+1/xtywwkn92Gd1BWPA97nnq\nVhOLNCpTAgMBAAECggEADlAQxr548TQosCqAJ9CZa8zZ4F/V1fzcwFgiSBGuKJog\nKy2966ucVBOtZN+V2Qw8xUEpVIi6HfG6SAroYJ6hPEMFsvVpMTpWioRqo3WGfdSb\na8HDElRLi1OllR5DPSbuLMtD3Z7o5bui2I5FU+fdAc4UD/5U1BD71qtHLjpu3kgN\nouAogmL9zJ1FaZQAJXson5s2BYwyCnPStbRcQxwuCeaTIuQ7vntC1m+9T/8yY0Nc\n0+hilQH7R+6epibiI4iDg8zxnvss1xcpE4/hMmg9Ee3We2Ts5pR2gzk4gr2q5GB2\nsvT/GAZy7hUVayo2gtHl9N8lID03MaMvpp+r97ta4QKBgQD/f+9ctnLURgGAN2Bk\n54rzxwCy4RkjRamugbYqjS10lNfQoD9mD5dY5A/xx5JqUHNdkT2PUYO4zvYuUt6g\nWUUdjCdi9MWHq3o2HphtXNYCf2QJxShVL6/eZNHLfd7h/z7VwTvNlNhq1NeRs/r9\nP4roeqOASpoufkrNX8+ewseAFQKBgQD1X6/I9Q8+VTZqBO4z0HAITmOboQM0MNl6\nOQ197ZTZqpvGabvrCmT+X+TreErJvVMemvOoS4ppl55p2tjuqPsSHmlpJR4Hdiyo\nS1+hGh6UgLiwcBYmJrj4rxr2lLpetmJRTjbo4k1DHk2LY4gN1idGesv4aFy30ajb\nvWdiwg2yxwKBgQC9yiDZ88U0nZP71CbMjZqQHyELv13W76ZttHjG/vvm/7GYjZDK\nlYZNR4v4g9DlHEG2HW9nCJwaKdKA8png7q8CldukDEK21s//Z5a+lhl63XpIL6YY\nMUYooyecSzHHGr1oNxPfUFO6d8RxvQoSGKNssbzGTaReKP4TtLobKoDbSQKBgQDF\nfMUTfcFODvFjtSIuy8VPuh/LY3UbrXFsQL0OLIjQA9OqhvE7RDtyzKWHq2KuKlXa\n3SXcvyfgwqo6Umyk8ZZZx+ZZPQmFQeTBcyC9njMcnNmJED2TaTkY1n5iFeRGVI6f\nF89z8qfyrFIHLQ2U7VbhD/ZYsU5mmDVK3o92We8CgwKBgGFI1GnvBxsc2/GzZ8pA\nvVf12TxO/lJENbfApKa00oKoMWLon31C9vINmSFfFme0NkeF4eQdbjWPj8E254ga\nl5qgkehfsm0gzv3b/tTIr31VaYCHlrr3KoqNbNODvHDRXkjRw4bpatgRsq+Oi0tC\nCCMTan6ux73lZAN2Kf/+1XtL\n-----END PRIVATE KEY-----\n`,
    "client_email": "firebase-adminsdk-fbsvc@gen-lang-client-0450684743.iam.gserviceaccount.com",
    "client_id": "104459104636351341156",
    "auth_uri": "https://accounts.google.com/o/oauth2/auth",
    "token_uri": "https://oauth2.googleapis.com/token",
    "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
    "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-fbsvc%40gen-lang-client-0450684743.iam.gserviceaccount.com",
    "universe_domain": "googleapis.com"
};

// Helper: Convert string to base64 url safe
function base64Url(str: string) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Helper: Convert array buffer to base64 url safe
function arrayBufferToBase64Url(buffer: ArrayBuffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Helper: Parse PEM to ArrayBuffer
function str2ab(str: string) {
    // Remove all non-base64 characters just in case
    let b64 = str.replace(/[^A-Za-z0-9+/=]/g, '');
    
    // Add padding if missing
    while (b64.length % 4 !== 0) {
        b64 += '=';
    }
    
    try {
        const binaryString = window.atob(b64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        return bytes.buffer;
    } catch (e) {
        console.error("Original string length:", str.length, "Cleaned string length:", b64.length);
        console.error("Cleaned string starts with:", b64.substring(0, 20), "ends with:", b64.substring(b64.length - 20));
        throw e;
    }
}

let cachedAccessToken: string | null = null;
let tokenExpiry: number = 0;

export const getFcmV1AccessToken = async (): Promise<string | null> => {
    // Return cached if valid (with 5 min buffer)
    if (cachedAccessToken && Date.now() < (tokenExpiry - 300000)) {
        return cachedAccessToken;
    }

    try {
        const now = Math.floor(Date.now() / 1000);

        // 1. JWT Components (Strictly compact JSON)
        const header = '{"alg":"RS256","typ":"JWT"}';
        const claimSet = JSON.stringify({
            iss: SERVICE_ACCOUNT.client_email,
            scope: "https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/cloud-platform",
            aud: SERVICE_ACCOUNT.token_uri,
            exp: now + 3600,
            iat: now
        });

        const encodedHeader = base64Url(header);
        const encodedClaimSet = base64Url(claimSet);
        const data = `${encodedHeader}.${encodedClaimSet}`;

        // 2. Prepare & Import Key
        const pemContents = SERVICE_ACCOUNT.private_key
            .replace(/\\n/g, '')
            .replace(/-----BEGIN PRIVATE KEY-----/, '')
            .replace(/-----END PRIVATE KEY-----/, '')
            .replace(/\s/g, '');

        const binaryKey = str2ab(pemContents);
        const key = await window.crypto.subtle.importKey(
            "pkcs8",
            binaryKey,
            { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
            false,
            ["sign"]
        );

        // 3. Sign
        const encoder = new TextEncoder();
        const signature = await window.crypto.subtle.sign(
            "RSASSA-PKCS1-v1_5",
            key,
            encoder.encode(data)
        );

        const signedJwt = `${data}.${arrayBufferToBase64Url(signature)}`;

        // 4. Token Exchange
        const response = await fetch(SERVICE_ACCOUNT.token_uri, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                assertion: signedJwt
            }).toString()
        });

        const json = await response.json();

        if (json.access_token) {
            cachedAccessToken = json.access_token;
            tokenExpiry = Date.now() + (json.expires_in * 1000);
            console.log("[FCM] Generated Access Token Successfully");
            return cachedAccessToken;
        } else {
            console.error("[FCM] Token Generation Error:", json);
            return null;
        }

    } catch (e) {
        console.error("[FCM] JWT Cryptography Error:", e);
        return null;
    }
};

const sendFcmMessage = async (token: string, messagePayload: any) => {
    try {
        const accessToken = await getFcmV1AccessToken();
        if (!accessToken) {
            throw new Error("Failed to get FCM Access Token");
        }

        const url = `https://fcm.googleapis.com/v1/projects/${SERVICE_ACCOUNT.project_id}/messages:send`;
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                message: {
                    token: token,
                    ...messagePayload
                }
            })
        });

        if (!response.ok) {
            const errorData = await response.json();
            console.error('[FCM] Error sending message:', errorData);
            return { success: false, error: errorData };
        }

        return { success: true };
    } catch (error) {
        console.error('[FCM] Error sending message:', error);
        return { success: false, error };
    }
};

export const notificationService = {
  async registerToken(userId: string, token: string) {
    if (!token || token === '') {
      console.warn('FCM Token is empty, skipping registration');
      return { success: false, error: 'Token is empty' };
    }
    
    // Cache the token locally so the UI can display it immediately
    localStorage.setItem('fcm_token', token);
    
    try {
      // Save directly to the user's Firestore document
      await updateDoc(doc(db, 'users', userId), {
        fcmToken: token
      });
      console.log('✓ FCM Token registered successfully:', token.substring(0, 20) + '...');
      return { success: true };
    } catch (err) {
      console.error('✗ Error saving FCM token:', err);
      return { success: false, error: err };
    }
  },

  getSavedToken() {
    return localStorage.getItem('fcm_token');
  },

  async _getTargetTokens(targetUserId: string): Promise<string[]> {
    try {
      const userDoc = await getDoc(doc(db, 'users', targetUserId));
      if (!userDoc.exists()) return [];
      
      const token = userDoc.data()?.fcmToken;
      return token ? [token] : [];
    } catch (e) {
      console.error("Error getting target token:", e);
      return [];
    }
  },

  async sendCallNotification(targetUserId: string, callerName: string, callerId: string, roomId: string, callType: 'audio' | 'video', avatarBase64?: string) {
    // Priority 1: Use Android Bridge (Consistent with FCMManager.java provided by user)
    if (window.Android && typeof window.Android.sendCallNotification === 'function') {
      try {
        console.log('[NotificationService] Using Android Bridge for call notification:', targetUserId);
        window.Android.sendCallNotification(targetUserId, callerName, roomId, callType, avatarBase64 || '');
        return { success: true };
      } catch (e) {
        console.error('[NotificationService] Android Bridge call failed, falling back:', e);
      }
    }

    const tokens = await this._getTargetTokens(targetUserId);
    if (!tokens.length) return { success: false, error: 'No token found' };

    return sendFcmMessage(tokens[0], {
      data: {
        type: 'incoming_call', // Matched with FCMManager.java
        caller_name: String(callerName || 'مستخدم jojo'),
        caller_id: String(callerId),
        room_id: String(roomId),
        call_type: String(callType),
        caller_avatar: String(avatarBase64 || '')
      },
      android: {
        priority: 'high'
      }
    });
  },

  async cancelCall(targetUserId: string, reason: string = 'cancelled') {
    // Priority 1: Use Android Bridge
    if (window.Android && typeof window.Android.cancelCallNotification === 'function') {
      try {
        window.Android.cancelCallNotification(targetUserId);
        return { success: true };
      } catch (e) {}
    }

    const tokens = await this._getTargetTokens(targetUserId);
    if (!tokens.length) return { success: false, error: 'No token found' };

    return sendFcmMessage(tokens[0], {
      data: {
        type: 'cancel_call', // Matched with FCMManager.java
        reason: String(reason)
      },
      android: {
        priority: 'high'
      }
    });
  },

  async sendFriendRequestNotification(targetUserId: string, senderName: string) {
    const tokens = await this._getTargetTokens(targetUserId);
    if (!tokens.length) return { success: false, error: 'No token found' };

    return sendFcmMessage(tokens[0], {
        notification: {
            title: 'طلب صداقة جديد',
            body: `أرسل لك ${senderName} طلب صداقة`
        },
        data: {
            type: 'friend_request',
            sender_name: String(senderName),
            channel_id: 'friends'
        },
        android: {
            priority: 'high',
            notification: {
                channel_id: 'friends'
            }
        }
    });
  },

  async sendFriendAcceptNotification(targetUserId: string, senderName: string) {
    const tokens = await this._getTargetTokens(targetUserId);
    if (!tokens.length) return { success: false, error: 'No token found' };

    return sendFcmMessage(tokens[0], {
        notification: {
            title: 'تم قبول طلب الصداقة',
            body: `وافق ${senderName} على طلب الصداقة الخاص بك`
        },
        data: {
            type: 'friend_accepted',
            sender_name: String(senderName),
            channel_id: 'friends'
        },
        android: {
            priority: 'normal',
            notification: {
                channel_id: 'friends'
            }
        }
    });
  },

  async sendGenericNotification(targetUserId: string, title: string, body: string, data: any = {}, avatarBase64?: string) {
    // Priority 1: Use Android Bridge (This routes through Java FCMManager)
    if (window.Android) {
      if ((data.type === 'new_message' || data.type === 'message') && typeof window.Android.sendMessageNotification === 'function') {
        try {
          // FCMManager.java expects extraData as a JSONObject
          const extraDataStr = JSON.stringify(data);
          // AndroidInterface.sendNotification signature: sendNotification(String userId, String title, String body, String dataJson)
          // We cast around this to match the newly verified signature
          (window.Android as any).sendNotification(targetUserId, title, body, extraDataStr);
          return { success: true };
        } catch (e) {
            console.error("Bridge sendNotification failed", e);
        }
      } else if (typeof window.Android.sendNotification === 'function') {
        try {
          // Fallback if sendMessageNotification is missing but we want to send notification
          const extraDataStr = JSON.stringify(data);
          (window.Android as any).sendNotification(targetUserId, title, body, extraDataStr);
          return { success: true };
        } catch (e) {
            console.error("Bridge sendNotification failed", e);
        }
      }
    }

    // Default FCM Web Fallback
    const tokens = await this._getTargetTokens(targetUserId);
    if (!tokens.length) return { success: false, error: 'No token found' };

    // Ensure all data values are strings for FCM direct fallback
    const stringifiedData: Record<string, string> = { 
        type: 'message', // Matched with FCMManager.java
        title,
        body
    };
    if (avatarBase64) {
      stringifiedData.sender_avatar = avatarBase64;
    }
    for (const [k, v] of Object.entries(data)) {
        stringifiedData[k] = String(v);
    }

    return sendFcmMessage(tokens[0], {
        data: stringifiedData,
        android: {
            priority: data.type === 'test' ? 'high' : 'normal'
        }
    });
  },

  async sendAdminNotification(title: string, body: string, data: any = {}) {
    try {
      const { collection, query, where, getDocs } = await import('firebase/firestore');
      const q = query(collection(db, 'users'), where('role', '==', 'admin'));
      const snapshot = await getDocs(q);
      
      const promises = snapshot.docs.map(docData => {
        const token = docData.data().fcmToken;
        if (token) {
          // Since we already have the token, we can send directly
          // but calling sendGenericNotification is fine too (it will just fetch the token again, which is okay but we can optimize).
          const channelId = data?.type === 'new_message' ? 'messages' : 'default';
          const stringifiedData: Record<string, string> = { channel_id: channelId };
          for (const [k, v] of Object.entries(data)) {
              stringifiedData[k] = String(v);
          }
          return sendFcmMessage(token, {
              notification: { title, body },
              data: stringifiedData,
              android: {
                  priority: 'normal',
                  notification: { channel_id: channelId }
              }
          });
        }
        return Promise.resolve();
      });
      
      await Promise.all(promises);
    } catch (error) {
      console.error("Error sending admin notification:", error);
    }
  },

  // دالة للحصول على FCM Token من جانب Android
  getAndroidFCMToken(): Promise<string> {
    return new Promise((resolve) => {
      if (window.Android && typeof window.Android.getFCMToken === 'function') {
        try {
          const token = window.Android.getFCMToken();
          if (token && token !== '') {
            console.log('✓ Got FCM Token from Android:', token.substring(0, 20) + '...');
            resolve(token);
          } else {
            console.warn('FCM Token from Android is empty');
            resolve('');
          }
        } catch (error) {
          console.error('Error getting FCM Token from Android:', error);
          resolve('');
        }
      } else {
        console.warn('Android bridge not available');
        resolve('');
      }
    });
  }
}
