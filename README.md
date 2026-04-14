# HealthPort — Unified Medical Platform

Full-stack medical management system with two distinct portals:

## Patient Portal
- Personal health dashboard (light UI)
- Medical files with upload/download
- Appointment scheduling + email reminders
- Medication tracking with reminders
- Doctor contacts book
- Full profile management

## Doctor Platform
- Dark clinical UI
- Patient registry (paginated, filterable, searchable)
- Patient folders organised by hospital
- Medical entry creation (consultation, lab, X-ray, prescription, surgery, vitals)
- Vitals recording with anomaly colour-coding
- Appointment scheduling per patient
- Sequential medical timeline
- Analytics (conditions, blood groups, age distribution)
- Doctor profile management

## Setup
1. Copy `.env.example` to `.env`
2. Fill in your Supabase URL and anon key
3. Run the SQL from `supabase/migrations/` in order in Supabase SQL editor
4. Also run `supabase/doctor_platform_schema.sql` for the doctor tables
5. `npm install && npm run dev`

## Roles
- Sign up with role = `patient` → Patient Portal
- Sign up with role = `doctor` → Doctor Platform (dark)
