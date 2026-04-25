export const getAvatarUrl = (photoURL?: string | null, displayName?: string | null, fallbackName: string = 'User', bg: string = '0ea5e9') => {
  if (photoURL) return photoURL;
  const safeName = encodeURIComponent(displayName || fallbackName);
  return `https://ui-avatars.com/api/?name=${safeName}&background=${bg}&color=fff`;
};

/**
 * تحويل صورة من URL إلى Base64
 * @param imageUrl رابط الصورة (يمكن أن يكون من Firebase Storage أو أي مصدر)
 * @returns وعد يحتوي على نص Base64 (بدون البادئة data:image/...;base64,)
 */
export const getBase64FromUrl = async (imageUrl: string): Promise<string> => {
  if (!imageUrl) return '';
  try {
    const response = await fetch(imageUrl);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        // إزالة البادئة (data:image/...;base64,) لأن الجسر الأصلي يتوقع Base64 خام
        const base64WithoutPrefix = base64.split(',')[1] || '';
        resolve(base64WithoutPrefix);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.error('Error converting image to Base64:', error);
    return '';
  }
};

/**
 * إذا كانت الصورة موجودة بالفعل كـ Base64 (مثلاً من حالة المستخدم)، يمكن استخدامها مباشرة.
 * تأكد من إزالة البادئة "data:image/png;base64," إن وجدت.
 */
export const stripBase64Prefix = (base64: string): string => {
  if (!base64) return '';
  return base64.replace(/^data:image\/\w+;base64,/, '');
};
