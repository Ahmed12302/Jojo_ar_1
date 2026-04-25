# 🚀 دليل البدء السريع - Jojo14 APK

## الطريقة الأسرع ⚡

### إذا كان لديك Android SDK مثبت محلياً:

```bash
# 1. استنساخ المشروع
git clone https://github.com/ara411711-prog/Jojo14.git
cd Jojo14

# 2. تثبيت الحزم
npm install

# 3. بناء APK
chmod +x build-apk.sh
./build-apk.sh
```

**Result:** 📦 `android/app/build/outputs/apk/debug/app-debug.apk`

---

## إذا لم يكن لديك Android SDK 🔧

### ✅ الخيار 1: استخدام GitHub Actions (الأسهل)
```bash
# عند push إلى main، سيتم بناء APK تلقائياً
git push origin main

# تحميل APK من Releases
```

### ✅ الخيار 2: استخدام Docker
```bash
docker build -t jojo14-builder .
docker run -it -v $(pwd):/workspaces jojo14-builder bash
./build-apk.sh
```

### ✅ الخيار 3: استخدام Android Studio (الأكثر أماناً)
```bash
# 1. فتح المشروع في Android Studio
open android/

# 2. اختر Build > Build Bundle(s) / APK(s)
# 3. ثم Build APKs(s)
```

---

## المتطلبات الأساسية

| العنصر | الحد الأدنى | الموصى به |
|--------|-----------|---------|
| Java | JDK 17 | JDK 21 |
| Android SDK | API 30 | API 34 |
| Node.js | 16.x | 18.x + |
| npm | 8.x | 9.x + |

---

## اختبار قبل البناء ✅

### في المتصفح:
```bash
npm run dev
# ثم افتح http://localhost:3000
```

### في صفحة الاختبار:
```
http://localhost:3000/testing
```

### في وحدة تحكم المتصفح:
```javascript
testAll()  // اختبار الأصوات والإشعارات والمكالمات
```

---

## التثبيت على جهاز Android 📱

### الطريقة 1: ADB (الأسرع)
```bash
adb devices  # تحقق من الجهاز
adb install android/app/build/outputs/apk/debug/app-debug.apk
```

### الطريقة 2: نقل يدوي
```bash
# انسخ APK إلى الجهاز
adb push android/app/build/outputs/apk/debug/app-debug.apk /sdcard/Download/

# ثم ثبّت يدوياً من الملفات
```

### الطريقة 3: Android Studio
```bash
open android/  # في Android Studio
# اختر Run > Run 'app'
```

---

## نصائح مهمة 💡

### 1. **Firebase Setup**
```
⚠️ أضف google-services.json من Firebase Console
📍 المسار: android/app/google-services.json
```

### 2. **لأول مرة فقط - طلب الصلاحيات**
```
✓ تطبيق سيطلب الصلاحيات عند أول تشغيل
✓ وافق على جميع الصلاحيات للوظائف الكاملة
```

### 3. **اختبار الأصوات والإشعارات**
```
✓ اذهب إلى الإعدادات > الاختبار
✓ اختبر الأصوات والإشعارات
✓ تحقق من ظهور FCM Token
```

---

## حل المشاكل الشائعة 🆘

### ❌ "SDK location not found"
```bash
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$PATH:$ANDROID_HOME/platform-tools
```

### ❌ "window.Android is not available"
✓ هذا طبيعي في المتصفح  
✓ سيظهر فقط عند التثبيت على جهاز Android

### ❌ الإشعارات لا تعمل
```
1. تأكد من إضافة google-services.json
2. تحقق من Firebase Console
3. اختبر من صفحة الاختبار
```

---

## ملفات مهمة 📂

```
Jojo14/
├── BUILD_APK.md              ← دليل بناء مفصل
├── SETUP_COMPLETE.md         ← ملخص التحضيرات
├── build-apk.sh              ← سكريبت البناء
├── Dockerfile                ← لبناء مع Docker
├── capacitor.config.ts       ← إعدادات Capacitor
├── android/                  ← مشروع Android
│   ├── app/
│   │   ├── src/main/java/com/jojo14/app/
│   │   │   ├── MainActivity.java
│   │   │   ├── JavaScriptBridge.java
│   │   │   ├── JojoFirebaseMessagingService.java
│   │   │   └── CallService.java
│   │   ├── google-services.json
│   │   └── build.gradle
│   └── gradle/wrapper/gradle-wrapper.properties
├── .github/workflows/build-apk.yml  ← GitHub Actions
├── src/
│   ├── pages/TestingPage.tsx ← صفحة الاختبار
│   └── utils/testUtils.ts    ← دوال الاختبار
└── public/sounds/            ← الأصوات
    ├── incoming.mp3
    ├── outgoing.mp3
    ├── message.mp3
    ├── ended.mp3
    └── offline.mp3
```

---

## 🎯 الخطوات التالية بعد البناء

1. **التثبيت على جهاز Android**
   ```bash
   adb install android/app/build/outputs/apk/debug/app-debug.apk
   ```

2. **الاختبار الشامل**
   - اختبر المكالمات الصوتية والفيديو
   - اختبر الرسائل والإشعارات
   - اختبر الأصوات والاهتزاز
   - اختبر الثيمات المختلفة

3. **إنشاء Release Build**
   ```bash
   cd android
   ./gradlew assembleRelease
   ```

4. **النشر على Google Play Store**
   - قم بإنشاء حساب Google Play Developer
   - اتبع خطوات النشر الرسمية

---

## مزيد من المساعدة 📚

```
📖 BUILD_APK.md      - دليل شامل للبناء
📖 SETUP_COMPLETE.md - ملخص العمل المنجز
📚 README.md         - معلومات عامة
🧪 TestingPage      - اختبار مدمج في التطبيق
```

---

## 🎉 تم التحضير الكامل!

التطبيق جاهز الآن للبناء والتشغيل على Android.

**آخر تحديث:** 25 أبريل 2026  
**الحالة:** ✅ جاهز للإنتاج
