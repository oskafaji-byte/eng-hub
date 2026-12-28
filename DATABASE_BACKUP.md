# النسخ الاحتياطي لقاعدة Eng Hub

## المتابعة الأسبوعية على جهاز الإدارة

من PowerShell داخل مجلد المشروع، شغّل الأمر التالي مرة واحدة لتفعيل النسخ الدوري وسجل الإدارة معاً. هذا الخيار يحفظ كلمة المرور مشفرة بحساب Windows الحالي ويضيف سجل تغييرات للقاعدة. احمِ حساب الجهاز، فأي برنامج يعمل بصلاحياته قد يستطيع فك التشفير. لا ترسل كلمة المرور أو ملف الإعداد.

```powershell
.\scripts\weekly-backup.ps1 -Configure -InstallActivity
```

استخدم ‎-InstallActivity وحده لتفعيل السجل دون حفظ كلمة المرور، أو ‎-Configure وحده لإعداد النسخ. يعتمد التشغيل الأسبوعي على متابعة Codex على الجهاز نفسه. لإلغاء حفظ بيانات الدخول احذف ملف db-password.dpapi من مجلد EngHub في LocalAppData وأوقف المتابعة. تعتمد الأداة على الشهادة في EngHub-private. تحفظ ملفات المحاضرات في LectureFiles، ومعها فهرس HTML لكل نسخة. يعاد استخدام الملف عند ثبات المعرّف والرابط وتطابق البصمة المحلية، لذلك قد يفوتك استبدال محتوى الرابط نفسه. لا تحذف ملفات المجلد المشتركة بين النسخ. راقب مساحة القرص.

For weekly operation on this Windows PC run the command above once. Configure stores a DPAPI-protected database password for the current account. Programs running as that account may decrypt it. InstallActivity applies the admin activity migration. Use either switch separately if preferred. The device automation runs the script without switches. Keep the certificate in EngHub-private. LectureFiles contains shared copies and per-archive HTML indexes. Unchanged IDs and URLs with valid local hashes are reused, so in-place replacements may be missed. Monitor disk space and keep the files private.

شغّل الأداة على جهاز الإدارة فقط من مجلد المشروع. تحتاج Node.js وأدوات PostgreSQL بإصدار متوافق مع الخادم. الأداة تستخدم أدوات Laragon 17 إن توفرت، أو حدد مسار مجلد bin بمتغير ENGHUB_PG_BIN.

## إنشاء نسخة

استخدم بيانات الاتصال المباشر لقاعدة PostgreSQL الخاصة بمشروعك، أو عنوان تجميع الاتصالات بوضع الجلسة. أدخل القيم في نافذة PowerShell محلية. الاتصال البعيد يتطلب شهادة جذر موثوقة تطابق الخادم. لا تضع كلمة المرور في الكود أو الدردشة أو متغيرات VITE.

```powershell
$env:PGHOST = Read-Host 'Database host'
$env:PGPORT = '5432'
$env:PGUSER = Read-Host 'Database user'
$env:PGDATABASE = 'postgres'
$env:PGSSLROOTCERT = Read-Host 'Trusted CA certificate path'
node scripts/backup-database.mjs create
```

أدخل كلمة المرور عند طلبها. تُحفظ النسخة وملف التحقق في EngHub-private داخل مجلد المستخدم بتسمية توقيت كربلاء المقدسة. يمكنك تمرير مجلد خاص بعد create. خزّن النسخة في مكان مشفّر خارج الموقع والمستودع. الملفات غير المكتملة تحمل اللاحقة partial.

## التحقق والاسترجاع

أبقِ ملف sha256 بجانب الأرشيف. يفحص الأمر البصمة وقابلية قراءة الأرشيف دون الاتصال بقاعدة البيانات.

```powershell
node scripts/backup-database.mjs verify 'D:\Private\example.dump'
```

لا تجرّب الاسترجاع على الموقع الحي. على خادم اختبار مستقل مهيأ مسبقاً، استخدم قاعدة فارغة بأدوار وإضافات متوافقة وتجهيزات Supabase المطلوبة، ثم راجع السجلات وأعداد الصفوف. مثال لاختبار محلي بعد ضبط بيانات اتصال الاختبار واختيار اسم قاعدة جديد فارغ.

```powershell
pg_restore --host 127.0.0.1 --dbname enghub_restore_test --exit-on-error --single-transaction 'D:\Private\example.dump'
```

يغطي pg_dump بنية وبيانات قاعدة واحدة حسب صلاحيات الاتصال. لا يشمل أدوار الخادم العامة أو مفاتيح الخدمات أو محتوى ملفات التخزين الخارجي. اجمع معه نسخة الملفات من الإدارة وفهرسها. ملف البصمة يكشف التلف العرضي ولا يثبت موثوقية مصدر النسخة. لا تسترجع أرشيفاً مجهول المصدر.

# Eng Hub database backup

Use the commands above on a private admin workstation with Node.js and compatible PostgreSQL tools. Set ENGHUB_PG_BIN if needed. Use a direct database connection or session pooler with the trusted CA certificate. Enter the password privately when prompted. Never put database secrets in frontend settings.

The default archive and SHA-256 sidecar go to EngHub-private under your home directory, named in Karbala time. Use encrypted private storage. Verify the archive before a trial restore to an isolated empty database with compatible roles and extensions. Check record counts after restoration. A readable archive does not guarantee a successful restore.

This covers one accessible database. Global server roles, service secrets and external file contents are separate. Also back up hosted files and the catalog from Admin. Only restore trusted archives.

## اختبار الاستعادة المحلي

شغّل `node scripts/check-catalog-restore.mjs --app-data --verify-files --check-signup` على جهاز النسخ. يفحص بصمات أحدث أرشيف وملفاته، ويستعيد بيانات جداول public في قاعدة مؤقتة، ويتحقق من ارتباط المحاضرات بالمواد. الروابط الخارجية تُعدّ مراجع فقط. لا يشمل تشغيل خدمات Auth أو Storage أو استعادة كل الدوال والسياسات.
