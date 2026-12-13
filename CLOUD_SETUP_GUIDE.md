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

## 4. ????? ??????? ??????? ???????

??????? ?????? ?? 45 MiB ????? ?? ??????? ?????? ??? R2? ??? 512 MiB ?????. ??????? ???? ????? ??????? ?????? ??????? ??????? ?????? ?? ?? ????? ?????? ??? ????? ???????. ??????? ?????? ?????? ???? ????? ???????.

### ????? Cloudflare Pages ?R2

1. ?? Cloudflare Pages ???? ????? R2 ???? `MATERIALS_BUCKET`. ?????? ??? ??????? ?? ??????? ?????? ??????? ??? ?????.
2. ???? ????? R2 S3 ??????? ????? ?????? ???????? ??????? ???????. ??? `R2_ACCESS_KEY_ID` ?`R2_SECRET_ACCESS_KEY` ?`R2_UPLOAD_PASSPHRASE` ?????? ?? ??????? **Production**. ???? ????? ???????? ?????? ?????? ??? ?? ????? ??? ???????. ??? ?????? ?????? ??????? ????? ?? ???? ???????? ???? ????? ????? ??????? ??? ??? ????? ???????.
3. ??? `R2_ACCOUNT_ID` ?`R2_BUCKET_NAME` ?`R2_PUBLIC_BASE_URL` ?? ??????? Pages Functions. ????? ??????? ??? ?? ???? HTTPS ???? ???? ????? ?? ???? ???????. ????? ????? ??????? ??????? ??? ??? ???? ??????.
4. ??? ????? CORS ??? ????? R2. ?????? ????? ?????? ?????? ?? `AllowedOrigins`.

```json
[
  {
    "AllowedOrigins": ["https://eng-hub-dws.pages.dev"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

5. ???? ?? ??? ???????? ??? ????? ????? `functions/api/r2-upload.js` ???????? ??? `dist`. ??? ????? ???? ??? 200 MiB ?? ???? ???????? ???? ????? ?? ???? ????????? ?? ???? ???? ???????? ????? ?? ??? ?????? ?? R2.

For files above 45 MiB, enter the upload passphrase in the password field inside the upload form. The upload does not use a browser prompt.

## 5. Lecture ordering and search

Administrators can order each subject manually with the drag handle (mouse, touch, or up/down arrow keys), or choose date, size, or name in either direction. Saving a shared order requires the existing large-file passphrase. The Pages Function stores each subject's order in the existing MATERIALS_BUCKET binding. Students see the saved order when opening the subject. The subject search matches title, description, and tags and combines with the category filter. Deployment uses the existing Cloudflare bindings and secrets.

## 6. File size totals

Lecture cards show recorded file sizes. Subject cards and subject pages show the sum of known sizes. The stage overview shows totals for the selected stage, its semesters, and all stages. Search does not change these totals. External links and files without a recorded size do not contribute.

Lecture cards use a compact layout, with management controls at the bottom left. Drag targets are identified by the lecture card so releasing over another card saves the move to the ordering draft. Use Save order to publish the draft.

## 7. Mobile navigation

At widths up to 1024px the sidebar opens as a drawer from the top-bar arrow. It closes after selecting a section, by its close arrow, by tapping outside, or by pressing Escape. The drawer scrolls independently so account details and sign-out remain reachable on short screens.

The content panel scrolls independently of the top bar and sidebar. Its vertical scrollbar stays next to the lesson grid, with the mobile navigation occupying its own row below the scrolling content.

The vertical scrollbar sits at the left edge of the full content area. The centered inner layout retains the selected language direction.

The mobile top bar starts collapsed. Its down arrow shows the department, cloud status, notifications, language, theme, and sign-out controls. The sidebar arrow remains available in the collapsed row.

The subject header combines the title, total file size, search, category, sorting, and upload controls in one desktop row. On mobile, the filter button expands search, category, and sorting only when needed.

Both course toolbars remain sticky below the app header while their cards scroll. The overview uses compact stage and semester selectors. Its details button shows the storage totals and exposes search on mobile.

## 8. Subject card management

Administrators add, edit, and delete subjects through the Pages Function using the existing large-file upload passphrase. Only empty subjects can be deleted. The database checks the subject under a row lock before deleting.

Configure `SUPABASE_SERVICE_ROLE_KEY` as a Production secret in Cloudflare Pages. The Function uses `SUPABASE_URL`, or the existing `VITE_SUPABASE_URL` if present. Keep the service key server-side and do not prefix it with `VITE_`. Deploy the Pages Function and confirm that a valid passphrase can write and a missing or wrong passphrase is rejected. Apply the migrations `20261203203000_delete_empty_subject.sql` and `20261203204500_protect_subject_writes.sql` in that order. The second migration removes direct subject writes from anonymous and authenticated clients while keeping subject reads available.

## 9. Division representative label

The Arabic interface displays «ممثل الشعبة» on the sign-in screen, in sign-in messages, and as the account role label. Supabase accounts continue to use the role identifier `chapter_representative`.

## 10. Staff accounts, permissions, and presence

The cloud sign-in screen has separate entries for ordinary users, administrators, division representatives (ممثل الشعبة), and teachers (الأساتذة). Ordinary users enter an existing invitation code only and start at the configured default stage. The existing code records, usage limits, and admin code manager are retained. Representatives and teachers enter the username and password issued by the administrator. Usernames map to internal Supabase Auth addresses under `login.eng-hub-dws.pages.dev` and require no mailbox. The local demo administrator PIN applies only when Supabase is unconfigured.

### Cloud rollout

1. In Supabase Authentication, create and auto-confirm an account such as `admin@login.eng-hub-dws.pages.dev` to sign in to Eng-Hub as `admin`. An existing confirmed administrator Auth account can still sign in with its email. Disable public sign-ups in Supabase Auth because accounts are provisioned by administrators. Keep the email/password provider enabled for password authentication. Set the first administrator's server-managed metadata from the SQL Editor. Replace the example UUID with the Auth user ID, and set the administrator's visible name and default stage.

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) ||
     '{"enghub_role":"admin","enghub_name":"Eng-Hub Admin","enghub_stage":1}'::jsonb
   where id = '00000000-0000-0000-0000-000000000000'::uuid;
   ```

2. Verify that Cloudflare Pages Production has `SUPABASE_SERVICE_ROLE_KEY` as a server-side secret and `SUPABASE_URL` (or `VITE_SUPABASE_URL`). The browser also needs the existing `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Remove `VITE_ADMIN_PASSCODE` from cloud build settings. The legacy cloud administrator PIN is replaced by the Supabase administrator login. If staff Auth accounts already exist, select them in the admin panel and assign usernames before distributing credentials. Supabase password settings must allow the requested eight-character reset value.
3. Apply `20261205170000_staff_accounts_and_presence.sql` after the existing Supabase migrations and coordinate the Pages release with it. The migration replaces the public announcement and invitation-code policies. Apply it in coordination with the production switch because legacy clients read codes directly. Older PIN-based cloud clients will lose announcement writes as soon as it is applied.
4. In the deployed app, sign in as the administrator and verify that the existing invitation codes appear in the admin panel. Create one representative and one teacher. Verify invite-code-only entry, staff username entry, password reset followed by required change, and grant and revoke operations. Check the activity count with different signed-in accounts and two tabs of the same browser profile.

### Account management and permissions

New and replacement passwords must contain at least eight characters.

The administrator can create representative and teacher accounts, adjust their role, name, and stage, and set a replacement password. Blank password fields retain the current password on edits. Resetting an individual staff password sets it to `eng12345` and requires a new password at next sign-in. Supabase suspends staff announcement grants while the temporary password is set. Staff and administrators can change their own password from the sidebar. Ordinary users do not need a Supabase Auth account. Supabase validates and atomically increments the invite usage counter at sign-in. Codes can be created and disabled in the admin panel. Existing passwords are never displayed or returned. The Pages `/api/accounts` Function verifies Supabase identity before privileged operations.

New staff accounts start with both grants off. Administrators can independently grant publication and grant editing, pinning, and deletion of announcements. Resending requires both grants. Grants apply to the announcements area. Stage is the account's default stage and does not scope these grants. Material ordering and subject administration remain administrator workflows. Supabase checks live account metadata on announcement writes, including for an already signed-in account. The app refreshes the visible grants while active.

The admin panel contains Arabic source text. Keep source edits in UTF-8, including when restoring file content from Git on Windows.

The department settings form groups college and department names, stages and the default stage, and subject categories into three collapsible sections. Opening a section keeps unsaved edits in the same form. Stage and category controls use six columns on wide panels and three columns on narrow panels.

### Header counts

Active signed-in pages report activity every 30 seconds while visible. The online number covers identities seen within the last 90 seconds. Administrators and staff are counted once per cloud account across devices. Ordinary users are counted once per browser profile using a persistent random identifier after redeeming an invite. The total combines registered administrator and staff accounts with ordinary browser profiles seen since rollout. The header shows a dash when a reading is unavailable.

## Announcement expiration and storage indicator

Apply `supabase/migrations/20261206120000_announcement_expiration.sql` after the staff accounts migration and before deploying the updated frontend. The nullable `announcements.expires_at` timestamp represents a future deadline when set and open-ended visibility when null. Existing announcements remain open-ended. The editor interprets dates and times in the device's local timezone and stores them as UTC timestamps.

At the deadline, the app removes the announcement from the regular list, unread counts, and live toasts. Users with announcement management permission can still edit expired notices and reopen them. Resending preserves the existing deadline and requires an active notice. The SQL function preserves the deadline within the existing transactional resend operation. Expiration controls visibility in the app. Database read permissions stay governed by the existing announcement policies.

Check by creating one open-ended notice and a second with a near-future deadline. Keep the page open in a regular viewer session and verify that the timed notice disappears at expiration while the open-ended notice stays. Reload to check persistence. With management permission, reopen the expired notice and confirm it returns to the regular list.

The administration panel omits the duplicate storage card. The existing toolbar indicator still shows capacity, remaining space, and file count.

## Staff account settings in the administration panel

Cloud administrators open the staff account editor using the Manage accounts button next to College and department, Stages, and Subject categories. The editor is collapsed by default and loads accounts on first open. Its form stays mounted while switching sections, preserving edits in progress. Account submission and platform settings submission use independent forms.

On 2026-12-06, Supabase production was checked for the staff setup and the existing resend function. The expiration migration was applied in the SQL Editor as one transaction, and the production schema check confirmed the new column.

The new-announcement form puts the title, priority, stage, pin, expiration, and actions in the first row on wide layouts. The details field spans the full width below those controls and can be resized vertically. The first row wraps on narrow screens.


## File-based AI summaries

Summary and tutor requests attach the actual PDF or supported image bytes, using a readable offline cache when the original download fails. The browser checks for a PDF signature and enforces a 50 MB PDF limit and a 12 MiB image limit before sending Gemini the file. An unavailable, unsupported, oversized, or unreadable attachment produces an error in the active language. Gemini is instructed to use the file as evidence, flag unreadable content, and identify partial coverage. Successful regeneration replaces the saved summary through the existing app flow. Previously saved summaries can be regenerated individually.

## Release workflow

For Eng-Hub changes requested by the project owner, run the relevant checks and publish the scoped changes automatically through GitHub and Cloudflare Pages unless the owner asks to keep them local. Wait for the Cloudflare preview check before merging. Verify the production deployment and report its status. Apply any required database migration in the release order described above.

### Lecture discussions and exercise review

Apply `supabase/migrations/20261212163000_material_discussions.sql` after the
existing study migrations and coordinate it with the frontend release. The
migration imports the existing lecture comments into the new archive and
closes the old public comment policies. New discussion RPCs enforce mode,
lecture and stage access, posting limits, and administrator controls.

In administration, open **Manage lecture discussions** and select the desired
mode, allowed stages, and lectures. The initial mode is disabled and images
are off. Invited students can use their existing browser identity. Existing
invited devices without an assignment use the discussion default stage.
Assign a dedicated stage to an invitation before it is redeemed to give the
device that stage. The lecture and device stages must both match. Posts show a
student pseudonym rather than exposing the invitation identity.

The administrator can delegate exercise editing and discussion answer review
to a representative in their assigned stage from **Manage accounts**.
Automatic retention is available when the migration can register the
`pg_cron` job. Active or read-only discussion content is archived when
disabled. The separate permanent deletion action requires the disabled mode
and confirmation in administration.

Exercise answer keys are optional. The AI solution checks independently
against the listed choices and any entered key. Solutions are stored in the
viewer's browser per question version and language. Reopening uses the saved
answer. The explicit simplified-method action asks for a genuinely different
approach and keeps the existing solution available.

### Program chat and focused study exercises

After the material-discussion migration, apply
`supabase/migrations/20261212174500_program_discussion_channels.sql` and deploy
the frontend. It adds separate settings for **Manage program chat**, defaults
the new area to hidden, and leaves lecture discussions under their own mode.
The administrator can enable Everyone and stage channels individually.
Invited students use the stage assigned by the existing discussion invitation.
Representatives need the new **Delegate discussion reports** permission to
moderate within their stage. The older answer-verification control is retired.

The report queue can close or reopen conversations, hide or restore posts,
and, for administrators, mute or block a student within the selected area.
Participants can edit their own replies, quote a visible post in the same
conversation, and change or remove their quick reaction. The built-in user
guide describes each location and the student pseudonym.

Study guides can be published with one question. The solver sends the question
and image first, without answer choices or lecture PDF. If a course-specific
answer needs evidence, it sends only the linked page and its immediate
neighbors. The interface compares a single exact answer locally with the
optional key and choices, and keeps the elapsed time with the saved result.
Release notices are shown by **What’s new** and marked seen per viewer in the
browser.

### Independent Study Plan questions

Apply `supabase/migrations/20261213100000_independent_study_questions.sql`
before deploying the updated frontend. It turns existing follow-ups into
standalone questions in the same class and preserves browser cache references.
New questions are appended in publication order. Earlier questions use a
stable order because their original records have no creation timestamp.

Apply `supabase/migrations/20261213110000_optional_study_question_choices.sql`
before deploying the optional-choices editor. It allows zero to three distinct
choices and requires any entered key to point to a saved choice. AI-suggested
choices are created after solving and stored in the viewer's browser.

### PDF analysis above Gemini's input limit

A PDF is first sent through the usual attachment path. When Gemini rejects it for input tokens or page count, the browser loads pdf-lib on demand and copies the pages into temporary PDFs. It analyzes ranges sequentially, subdivides rejected ranges, and synthesizes one response from the page notes. A range that remains unreadable is listed explicitly in the returned analysis. If no range can be read, the app returns an error and preserves the saved summary. The stored PDF stays intact. The existing 50 MB download limit and Gemini model fallback remain in place.


### Chapter-based PDF review

Summary generation uses top-level PDF bookmarks with explicit page destinations when at least two distinct chapter locations can be resolved. It retains unbookmarked opening pages and labels each section with its PDF page range. Longer PDFs without usable bookmarks use ranges of up to 100 pages. Each range produces a separate summary and review questions, so the results retain section coverage instead of applying one global question limit. A range rejected by Gemini is subdivided when possible. Short PDFs without usable bookmarks are summarized by their actual topics in one request where possible. The tutor retains the separate evidence synthesis path.


### Material viewer title

The material viewer shows the localized subject name, the saved material title, the known file size, and the PDF page count on one horizontally scrollable line. PDF metadata is read asynchronously using the existing PDF library and the same online or offline URL as the preview. The count is omitted when the document cannot be read, is password-protected, or exceeds the 50 MB metadata limit. Links and non-PDF attachments do not trigger a page-count request.


### Delete a saved AI summary

The viewer offers Delete summary beside Regenerate to administrators with a saved summary. After confirmation, the Pages endpoint verifies the Supabase bearer token and administrator metadata, then sets only the material's ai_summary field to null. The UI removes the stored summary after a successful response. The endpoint uses the existing Supabase service-role secret.


### Background AI summary jobs

The summary button submits a job to the authenticated Pages endpoint when the AI_SUMMARY_WORKER binding is configured. The Worker creates a Cloudflare Workflow instance scoped to the authenticated Supabase user and request ID. The Workflow reads the storage location from the material record, downloads only from the configured Eng-Hub storage prefixes, analyzes the attachment using the same chapter-aware implementation, and persists the summary before marking the job complete. Polling only displays status and can be interrupted. Browser storage remembers the job ID for the current user and material. The file analysis and save operations run independently of the browser.

Deploy the private Worker using `workers/ai-summary/wrangler.jsonc`. Set GEMINI_API_KEY and SUPABASE_SERVICE_ROLE_KEY as Worker secrets, supply SUPABASE_URL, and set R2_PUBLIC_BASE_URL to the existing public R2 prefix when R2 materials need analysis. Bind the Worker to Cloudflare Pages as AI_SUMMARY_WORKER and redeploy Pages to activate it. The summary button uses the existing foreground behavior when the binding or a Supabase session is unavailable. The tutor and discussion controls use their current paths.

Pages sends `userId:requestId` to the Worker for job creation and polling. The Worker converts the colon to an underscore before creating or looking up a Cloudflare Workflow instance because Cloudflare rejects colons in instance IDs. Deploy the Worker after changing this conversion, then start a new summary from a PDF and verify that it progresses from queued to complete.

File downloads use `redirect: 'manual'` and reject non-success responses before reading attachment bytes. This blocks redirects from approved storage URLs without requiring the `fetch_redirect_error` flag in the deployed Workflow runtime.

## Weekly timetable and room assignments

Apply `supabase/migrations/20261206200000_academic_planning.sql` after the existing migrations and before deploying the updated Pages app. The new announcement categories are `schedule` and `rooms`. Existing `schedule` announcements retain their type and content. Review older room notices and reclassify them individually when appropriate.

In Announcements → Schedule, select the stage and add a class with its weekday, time, subject, type, room and instructor. Sunday is day 0 and Thursday is day 4. Times are campus-local in Baghdad. The database rejects overlapping times for the same stage and day. The timetable refreshes when the window regains focus and every 30 seconds while visible.

Apply `20261206213000_exam_timetable.sql` after the academic planning migration. The timetable offers a weekly overview, a daily view of the same recurring classes, and an exam calendar organized by actual date. Exam dates are restricted to Sunday through Thursday. The database checks exam overlaps for each stage and date separately from recurring classes. The Schedule and Rooms choices in the new notice form open their respective planning workspaces. The notice filter and the edit form still support those categories for existing notices.

In Announcements → Rooms, an administrator assigns a student name and stage to a room, row and seat. A room position can have one assignment. Room names match case-insensitively for seat uniqueness. Share the generated private code with the assigned student through your existing private channel. Moving a student to another seat preserves the code. Changing the student name or stage issues a new code and invalidates the old one. Deleting the assignment invalidates the code. Students enter their code to retrieve one assignment. The full roster is restricted to authenticated administrators through row-level security. The weekly timetable is readable by ordinary students, who currently use local profiles.

After deployment, verify an administrator can create and edit a class and seat, overlapping classes and duplicate seats return clear errors, and a regular student sees the updated timetable and can retrieve only the assignment whose code they enter.

Verify activation by starting a job for a non-sensitive test PDF, waiting for the background status message, closing the tab, and confirming the summary appears after reopening without submitting another job. Verify that another user cannot retrieve the first user's job. Keep service-role and Gemini keys in server configuration.

### Timetable and rooms navigation

Open Timetable and rooms from the main navigation. Its Timetable and Rooms controls open the existing planning tools, including the weekly matrix, exam dates, Excel templates and import preview, room dimensions, and student seat lookup. Schedule and room announcements can still be published and include a direct button to the relevant workspace. This navigation change requires a Pages build and uses the existing Supabase schema.

### Room workbooks and read-only layouts

Apply `20261206230000_room_layout_read.sql` after the room layouts migration. It allows visitors to read the room name and dimensions. Seat assignments and private lookup codes retain their existing access controls.

In Rooms, an administrator selects an existing room, downloads its Excel template and fills in student name, stage number, row and column. The preview checks for invalid rows, duplicate and occupied seats, and positions outside the selected room. Confirmation inserts the file in one database request. The room export includes existing seat assignments for the selected room and omits private lookup codes. Other users can view the room grid and use their private code to retrieve their own assignment.

### Timetable subject filter

The Days control lists all five teaching days, Sunday through Thursday. Users can show all days or a subset in the weekly, daily and exam views. In the weekly matrix the selected days determine which columns are shown. In the exam view they filter the existing date groups by weekday.

The Subjects control includes the selected stage's course catalog even before classes are scheduled, and preserves subjects entered directly in the timetable or imported from Excel. The weekly matrix can show a subject row with empty cells, and the editor suggests existing subject names. Arabic and English catalog names match the same subject when filtering. All subjects are displayed by default. Users can select a subset in the weekly, daily, or exam view. The filter is shared between weekly and daily views and resets when switching stages or entering or leaving the exam view. It only affects the display and does not change saved classes or Excel import.

Gemini attachment analysis allows up to three model attempts per request. Timeouts, network errors, unavailable models, quota limits and upstream 5xx responses fall back to other available models. Authentication errors stop model fallback. Each generation attempt has a 90-second request deadline.

PDF summary requests use at most 12 pages at a time, including within a bookmarked chapter. If model fallback ends in a timeout, a range larger than three pages is bisected and retried. A terminal timeout fails the job without saving an incomplete replacement.

### Workers AI fallback

The summary Worker tries Gemini first. For PDFs only, exhausted Gemini quota or transient provider errors can fall back to the `SUMMARY_AI` binding. Workers AI converts the PDF to text and summarizes the full extracted text in bounded sections. The fallback does not infer page numbers. The existing summary is replaced only after the new generation succeeds. Keep the account on Workers Free to enforce Cloudflare's free allocation without overage charges. The fallback requires no additional API key.

### Planning view and appearance

Timetable and rooms use the full main content width. The weekly matrix and room maps offer Fit to screen, which scales to the available width, and Original size, which keeps cells readable and scrolls horizontally as needed. Daily timetable columns stay side by side on small screens. The shared Appearance menu is available to all signed-in roles. It stores the selected interface font and 80–130% zoom locally in each browser. The current scale resets to 100% when its percentage button is pressed. A system font that is unavailable falls back to Cairo where available. The browser's embedded PDF viewer has its own font and zoom controls.

On mobile, lecture cards use the available width and a smaller minimum card width when the interface is zoomed out. The grid adds columns only when cards fit. Long titles can wrap, and management buttons can wrap inside narrow cards. Desktop and other card grids use their existing layout rules.

### Timetable links to catalog subjects

Apply `supabase/migrations/20261213190000_link_timetable_subjects.sql` after the preceding Study Plan migrations. It matches existing timetable entries to a unique catalog subject by stage and Arabic name, English name, or code. Entries with an ambiguous or unmatched label retain their original timetable text. To link one, edit the class or exam and select a matching name from the subject list. Existing classes and study questions are preserved. A subject linked to a class or exam must be reassigned in the timetable before the subject can be deleted.

The frontend can still read the timetable while the migration is pending. Once applied, verify renaming a linked subject, opening its lesson in both Timetable and Study Plan, and deleting an unused subject from the catalog.

Apply `supabase/migrations/20261213193000_link_legacy_dynamics_classes.sql` to persist the verified catalog link for the two legacy Dynamics classes whose stored Arabic title predates the rename. It updates only the two confirmed, still-unlinked rows. The frontend resolves these same two classes to the catalog subject while the backfill is pending.
