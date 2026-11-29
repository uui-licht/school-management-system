# School Management System

A full-stack school platform with three parts that share one back end:

- **An ERP for the principal and staff:** students, admissions, classes, fees, expenses, staff and permissions.
- **A public school website:** editable pages and an online admission form.
- **A student and parent app:** day-to-day school information on a phone.

It's designed as a **single-school installation**: each school runs and owns its own copy.

## Tech and engineering

| Layer | Stack |
|---|---|
| Front end | React 18, Vite 5, Tailwind CSS 3, Recharts |
| Back end | Node.js + Express REST API |
| Database | SQLite through Node's built-in `node:sqlite`, so there is no database server to install |
| Auth | JWT sessions in httpOnly cookies; scrypt password hashing with a per-user salt and timing-safe comparison; role and permission checks on each route (`server/src/perms.js`) |
| Security | Input validation (`validation.js`), constant-time login checks so the response doesn't reveal which emails exist, and private files stored outside the web root |
| Setup | A first-run setup screen protected by a one-time code; `scripts/setup-env.js` generates the secrets |

```
app/      React front end (Vite + Tailwind)
server/   API (Node.js + Express + SQLite)
```

## Requirements
- Node.js **22.5 or newer** (uses Node's built-in SQLite; no database to install)

## First-time setup
```bash
cd server
npm install
node scripts/setup-env.js
```
This creates `server/.env` with a random session secret and a one-time **`SETUP_CODE`**.

```bash
cd ../app
npm install
```

## Run in development (two terminals)
```bash
cd server && npm run dev      # API on http://localhost:4000 (restart it after editing server code)
```
```bash
cd app && npm run dev         # site on http://localhost:5173 (forwards /api to the server)
```

| Page | URL |
|---|---|
| Sign in (staff, students, parents) | http://localhost:5173/ |
| First-run setup (only before the school exists) | http://localhost:5173/setup |
| ERP (after login) | http://localhost:5173/erp |
| Public school website | http://localhost:5173/site |
| Student app | http://localhost:5173/app |

## First run (setting up the school)
1. Start the server and open the app. With no school yet, it goes to **`/setup`**.
2. Enter the **setup code** (`SETUP_CODE` in `server/.env`), the school's details, an optional logo, and the
   principal's email and password. **Create school and sign in** — the principal lands in the ERP.
3. Setup works only once. Afterwards everyone signs in at `/` with just their sign-in ID and password:
   staff use their email, students their admission number, parents their mobile number.
   You can then remove `SETUP_CODE` from `.env`.
- One installation = one school. If a database ever holds more than one school (e.g. old test data), set
  `SCHOOL_ID=S-…` in `server/.env` to choose which one this installation serves.
- Forgotten passwords are reset by the school (Staff App Logins / Student App Logins / Parent Register).

## Branding and content
- School name, logo, colours, contact details: **Settings → Design Center** (in the app)
- Website text and photos: **My Website → Website Editor** (`app/src/config/site.js` only holds the defaults)
- Currency and fallback name before the school loads: `app/src/config/brand.js`
- Student app sample content: `app/src/data/studentApp.js`

## Deploying (one server)
```bash
cd app && npm run build
cd ../server && NODE_ENV=production npm start
```
In production the server also serves the built site from `app/dist` on one port (default 4000).
Put it behind HTTPS (e.g. Nginx or Caddy). Cookies are marked `Secure` in production, so HTTPS is required.
**Back up `server/data/`, `server/uploads/` and `server/private/` (student photos) regularly.**
Set the server's time zone to Pakistan (`TZ=Asia/Karachi`) so "today" and "this month" are correct.

## What is real and what is still sample data
| Part | Status |
|---|---|
| School registration, logo upload, approval, sign-in, sign-out, sessions | **Real** (stored in `server/data/school.db`) |
| **Students module**: Student Register (search, filters, CSV export), New Admission, profile, edit, Promote Students, Student Photos | **Real** |
| **Finance module**: Fee Dashboard, Fee Structure, Fee Generation, Collect Fee (with receipt), Remaining / Paid / Partial / Due Fees, Ledger, Bulk Challan Print | **Real** |
| **Attendance module** (students): Manual Entry, QR/Barcode Scanner, Attendance Register (monthly, print, CSV) | **Real** |
| **HR & Payroll**: Staff Register, Add Other Staff, Teacher Register, Add Teacher, staff profile/edit, Staff Attendance, Salary Management (generate, adjust, pay, salary slip) | **Real** |
| **Exams & Results** (Academics): exams, papers per class, marks entry, grading scale, result sheet with positions, printable result cards, publish | **Real** |
| **Classes & Timetable**: All Classes, Add Class, class subjects, Subjects (Academics), Timetable + bell schedule, Teacher Availability, Period Engagement | **Real** |
| **Staff logins & access**: Staff App Logins, Teacher App Logins, Staff Access (permissions), My Account (change password) | **Real** |
| Attendance: Face Recognition | Not built (needs a decision on approach and children's data privacy) |
| Dashboard: Total Students, Admissions, Today's Student (present today), Monthly Fees Collection, Today's Income, Fees Summary, Fee List | **Real** |
| **Expenses**: Daily Log (add/edit/delete, date range, category, search, totals by category) and Recurring (monthly rent, internet… recorded once per month) | **Real** |
| Dashboard: Monthly Expenses, Today's Expenses, Collection & Expenses chart, Overview "Expenses" (logged expenses + salaries paid this month) | **Real** |
| **Staff Attendance** (Attendance menu): daily marking, monthly register (printable), check-in/out times, optional staff self check-in from their home page with automatic Late | **Real** |
| **Settings → Design Center**: school profile (registration details), logo, and theme colours (main / accent / dark, presets, live preview) applied to the ERP, student app, website, ID cards and certificates | **Real** |
| Settings → Subscription & Billing | Removed: the school owns its ERP (one-time sale), so there is no subscription |
| School sign-up, platform admin approval, School ID step at sign-in | Removed (single-school installation); old files kept in `_removed-multi-school/` |
| **Live Quizzes** (Academics → Live Quizzes + app tool): auto-graded multiple-choice / true-false quizzes with open/close times, time limit, shuffling and answer-reveal setting; students take them in the app with a timer; results and per-question stats for teachers | **Real** |
| **Academics → Study Resources** + app **Resources** and digital **ID Card** tools: teachers share PDFs/images and YouTube/Drive/web links with a class & subject (optionally a syllabus topic); students/parents open them in the app; the app shows the ID card with the attendance barcode | **Real** |
| **Academics → Academic Mapping, Curriculum Timeline, Syllabus Progress**: classes × subjects grid with teachers; planned syllabus (units, topics, dates, month bars, bulk add, copy to another section); teachers tick topics taught and everyone sees on track / behind | **Real** |
| **My Website → Website Editor**: edit the public website's logo, home banner (title, subtitle, photo, 3 cards), About, Academics levels, Admissions text & steps, FAQ, Contact (incl. Google Maps embed) and WhatsApp button; saved per school, sample text as fallback | **Real** |
| **My Website → Blogs & News, Photo Gallery**: posts (news / event / blog, draft or published, scheduled date, cover image) and photo albums; shown live on the website's News & Events and Gallery pages (post page, album page with photo viewer) | **Real** |
| **My Website → Online Admissions**: apply form on the school website (/site/admissions, uses Form Builder fields), reference numbers + public status check; ERP review: shortlist / reject with reason / accept (creates the student) | **Real** |
| **Students → Form Builder**: the school's own extra admission-form fields (text, long text, number, date, dropdown, yes/no; required/optional; ordered) and hiding unused optional standard fields; extra fields show on New Admission, Edit and the student profile | **Real** |
| **HR → Staff Documents**: CNIC, CV, degrees, experience letters, contract, police/medical certificates… per staff member, optional expiry dates with an "expired" filter; also on each staff profile | **Real** |
| **Students → Documents**: upload B-Form, birth certificate, previous school records, guardian CNIC, medical records… per student (PDF/JPG/PNG, 2 MB), view/download/delete, "missing document" filter; also on each student profile | **Real** |
| **Messages**: two-way conversations between parents/students (app → Tools → Messages) and the child's teachers or the school office; ERP inbox from the top bar's Messages icon with a live unread count | **Real** |
| **Leaves**: students/parents apply in the app (Tools → Leaves); Attendance → Leave Requests to approve/reject; approved leave shows as Leave in attendance | **Real** |
| **Students → Identity Cards**: student ID cards (CR80 54×86 mm, 9 per A4), photo, details, Code 128 barcode of the admission number, backs for double-sided printing, card colour / session / valid-until settings | **Real** |
| **Certificates** (all 15 menu items): Leaving (SLC), Character, Provisional, Bonafide, Experience + 10 award certificates; register with serial numbers, bulk issue, suggestions from attendance/exam results, print, cancel | **Real** |
| Dashboard: Total Users, second "Total Teachers 89%" tile | Sample data (`app/src/data/dashboard.js`) |
| Other ERP module pages | Placeholders |
| **Student & parent logins**: Students → App Logins (bulk create, printable slips), Parents → Parent Register | **Real** |
| **Student/parent app** (`/app`): home, fees, attendance calendar, timetable, teachers, published results, profile, change password, child switcher for parents | **Real** |
| **Notices & Communication**: notices to students/parents/staff by class (scheduled, expiring, pinned, read counts, WhatsApp share), complaints inbox with replies | **Real** |
| App: Alerts (notices, unread badge), Complaints (raise + see replies) | **Real** |
| Dashboard: School Alerts, Events, Birthdays (next 7 days), Complaints Open/Close | **Real** |
| **Homework & Classwork** (Academics): post homework / classwork / assignments per class & subject, check who did it; app Homework, Classwork, Assignments + "Homework to do" on Home | **Real** |
| App tools: notes | "Coming soon" |
| Sending SMS / WhatsApp messages automatically | Not built (needs a paid SMS/WhatsApp gateway account); WhatsApp share links only |

Student photos are private: stored in `server/private/students/` with random names and served only
to signed-in staff of the same school. Classes and sections are a fixed list (Playgroup–Class 12, A–F)
in `app/src/data/classes.js` and `server/src/routes/students.js` until the Classes module exists.

### How fees work
1. **Fee Structure**: set each class's monthly fee heads (e.g. Tuition Fee 3000, Computer Lab 500).
2. **Fee Generation**: pick a month and due date; one challan is created per active student (students who already
   have a challan for that month, or whose class has no fee structure, are skipped and listed).
3. **Bulk Challan Print**: print 3-part challans (school / bank / student copy).
4. **Collect Fee**: find the student, pick a challan, enter the amount (part payments allowed) and any
   discount/concession; a numbered receipt is printed.
5. Lists (Remaining, Paid, Partial, Due = past due date) and each student's **Ledger** update automatically.

### How attendance works
- **Manual Entry**: pick class, section and date; tap P / A / L (late) / Lv (leave) per student, or "All present", then Save.
  Saving again overwrites that day. Future dates are blocked.
- **QR/Barcode Scanner**: the code is the student's **admission number** (e.g. `ADM-0001`). A USB/Bluetooth scanner
  works on any computer (it types into the box). Camera scanning works in browsers that support it
  (Chrome/Edge on Android, ChromeOS, macOS), not in Chrome on Windows. A scan marks the student present for today.
- **Attendance Register**: monthly grid per class with P/L/A/Lv totals and % (below 75% in red); print or export CSV.

### How salaries work (principal only)
- Each staff record has a monthly **basic salary** and fixed **allowances** (only the principal can see or change pay).
- **Salary Management → Generate Salaries** creates one slip per active staff member for the month. With
  "Deduct absent days" on, each **Absent** day in Staff Attendance deducts basic ÷ days-in-month (Late/Leave don't).
- Before paying, adjust allowances, the absence deduction or other deductions (advance, fine) and add a note.
- **Pay** records the date and method and locks the slip; a paid slip can't be edited or removed. Slips print.

### How classes and the timetable work
1. **Academics → Subjects**: add the subjects you teach (quick-add buttons for common ones).
2. **Classes → Add Class**: each class-section you run (e.g. Class 3 – A), with class teacher, room, capacity.
3. Open a class → **Subjects**: which subjects it studies, the teacher for each, and periods per week.
4. **Timetable → Bell schedule**: the school day's periods and breaks (shared by all classes, Monday–Saturday).
5. **Timetable**: pick a class and click a cell to place a lesson. A teacher can't be in two classes in the same
   period (it tells you where they already are). The chips under the grid show scheduled vs planned periods.
6. **Teacher Availability**: who is free in any period (for substitutes) and each teacher's weekly timetable.
7. **Period Engagement**: each teacher's periods per day and week vs what was planned.

Class names still come from the fixed list (Playgroup–Class 12, sections A–F), so students, fees and attendance keep
working unchanged. A student belongs to a class by their class and section.

### How exams and results work
1. **Academics → Exams & Results → New Exam** (e.g. "Mid Term 2026" with dates).
2. Open the exam, pick a class, click **Add class subjects** (or add papers by hand), set total and pass marks
   and the paper date, then **Save papers**.
3. **Marks** next to each paper opens the marks sheet: type marks (halves allowed) or tick Absent; Enter moves down.
4. **Results**: totals, %, grade, pass/fail and position (ties share a position). A student fails if any paper is
   below its pass marks or absent; students with missing marks show "Pending" and get no position.
   Print the result sheet or every student's **result card**, or export CSV.
5. **Grading scale** (on the exams list): edit the % bands, e.g. A+ ≥ 90 … F below 40.
6. **Publish results** marks the exam as published (for the student/parent app later).

### Student and parent logins
- **Students → App Logins**: create logins for one, selected, or all students without one. The **sign-in ID is the
  admission number** (e.g. ADM-0004); a temporary password is generated and shown once on printable slips.
- **Parents → Parent Register**: parents are grouped by the **guardian phone** on their children's records, so
  brothers and sisters appear together. The sign-in ID is that phone number (any format: 0300 1112222, +92…).
  A parent sees all their active children and can switch between them in the app.
- Both sign in at the normal school login and are taken to the app (`/app`), never the admin ERP.
  They only see their own (or their children's) fees, attendance, timetable, teachers and **published** results.
- Reset password / disable from the same pages. A student who leaves (status Left/Graduated) can no longer sign in.

### Homework, classwork and assignments
- **Academics → Homework & Classwork → Post**: choose Homework / Classwork / Assignment, class, subject, title,
  details, an optional link (video, worksheet) and a due date. It appears in the app at once.
- **Teachers** need the "homework" permission (on by default for new teacher logins) and can only post for the
  classes/subjects they teach (set on each class page) or the class they're class teacher of. The principal
  (and anyone with "academics") can post for any class. Only the poster or the principal can edit/delete.
- Students tick **Mark as done** in the app; parents can see it but not tick. The teacher opens **Check** to mark each
  student Done / Incomplete / Not done with a remark, which students and parents see in the app.

### Expenses
- **Expenses → Daily Log → Add expense**: date (not in the future), category, description, amount in whole rupees,
  paid by Cash / Bank / Online, optional vendor and bill number. Filter by date range, category or search.
- **Expenses → Recurring**: fixed monthly costs (rent, internet…) with a day of the month (1–28). **Record** puts them
  in the Daily Log for the chosen month, once only (pressing it again does nothing). Deleting a recurring item keeps
  what was already recorded.
- Needs the "expenses" permission. Only the person who recorded an expense (or the principal) can edit/delete it.
- The dashboard's expense figures = Daily Log + salaries marked paid in Salary Management that month. Salary amounts
  are only counted for the principal (other staff see logged expenses only).

### Staff attendance
- **Attendance → Staff Attendance → Daily**: mark each staff member Present / Absent / Late / Leave (Absent days can be
  deducted in Salary Management). Check-in and check-out times show next to the name when recorded.
- **Monthly register**: every staff member × every day of a month with P/A/L/Lv totals; hover a day for the times;
  **Print** gives an A4 landscape sheet.
- **Check-in settings** (principal only): turn on **self check-in** and set the school start time and grace minutes.
  Teachers/staff with a login then see **My attendance today** on their home page with **Check in** / **Check out**.
  Checking in after start + grace marks them Late. The office can still change any mark (times are kept).
  Self check-in is off by default because it cannot prove the person is at school.

### Design Center (school look and profile)
- **Settings → Design Center** (principal only):
  - **Logo & colours**: change the logo (PNG/JPG, 2 MB), pick a ready-made colour set or your own **main**, **accent**
    and **dark** colours, check the live preview, **Save design**. Colours too light for white text are refused.
    Used by the ERP, the student/parent app, the website, ID cards and certificates.
  - **School profile**: name, contact person, email, mobile/WhatsApp (format `+92 3001234567`), address, city,
    province, country. School ID and web address can't change.
- How it works: Tailwind's `brand`, `brand-light`, `brand-dark`, `brand-gold` and `brand-navy` colours are CSS variables
  (`--c-brand` etc. in `app/src/index.css`); `app/src/lib/theme.js` sets them from the saved design and caches the last
  theme so pages open in the school's colours. **After changing `tailwind.config.js`, restart the front end.**

### Live quizzes
- **Academics → Live Quizzes → New quiz** (teachers for their own classes/subjects; "academics" for all): class,
  subject, title, instructions, **opens / closes** time, optional **time limit** (minutes), shuffle questions, and when
  students see the correct answers (right after submitting / after the quiz closes / never). Add **multiple-choice**
  (2–6 options) or **True / False** questions with marks; tick the correct answer. **Publish** or save as a draft.
- Students: **Tools → Live Quizzes** in the app → **Start quiz**. A countdown shows the time left (the server keeps the
  clock, so closing the app doesn't stop it). Each answer is saved as it is tapped; when time runs out the quiz is
  submitted automatically with the saved answers. The score shows straight away. Parents see quizzes and scores but
  can't take them.
- Teachers: the **chart** button shows every student's score (or Not started / Taking now), the class average, and
  the % of students who got each question right (red if under 50%).
- Once a student has started, the questions and time limit are locked (times and answer setting can still change).
  Only the principal can delete a quiz that students have taken.

### Study resources and the app's ID card
- **Academics → Study Resources → Share a resource** (teachers with "homework" for the classes/subjects they teach;
  "academics" for all): choose class and subject (and optionally a syllabus topic), then upload a PDF/JPG/PNG (2 MB) or
  share a link (YouTube, Google Drive or any https:// page). Word, PowerPoint and videos: share a Drive/YouTube link.
- Students and parents see them in the app under **Tools → Resources**, filterable by subject. Files are private:
  only that class's students/parents and the school's staff can open them.
- Only the person who shared a resource (or academics staff / principal) can delete it.
- **Tools → ID Card** in the app shows the digital identity card (photo, details and the admission-number barcode that
  the attendance scanner reads).

### Academics planning
- **Academic Mapping** (needs "academics"): a grid of classes × subjects. Tick which subjects each class takes and pick
  the teacher. It's the same information as the subjects on each class page (periods per week and the timetable are set
  there). Unticking a subject removes its timetable lessons; its planned topics are kept.
- **Curriculum Timeline** (needs "academics"): choose class and subject, then add topics with an optional unit/chapter
  and planned dates. **Add many topics** takes one per line (`Unit name: topic`). Reorder with the arrows, edit dates
  with the pencil. A month strip shows when each topic is planned (blue) and taught (green). An empty plan can be
  **copied** from another class that takes the same subject (e.g. Class 5 – A → Class 5 – B).
- **Syllabus Progress** (teachers with "homework" see the classes/subjects they teach; "academics" sees all): progress
  bar per class-subject and a status — **Completed**, **On track**, **Behind** (fewer topics taught than planned to
  finish by today) or **No plan yet**. Open a row and tap topics to mark them taught on the chosen date (tap again to
  undo). Overdue topics are flagged.

### Website Editor (school website text and images)
- **My Website → Website Editor** (needs the "website" permission): edit every section of the public site, then
  **Save website** (bar at the bottom). The site shows it on the next page load.
  - Logo; home banner title, subtitle and photo (landscape, resized to 1920 px); the three cards under the banner
    (icon, title, text).
  - About (intro, mission, vision), Academics levels (add / remove / reorder), Admissions status line, text and steps,
    FAQ (add / remove / reorder), Contact (address, phone, email, hours), WhatsApp button number, Google Maps embed link.
- The school name on the website is the registered school name.
- Anything left empty uses the sample text from `app/src/config/site.js`. **Reset to sample** removes everything saved.
- Only Google Maps "Embed a map" links are accepted for the map (no other sites can be framed on the Contact page).

### Blogs & News and Photo Gallery (school website)
- **My Website → Blogs & News → New post**: News / Event / Blog, title, short summary, full text (empty line between
  paragraphs), optional event date and cover image. **Save as draft** or **Publish**; a future publish date keeps it
  hidden until that day. Published posts appear on **/site/news** (filter by type) with their own page.
- **My Website → Photo Gallery → New album**, then **Add photos** (pick many at once). Photos are resized in the
  browser to max 1600 px JPEG before upload (a 10 MB phone photo becomes ~100–300 KB) and camera data such as GPS
  location is dropped. Captions, choose the cover photo, show/hide the album on the website, delete photos/albums.
  Published albums appear on **/site/gallery** with a full-screen viewer (arrow keys / Esc).
- Needs the "website" permission. Website images are public (stored in `server/uploads/website`), unlike student
  photos and documents. **Only publish photos of children whose parents have agreed.**
- The website shows this live content for the installation's school; before setup it shows the sample
  news/gallery from `config/site.js`.

### Online admissions (school website)
- The website belongs to the installation's school automatically (no setting needed).
- **My Website → Online Admissions → Settings**: turn applications on, pick which classes are open (none = all),
  and add a message shown above the form. The form uses the admission form setup, including Form Builder fields.
- Parents fill the form on **/site/admissions** and get a reference like **APP-0001**. With the reference and their
  mobile number they can check the status on the same page (New / Shortlisted / Accepted / Not accepted + your note).
- In the ERP (needs the "website" permission): **Shortlist** (e.g. with the entry-test time), **Reject** (reason
  required, the family sees it), or **Accept & admit** (needs Students access too): choose class/section/date and the
  student record is created with the next admission number.
- Spam protection: a hidden bot trap, 10 applications per hour per internet address, and one open application per
  child (same name, date of birth and phone).

### Form Builder (admission form)
- **Students → Form Builder** (changes: principal only; others can view). **Add field**: name, type (Short text,
  Long text, Number, Date, Dropdown with options, Yes / No), optional hint, required or not. Reorder with the arrows.
- Extra fields appear in an **Additional information** section of New Admission and Edit Student, and on the student
  profile. Required fields must be filled to admit a student.
- **Standard fields**: hide optional ones the school doesn't use (Roll No, B-Form, Blood Group, Previous School,
  WhatsApp, Email, Address). Hiding keeps data already saved. Name, class, guardian phone etc. are always on the form.
- A field's type can't change once students have answers (rename is fine). Deleting a field deletes its answers
  (the page says how many first).

### Staff documents
- **HR & Payroll → Staff Documents** (needs the "hr" permission): pick a staff member, choose the type (CNIC, CV,
  degree, experience letter, appointment letter / contract, police character certificate, medical certificate,
  photograph, other), optional note and **expiry date**, then **Upload file**. Same file rules as student documents.
- Filters: teachers / other staff, **Missing: …**, and **Has expired documents** (e.g. a lapsed CNIC or police certificate).
- The same panel is on each staff profile for users with the HR permission.

### Student documents
- **Students → Documents**: pick a student (filter by class/section/status or search), choose the document type, add an
  optional note, **Upload file**. PDF, JPG or PNG up to 2 MB; the server checks the real file type, not just the name.
- **Missing: …** filter lists students who still haven't given a document (e.g. Missing: B-Form).
- The same panel is on every student profile.
- Files are private: stored in `server/private/documents` (not a public folder) and opened only by signed-in staff
  with the Students permission. Only the uploader or the principal can delete a file. Deleting a student record
  (principal only) deletes their files too.

### Messages
- **App → Tools → Messages → New message**: choose the **School office** or one of the child's teachers (class teacher
  and subject teachers who have an app login), subject and message. A parent's conversations are private to the parent
  login; a student's own login sees only the student's conversations. Unread replies show as a badge on the Tools tab.
- **ERP**: click the **Messages** icon in the top bar (the red number is your unread count). Teachers see conversations
  addressed to them; the office (principal and staff with the "communication" permission) sees office conversations.
  The principal can also read teachers' conversations, but only office ones count as unread for them.
- **New message** in the ERP: teachers can write to the parent or student of any child in a class they teach; the
  office can write to any family and choose to send as the office. The family needs an app login first.
- At most 2,000 characters per message and 30 messages per person per day. The pages refresh every 20–60 seconds
  (no instant push yet).

### Leaves
- In the app: **Tools → Leaves → Apply for leave**: dates (up to 30 days; from at most 7 days ago to 90 days ahead),
  type (Sick, Family / urgent work, Travel, Other) and reason. Parents apply for whichever child is selected. Requests
  can be withdrawn while pending, or after approval until the leave starts.
- In the ERP: **Attendance → Leave Requests** (needs the "attendance" permission). Approve, or reject with a reason
  the family sees in the app. The guardian's phone is one tap away.
- Approving changes any **Absent** already marked in those days to **Leave**, and **Manual Entry** pre-selects Leave for
  those students on later days ("All present" keeps them on Leave).

### Identity cards
- **Students → Identity Cards**: filter by class/section or search, tick the students, then **Print**. Cards are the
  standard bank-card size (54 × 86 mm), 9 per A4 sheet; cut along the edges.
- Front: school name, photo, name, father, class, admission/roll no, date of birth, blood group and a **barcode of the
  admission number** — the Attendance → QR/Barcode Scanner page (and USB barcode scanners) read it to mark attendance.
- Back (optional): guardian phone and address, "if found return to" with the school's address and phone, valid-until
  date. Backs are mirrored per row so they line up when printed double-sided.
- Card colour, session and valid-until are remembered in that browser.
- Students without a photo show their initial; add photos in **Student Photos**.

### Certificates
- Each item under **Certificates** has its own register (serial numbers like SLC-0001, CC-0001, SPO-0001).
- **Documents** (Leaving, Character, Provisional, Bonafide, Experience): pick one student / staff member, fill the few
  fields (conduct, leaving date, marks…), **Issue & print**. Printed on A4 portrait with school name, serial, signature
  lines and a stamp box. The Leaving Certificate warns about unpaid fees, allows only one active SLC per student, and can
  mark the student as Left.
- **Awards** (Merit, High Achiever, Student/Teacher of Month, 100% Attendance, Punctuality, Sports, Co-Curricular,
  Appreciation, Staff Appreciation): select many people at once and print them together on A4 landscape.
  - 100% Attendance / Punctuality can **Suggest** students for a date range (marked every day their class was marked;
    punctuality also means never Late).
  - Merit / High Achiever can **Suggest** from an exam (top N per class, or at least X%), each with its own line
    ("for securing 1st position in Class 1 – A in the Mid Term 2026").
- Details are copied onto the certificate when issued, so later edits to the student don't change it.
  Certificates are never deleted — they're **cancelled** with a reason (prints with a CANCELLED stamp).
- Needs the "certificates" permission; only the issuer or the principal can cancel.

### Notices and complaints
- **Communication → Notices → New notice**: title, message, type (notice / event / holiday / exam / fee), who gets it
  (students, parents, staff; all classes or chosen classes), "show from" date (schedule ahead), optional "hide after"
  date, optional event date, pin to top. It appears in the app's **Alerts** (with an unread badge), on staff home
  pages (if sent to staff) and on the dashboard. The list shows how many app users have opened it, and a
  WhatsApp button to share it to your school's WhatsApp groups.
- **Complaints**: students/parents raise complaints from the app (category, subject, message). Staff reply and set
  Open / In progress / Closed under **Communication → Complaints**; a reply is required to close. The parent sees
  the reply in the app. Open/closed counts show on the dashboard.

### Staff logins and access
- **Staff App Logins** (HR & Payroll) / **Teacher App Logins** (Teachers): create a login for a staff member
  (email + generated temporary password, shown once), reset passwords, disable/enable.
- Staff sign in at the normal sign-in page (email + password) and only see the sections they're allowed.
- **Staff Access**: tick which sections each login can open: students, attendance, fees, hr (staff records
  without salaries), academics, classes, certificates, expenses, website, communication.
- Always **principal-only**: salaries, staff logins & access, school settings, deleting students, cancelling challans.
- Checked by the server on every request, so changes, disabling a login, or marking the staff member "Left"
  take effect immediately, even for someone already signed in. Everyone can change their own password
  under **My Account** (click your name, top right).

Money is stored in whole rupees. A challan with payments can't be cancelled, and a student with payments
can't be deleted (mark them "Left school" instead), so fee history is never lost.

## Security notes
- Passwords: scrypt with a per-user salt; never stored in plain text.
- Sessions: signed token in an httpOnly, SameSite=Lax cookie (7 days).
- Rate limits on sign-in, first-run setup, and the public website forms.
- Logo uploads are checked by file content (real PNG/JPEG), max 2 MB.
- State-changing API calls must be JSON, which blocks cross-site form posts.
- SQLite via `node:sqlite` is marked *experimental* by Node. It is fine for one school or a small
  deployment; for many schools, move `server/src/db.js` to PostgreSQL.

## License

MIT (see `LICENSE`).
