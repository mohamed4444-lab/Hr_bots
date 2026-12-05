# النسخة الاحتياطية رقم 1 (Backup Version 1)

- **تاريخ إنشاء النسخة:** 14 أكتوبر 2026 (14 October 2026)
- **الغرض:** حفظ نسخة كاملة من المشروع والأصل لضمان استرجاع الموقع والبوتات والبيانات والإعدادات إلى هذه النقطة عند حدوث أي مشكلة أو رغبة في التراجع.

## محتويات النسخة (Contents of Backup 1):
1. **src/**: الكود المصدري الكامل للموقع، بما في ذلك:
   - `src/bot_template.js` (قالب البوت الأصلي بكافة الميزات، الألعاب، الأسئلة، المشي، إلخ).
   - `src/App.tsx` و `src/components/` (واجهة لوحة التحكم والتحكم بالبوتات).
   - `src/server/` (محرك إدارة البوتات والعمليات Bot Process Manager وحلقات الحياة).
   - `src/emotes.ts` (خريطة الرقصات والإيماءات).
2. **bots/**: كافة ملفات البوتات المشغلة بصيغة CommonJS (`.cjs`).
3. **data/**: كافة بيانات البوتات ونقاط الانتقال والأدمن والـ VIP و `bots.json`.
4. **ملفات التكوين والإعدادات الأساسية:**
   - `server.ts`
   - `package.json` و `package-lock.json`
   - `tsconfig.json`
   - `vite.config.ts`
   - `metadata.json`
   - `index.html`
   - `wardrobe_bot.py`
   - `PROJECT_STRUCTURE.md`
   - `.env.example`
5. **الملف المضغوط الآمن:**
   - `backups/backup_1.tar.gz` (أرشيف كامل مضغوط وغير قابل للتعديل بالخطأ).

---

## طريقة الاسترجاع السريع عند طلب المستخدم "ارجع ل نسخة 1":
```bash
# 1. استعادة ملفات النسخة 1
cp -r backups/1/src/ .
cp -r backups/1/bots/ .
cp -r backups/1/data/ .
cp -r backups/1/assets/ . 2>/dev/null || true
cp backups/1/server.ts .
cp backups/1/package.json .
cp backups/1/package-lock.json .
cp backups/1/tsconfig.json .
cp backups/1/vite.config.ts .
cp backups/1/metadata.json .
cp backups/1/index.html .
cp backups/1/wardrobe_bot.py . 2>/dev/null || true

# أو فك الأرشيف المباشر:
# tar -xzf backups/backup_1.tar.gz -C .
```
