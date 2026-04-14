-- ================================================================
--  HealthPort — COMPLETE SETUP SQL
--  Run this ONCE in Supabase → SQL Editor
--  Safe to re-run — uses IF NOT EXISTS and ADD COLUMN IF NOT EXISTS
-- ================================================================

-- ── Extensions ───────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ── Drop broken triggers first ───────────────────────────────────
DROP TRIGGER IF EXISTS on_auth_user_created    ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_role_sync  ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user()         CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_user_role()    CASCADE;

-- ================================================================
--  TABLE 1: profiles  (primary role routing table)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email       TEXT,
  full_name   TEXT DEFAULT '',
  role        TEXT DEFAULT 'patient' CHECK (role IN ('patient','doctor','admin')),
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.profiles TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 2: patient_profiles  (patient personal health data + role)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.patient_profiles (
  id                UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email             TEXT,
  full_name         TEXT DEFAULT '',
  role              TEXT DEFAULT 'patient',
  login_id          TEXT,
  date_of_birth     TEXT,
  gender            TEXT,
  blood_group       TEXT,
  weight            TEXT,
  height            TEXT,
  phone             TEXT,
  emergency_contact TEXT,
  emergency_phone   TEXT,
  allergies         TEXT[] DEFAULT '{}',
  conditions        TEXT[] DEFAULT '{}',
  profile_complete  BOOLEAN DEFAULT FALSE,
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

-- Add any missing columns to existing patient_profiles table
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS phone             TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS date_of_birth     TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS gender            TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS blood_group       TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS weight            TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS height            TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS emergency_contact TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS emergency_phone   TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS allergies         TEXT[] DEFAULT '{}';
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS conditions        TEXT[] DEFAULT '{}';
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS login_id          TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS profile_complete  BOOLEAN DEFAULT FALSE;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS role              TEXT DEFAULT 'patient';
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS email             TEXT;
ALTER TABLE public.patient_profiles ADD COLUMN IF NOT EXISTS full_name         TEXT DEFAULT '';

ALTER TABLE public.patient_profiles DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.patient_profiles TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 3: doctor_profiles
-- ================================================================
CREATE TABLE IF NOT EXISTS public.doctor_profiles (
  id                   UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email                TEXT,
  full_name            TEXT NOT NULL DEFAULT '',
  specialization       TEXT,
  hospital_affiliation TEXT,
  license_number       TEXT,
  phone                TEXT,
  created_at           TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.doctor_profiles ADD COLUMN IF NOT EXISTS email                TEXT;
ALTER TABLE public.doctor_profiles ADD COLUMN IF NOT EXISTS specialization       TEXT;
ALTER TABLE public.doctor_profiles ADD COLUMN IF NOT EXISTS hospital_affiliation TEXT;
ALTER TABLE public.doctor_profiles ADD COLUMN IF NOT EXISTS license_number       TEXT;
ALTER TABLE public.doctor_profiles ADD COLUMN IF NOT EXISTS phone                TEXT;
ALTER TABLE public.doctor_profiles DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.doctor_profiles TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 4: patients  (doctor-managed registry)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.patients (
  id                 UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patient_code       TEXT UNIQUE,
  user_id            UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_doctor  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name          TEXT NOT NULL DEFAULT '',
  date_of_birth      DATE,
  gender             TEXT,
  blood_group        TEXT,
  weight_kg          NUMERIC(5,1),
  height_cm          NUMERIC(5,1),
  phone              TEXT,
  city               TEXT,
  status             TEXT DEFAULT 'active' CHECK (status IN ('active','inactive','critical')),
  allergies          TEXT[] DEFAULT '{}',
  conditions         TEXT[] DEFAULT '{}',
  medications        TEXT[] DEFAULT '{}',
  emergency_name     TEXT,
  emergency_phone    TEXT,
  emergency_relation TEXT,
  insurance_provider TEXT,
  notes              TEXT,
  linking_id         TEXT,
  created_at         TIMESTAMPTZ DEFAULT NOW(),
  updated_at         TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS user_id            UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS created_by_doctor  UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS patient_code       TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS weight_kg          NUMERIC(5,1);
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS height_cm          NUMERIC(5,1);
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS city               TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS status             TEXT DEFAULT 'active';
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS medications        TEXT[] DEFAULT '{}';
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS emergency_name     TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS emergency_phone    TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS emergency_relation TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS insurance_provider TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS notes              TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS linking_id         TEXT;
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS allergies          TEXT[] DEFAULT '{}';
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS conditions         TEXT[] DEFAULT '{}';
ALTER TABLE public.patients ADD COLUMN IF NOT EXISTS updated_at         TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.patients DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.patients TO postgres, anon, authenticated, service_role;

-- Auto-generate patient_code
CREATE SEQUENCE IF NOT EXISTS patient_code_seq START 1001 INCREMENT 1;
CREATE OR REPLACE FUNCTION public.gen_patient_code()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.patient_code IS NULL OR NEW.patient_code = '' THEN
    NEW.patient_code := 'MQ-' || LPAD(nextval('patient_code_seq')::TEXT, 5, '0');
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS patients_code_trg ON public.patients;
CREATE TRIGGER patients_code_trg
  BEFORE INSERT ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.gen_patient_code();

-- ================================================================
--  TABLE 5: vitals
-- ================================================================
CREATE TABLE IF NOT EXISTS public.vitals (
  id                 UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patient_id         UUID REFERENCES public.patients(id) ON DELETE CASCADE NOT NULL,
  recorded_by        UUID REFERENCES auth.users(id),
  recorder_name      TEXT,
  blood_pressure_sys INT,
  blood_pressure_dia INT,
  heart_rate         INT,
  temperature        NUMERIC(4,1),
  oxygen_sat         INT,
  glucose            NUMERIC(5,2),
  weight_kg          NUMERIC(5,1),
  notes              TEXT,
  recorded_at        TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.vitals DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.vitals TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 6: patient_hospitals
-- ================================================================
CREATE TABLE IF NOT EXISTS public.patient_hospitals (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patient_id      UUID REFERENCES public.patients(id) ON DELETE CASCADE,
  created_by      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_role TEXT DEFAULT 'doctor',
  name            TEXT NOT NULL,
  address         TEXT,
  phone           TEXT,
  cover_color     TEXT DEFAULT 'teal',
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.patient_hospitals DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.patient_hospitals TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 7: patient_hospital_entries
-- ================================================================
CREATE TABLE IF NOT EXISTS public.patient_hospital_entries (
  id              UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  hospital_id     UUID REFERENCES public.patient_hospitals(id) ON DELETE CASCADE,
  patient_id      UUID REFERENCES public.patients(id) ON DELETE CASCADE,
  created_by      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_role TEXT DEFAULT 'doctor',
  creator_name    TEXT,
  entry_type      TEXT DEFAULT 'consultation',
  title           TEXT NOT NULL,
  content         TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.patient_hospital_entries DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.patient_hospital_entries TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 8: appointments  (doctor-managed)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.appointments (
  id               UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patient_id       UUID,
  patient_name     TEXT,
  doctor_name      TEXT,
  appointment_date DATE,
  appointment_time TIME,
  appointment_type TEXT DEFAULT 'checkup',
  status           TEXT DEFAULT 'upcoming',
  reason           TEXT,
  notes            TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS patient_id       UUID;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS patient_name     TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS doctor_name      TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS appointment_time TIME;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS appointment_type TEXT DEFAULT 'checkup';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS reason           TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS notes            TEXT;
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_status_check
  CHECK (status IN ('upcoming','scheduled','completed','cancelled','no-show'));
ALTER TABLE public.appointments ALTER COLUMN status SET DEFAULT 'upcoming';
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_patient_id_fkey;
ALTER TABLE public.appointments DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.appointments TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 9: doctor_contacts  (patient portal)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.doctor_contacts (
  id             UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patient_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name           TEXT NOT NULL,
  specialization TEXT,
  hospital       TEXT,
  phone          TEXT,
  email          TEXT,
  address        TEXT,
  notes          TEXT,
  color          TEXT DEFAULT '#0ea5e9',
  created_at     TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.doctor_contacts DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.doctor_contacts TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 10: patient_files
-- ================================================================
CREATE TABLE IF NOT EXISTS public.patient_files (
  id           UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patient_id   UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  doctor_id    UUID REFERENCES public.doctor_contacts(id) ON DELETE SET NULL,
  title        TEXT NOT NULL,
  description  TEXT,
  file_type    TEXT NOT NULL,
  file_name    TEXT,
  file_size    BIGINT,
  storage_path TEXT,
  file_date    DATE,
  tags         TEXT[] DEFAULT '{}',
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.patient_files DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.patient_files TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 11: patient_appointments  (patient portal)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.patient_appointments (
  id               UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patient_id       UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  doctor_id        UUID REFERENCES public.doctor_contacts(id) ON DELETE SET NULL,
  doctor_name      TEXT,
  hospital         TEXT,
  appointment_date TIMESTAMPTZ NOT NULL,
  appointment_type TEXT DEFAULT 'consultation',
  reason           TEXT,
  notes            TEXT,
  status           TEXT DEFAULT 'upcoming',
  created_at       TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.patient_appointments DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.patient_appointments TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 12: medications
-- ================================================================
CREATE TABLE IF NOT EXISTS public.medications (
  id             UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patient_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  doctor_id      UUID REFERENCES public.doctor_contacts(id) ON DELETE SET NULL,
  name           TEXT NOT NULL,
  dosage         TEXT,
  frequency      TEXT,
  start_date     DATE,
  end_date       DATE,
  instructions   TEXT,
  is_active      BOOLEAN DEFAULT TRUE,
  reminder_times TEXT[] DEFAULT '{}',
  created_at     TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.medications DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.medications TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TABLE 13: patient_record_files  (doctor-uploaded files)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.patient_record_files (
  id           UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  patient_id   UUID REFERENCES public.patients(id) ON DELETE CASCADE NOT NULL,
  uploaded_by  UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title        TEXT NOT NULL,
  description  TEXT,
  file_type    TEXT NOT NULL DEFAULT 'other',
  file_name    TEXT,
  file_size    BIGINT,
  storage_path TEXT,
  file_date    DATE,
  tags         TEXT[] DEFAULT '{}',
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE public.patient_record_files DISABLE ROW LEVEL SECURITY;
GRANT ALL ON public.patient_record_files TO postgres, anon, authenticated, service_role;

-- ================================================================
--  TRIGGER: auto-create profile rows on every signup
-- ================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role     TEXT;
  v_login_id TEXT;
BEGIN
  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'patient');
  v_login_id := CASE WHEN v_role = 'doctor' THEN 'DR' ELSE 'PT' END
                || '-' || UPPER(SUBSTRING(MD5(NEW.id::TEXT), 1, 6));

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name',''), v_role)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, email = EXCLUDED.email;

  INSERT INTO public.patient_profiles (id, email, full_name, role, login_id)
  VALUES (NEW.id, NEW.email, COALESCE(NEW.raw_user_meta_data->>'full_name',''), v_role, v_login_id)
  ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, email = EXCLUDED.email;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ================================================================
--  FIX all existing users
-- ================================================================
UPDATE public.patient_profiles p
SET role = COALESCE((SELECT raw_user_meta_data->>'role' FROM auth.users WHERE id = p.id), 'patient')
WHERE role IS NULL OR role = '' OR role NOT IN ('doctor','patient');

UPDATE public.profiles p
SET role = COALESCE((SELECT raw_user_meta_data->>'role' FROM auth.users WHERE id = p.id), 'patient')
WHERE role IS NULL OR role = '' OR role NOT IN ('doctor','patient','admin');

INSERT INTO public.profiles (id, email, full_name, role)
SELECT u.id, u.email, COALESCE(u.raw_user_meta_data->>'full_name',''),
  COALESCE(u.raw_user_meta_data->>'role','patient')
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = u.id)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.patient_profiles (id, email, full_name, role, login_id)
SELECT u.id, u.email, COALESCE(u.raw_user_meta_data->>'full_name',''),
  COALESCE(u.raw_user_meta_data->>'role','patient'),
  CASE WHEN COALESCE(u.raw_user_meta_data->>'role','patient')='doctor' THEN 'DR-' ELSE 'PT-' END
    || UPPER(SUBSTRING(MD5(u.id::TEXT),1,6))
FROM auth.users u
WHERE NOT EXISTS (SELECT 1 FROM public.patient_profiles WHERE id = u.id)
ON CONFLICT (id) DO NOTHING;

-- Update existing patients linking_id from name + phone
UPDATE public.patients
SET linking_id =
  UPPER(
    SUBSTRING(SPLIT_PART(full_name,' ',1),1,1) ||
    SUBSTRING(SPLIT_PART(full_name,' ',2),1,1)
  ) || '-' || REGEXP_REPLACE(COALESCE(phone,''),'[^0-9]','','g')
WHERE phone IS NOT NULL AND phone != '' AND linking_id IS NULL;

-- ================================================================
--  INDEXES
-- ================================================================
CREATE INDEX IF NOT EXISTS idx_pts_code      ON public.patients(patient_code);
CREATE INDEX IF NOT EXISTS idx_pts_user_id   ON public.patients(user_id);
CREATE INDEX IF NOT EXISTS idx_pts_linking   ON public.patients(linking_id);
CREATE INDEX IF NOT EXISTS idx_pts_status    ON public.patients(status);
CREATE INDEX IF NOT EXISTS idx_pts_date      ON public.patients(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pts_name      ON public.patients USING gin(full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_vt_pt         ON public.vitals(patient_id);
CREATE INDEX IF NOT EXISTS idx_ph_pt         ON public.patient_hospitals(patient_id);
CREATE INDEX IF NOT EXISTS idx_phe_hosp      ON public.patient_hospital_entries(hospital_id);
CREATE INDEX IF NOT EXISTS idx_ap_pt         ON public.appointments(patient_id);
CREATE INDEX IF NOT EXISTS idx_prf_pt        ON public.patient_record_files(patient_id);

-- ================================================================
--  STORAGE BUCKETS
-- ================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('patient-files','patient-files',false,20971520,
  ARRAY['image/jpeg','image/png','image/webp','application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('patient-records','patient-records',false,20971520,
  ARRAY['image/jpeg','image/png','image/webp','image/gif','application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "patient_files_upload" ON storage.objects;
DROP POLICY IF EXISTS "patient_files_select" ON storage.objects;
DROP POLICY IF EXISTS "patient_files_delete" ON storage.objects;
DROP POLICY IF EXISTS "records_upload"        ON storage.objects;
DROP POLICY IF EXISTS "records_select"        ON storage.objects;
DROP POLICY IF EXISTS "records_update"        ON storage.objects;
DROP POLICY IF EXISTS "records_delete"        ON storage.objects;

CREATE POLICY "storage_all" ON storage.objects FOR ALL
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

-- ================================================================
--  VERIFY — shows your accounts and columns
-- ================================================================
SELECT p.email, p.role, p.phone, p.blood_group, p.full_name, p.login_id
FROM public.patient_profiles p
ORDER BY p.created_at DESC
LIMIT 20;

-- ================================================================
--  DONE
-- ================================================================
