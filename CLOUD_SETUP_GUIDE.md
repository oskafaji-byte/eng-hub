# دليل النشر السحابي المجاني (Cloud Deployment Guide)

هذا المشروع مصمم ليعمل **أونلاين بالكامل مجاناً** بدون الحاجة لتشغيل حاسوبك كخادم، ويوفر **أكثر من 11 جيجابايت** مجانية قابلة للتوسع:

## 1. قاعدة البيانات والمستخدمين (Supabase - مجاني)
1. أنشئ حساباً مجانياً على [supabase.com](https://supabase.com) وأنشئ مشروعاً جديداً (`New Project`).
2. افتح **SQL Editor** داخل لوحة تحكم Supabase، وانسخ محتوى الملف `supabase/schema.sql` وشغّله (`Run`).
3. من قائمة **Project Settings -> API** انسخ:
   - `Project URL`
   - `anon public key`
4. ضع هذه القيم في ملف `.env` (أو في إعدادات البيئة على Cloudflare Pages).

## 2. تخزين المحاضرات والملفات الكبيرة (Cloudflare R2 - 10 جيجابايت مجاناً)
1. أنشئ حساباً مجانياً على [dash.cloudflare.com](https://dash.cloudflare.com).
2. من القائمة الجانبية اختر **R2 Object Storage** وأنشئ Bucket جديداً (مثلاً: `enghub-lectures`).
3. تمنحك R2 مساحة **10 GB مجاناً** و**بدون رسوم على عدد مرات التحميل (Zero Egress)** مهما زاد عدد الطلاب.
4. يمكنك أيضاً استخدام **Supabase Storage** (1 GB مجاناً) كبداية سريعة قبل ربط R2.

## 3. استضافة الموقع (Cloudflare Pages - مجاني وبحماية من الضغط)
1. ارفع مجلد المشروع إلى حسابك على **GitHub**.
2. في لوحة **Cloudflare -> Workers & Pages -> Create -> Pages -> Connect to Git**.
3. اختر المستودع واضبط الإعدادات:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. أضف متغيرات البيئة (`VITE_SUPABASE_URL` و `VITE_SUPABASE_ANON_KEY`).
5. اضغط **Deploy**! ستحصل فوراً على رابط `https://your-site.pages.dev` محمي بشبكة Cloudflare ضد الضغط وكثرة الطلبات.
