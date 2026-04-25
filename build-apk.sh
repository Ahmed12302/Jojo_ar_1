#!/bin/bash

# سكريبت بناء Jojo14 APK
# This script builds the Android APK with all required configurations

set -e

echo "======================================"
echo "Jojo14 APK Build Script"
echo "======================================"

# الألوان للطباعة
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# الخطوة 1: التحقق من المتطلبات
echo -e "${BLUE}[1/6] التحقق من المتطلبات...${NC}"
if ! command -v node &> /dev/null; then
    echo -e "${RED}✗ Node.js غير مثبت. يرجى تثبيت Node.js أولاً.${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Node.js موجود${NC}"

if ! command -v java &> /dev/null; then
    echo -e "${RED}✗ Java غير مثبت. يرجى تثبيت JDK ${OpenJDK} أولاً.${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Java موجود${NC}"

if ! command -v gradle &> /dev/null && ! [ -f "android/gradlew" ]; then
    echo -e "${RED}✗ Gradle غير متاح.${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Gradle موجود${NC}"

# الخطوة 2: تثبيت الحزم
echo -e "\n${BLUE}[2/6] تثبيت npm الحزم...${NC}"
npm install
echo -e "${GREEN}✓ تم تثبيت الحزم${NC}"

# الخطوة 3: بناء التطبيق
echo -e "\n${BLUE}[3/6] بناء تطبيق React...${NC}"
npm run build
echo -e "${GREEN}✓ تم بناء التطبيق${NC}"

# الخطوة 4: مزامنة Capacitor
echo -e "\n${BLUE}[4/6] مزامنة Capacitor مع Android...${NC}"
npx cap sync android
echo -e "${GREEN}✓ تمت المزامنة${NC}"

# الخطوة 5: بناء APK
echo -e "\n${BLUE}[5/6] بناء APK...${NC}"
cd android
./gradlew clean assemble Debug
cd ..
echo -e "${GREEN}✓ تم بناء APK${NC}"

# الخطوة 6: النتائج
echo -e "\n${BLUE}[6/6] نتائج البناء...${NC}"
APK_PATH="android/app/build/outputs/apk/debug/app-debug.apk"
if [ -f "$APK_PATH" ]; then
    SIZE=$(du -h "$APK_PATH" | cut -f1)
    echo -e "${GREEN}✓ تم بناء APK بنجاح!${NC}"
    echo -e "${GREEN}📦 المسار: $APK_PATH${NC}"
    echo -e "${GREEN}📊 الحجم: $SIZE${NC}"
    echo -e "\n${YELLOW}خطوات إضافية:${NC}"
    echo "1. نسخ APK إلى جهازك:"
    echo "   scp <user>@<server>:$APK_PATH ."
    echo "2. تثبيت على جهاز Android:"
    echo "   adb install $APK_PATH"
    echo "3. أو استخدم Android Studio لتثبيته"
else
    echo -e "${RED}✗ فشل البناء${NC}"
    exit 1
fi

echo -e "\n${GREEN}======================================"
echo "✓ تم البناء بنجاح!"
echo "======================================${NC}"
