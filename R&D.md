# Research & Development (R&D)
## Smart School Management System

**Written by: Abolfazl**

## 1. Project Vision

Smart School is a role-based web application intended to connect school administration, students, parents, and the school's academic information in one system.

The project is being developed in stages. The current development branch preserves the original HTML/CSS interface while adding shared data, account security, and interactive workflows.

## 2. User Roles

- **Administrator:** manages student and parent accounts, classes, subjects, schedules, grades, attendance, assignments, invoices, resources, events, announcements, and support conversations.
- **Student:** views their own grades, attendance, timetable, assignments, learning resources, announcements, notifications, and achievement badges; submits assignment responses and contacts the school.
- **Parent:** views only linked children and their permitted academic, attendance, assignment, timetable, and invoice information; contacts the school and receives notifications.

Teacher accounts can currently be created and assigned to class subjects. A dedicated teacher portal is a planned follow-up.

## 3. Technology Stack

| Layer | Technology |
|---|---|
| Front end | HTML5, CSS3, Tailwind CSS |
| Client logic | JavaScript ES modules |
| Hosting | Vercel |
| Authentication | Supabase Auth |
| Database | Supabase PostgreSQL |
| Authorization | PostgreSQL Row Level Security (RLS) |
| Server-side account provisioning | Supabase Edge Functions |
| Live messaging and notifications | Supabase Realtime |
| Reports | CSV export and browser print-to-PDF |

## 4. Core Data Model

The school schema is separated from the pre-existing project-progress tables.

Core school tables include:

- Profiles, students, student guardians, school classes, subjects, and class-subject assignments.
- Attendance records, grades, assignments, and assignment submissions.
- Announcements, conversations, participants, messages, and notifications.
- Weekly schedule entries, fee invoices, payments, school events, learning resources, badges, and student badges.

The database migrations are stored under supabase/migrations/.

## 5. Current Implemented Work

### Administrator
- Create student, teacher, and parent accounts through a server-side Edge Function.
- Edit student profiles and activate/deactivate student records.
- Add classes and subjects.
- Record grades and attendance.
- Create weekly timetable entries and assign teachers to class subjects.
- Publish assignments and school announcements.
- Register fee invoices, school events, and external learning resources.
- Award student achievement badges.
- View support conversations and reply to students or parents.
- Export student records as CSV.
- View live student, teacher, class, attendance, and academic trend statistics.

### Student
- View grades and calculated average from recorded assessments.
- View attendance and weekly timetable.
- View assignments and submit text responses.
- View learning resources, school announcements, and notifications.
- Mark notifications as read.
- View earned achievement badges.
- Send messages to the school.
- Print an academic report or save it as PDF through the browser's print dialog.

### Parent
- Select among linked children.
- View each selected child's grades, average, attendance, timetable, and assignments.
- View fee invoices and recorded successful payments.
- View announcements and account notifications.
- Mark notifications as read.
- Send messages to the school.
- Print the selected child's academic report or save it as PDF through the browser's print dialog.

## 6. Security Design

- The browser uses a Supabase publishable key only.
- Supabase service-role credentials are used only inside server-side Edge Functions.
- RLS is enabled on all school tables.
- Role checks are enforced against the database profile, not a browser-editable field.
- Students can access their own permitted records.
- Parents can access only students linked to their parent profile.
- Teachers can access assigned classes where a teacher workflow is implemented.
- Support messages are scoped to conversation participants.
- Class-specific announcements and resources are restricted to users with access to that class.

## 7. Development and Deployment Strategy

Development takes place on the feature/school-system-v1 branch. The existing main branch and current production deployment are kept separate until the preview is tested.

The four original HTML pages remain in place. JavaScript is loaded as ES modules and shared features are split into modules under assets/js/modules/.

## 8. Current Limitations and Next Steps

- A first administrator account must be created or promoted through the documented Supabase bootstrap procedure.
- Real-world user records must be entered; the database is not prefilled with fictitious students or grades.
- A dedicated teacher portal is not yet implemented.
- Online payment processing is not connected; invoices can be recorded and viewed, but payment status requires a trusted payment integration.
- File uploads and private storage policies for learning materials are planned; the current resource workflow accepts external links.
- QR attendance, automatic achievement rules, and the AI learning assistant are planned follow-up features.
- PDF reports currently use the browser's print dialog rather than a server-generated PDF service.
- End-to-end tests with administrator, student, and parent accounts are pending initial account setup.

## 9. Conclusion

The goal is to deliver a secure, connected school platform in which the administrator records trusted information and each student or parent sees only the information relevant to their account.

**Written by: Abolfazl**
