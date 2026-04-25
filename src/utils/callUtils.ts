import { ref, set } from 'firebase/database';
import { auth, rtdb } from '../firebase';
import { getBase64FromUrl } from './imageUtils';

/**
 * بدء مكالمة أصلية (Java Native) عبر CallActivity.
 * يكتب طلب المكالمة في Firebase ثم يفتح CallActivity للمتصل مباشرة.
 *
 * @param targetUserId - معرف المستخدم الذي تريد الاتصال به
 * @param callType - 'audio' أو 'video'
 * @param targetName - اسم المستخدم المستهدف (للعرض)
 * @param targetAvatarUrl - رابط صورة المستخدم المستهدف (اختياري)
 */
export const startNativeCall = async (
  targetUserId: string,
  callType: 'audio' | 'video',
  targetName?: string,
  targetAvatarUrl?: string
) => {
  console.log('[NativeCall] startNativeCall called with', targetUserId, callType);
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  // إنشاء roomId فريد
  const roomId = `call_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

  // تجهيز صورة المتصل بصيغة Base64
  let callerAvatarBase64 = '';
  if (currentUser.photoURL) {
    try {
      callerAvatarBase64 = await getBase64FromUrl(currentUser.photoURL);
    } catch (e) {
      console.error('[NativeCall] Failed to get base64 for avatar', e);
    }
  }

  // 1. كتابة طلب المكالمة في Firebase (حتى يستقبلها CallManager على جهاز المستقبل)
  try {
    await set(ref(rtdb, `calls/${targetUserId}/incoming`), {
      roomId,
      callerId: currentUser.uid,
      callerName: currentUser.displayName || 'مستخدم',
      callerAvatar: callerAvatarBase64,
      callType,
      timestamp: Date.now(),
    });
  } catch (error) {
    console.error('[NativeCall] RTDB set error:', error);
    // Ignore error and continue to start the native call anyway,
    // in case it's a permission issue but signaling works.
  }

  // 2. فتح CallActivity على جهاز المتصل مباشرة
  if (window.Android && typeof window.Android.startNativeCall === 'function') {
    window.Android.startNativeCall(
      roomId,
      targetUserId,
      currentUser.displayName || 'مستخدم',
      callerAvatarBase64,
      callType
    );
  } else {
    // For debugging in web view if window.Android is missing
    alert('window.Android.startNativeCall is not available');
  }
};
