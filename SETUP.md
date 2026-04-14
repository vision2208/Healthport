# HealthPort — Setup Guide

## Step 1: Configure Environment
Your `.env` file already has the Supabase credentials. If you need to change them:
```
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Step 2: Run the Database SQL (ONCE)
1. Go to your Supabase project → **SQL Editor**
2. Open the file: `supabase/RUN_THIS_IN_SUPABASE.sql`
3. Paste the entire contents and click **Run**
4. You will see a table of your existing users with their roles at the end — confirm it looks correct

## Step 3: Disable Email Confirmation (recommended for development)
Go to Supabase → **Authentication** → **Providers** → **Email** → Turn OFF **"Confirm email"**
This lets users sign up and log in immediately without email verification.

## Step 4: Install & Run
```bash
npm install
npm run dev
```

## How it works
- Sign up selecting **Doctor** tab → routes to dark Doctor Dashboard
- Sign up selecting **Patient** tab → routes to Patient Dashboard
- The trigger automatically creates profile rows on every signup — no manual SQL ever needed again

## File Structure
```
src/
  contexts/AuthContext.tsx        ← Fixed: reads role from both tables + auth metadata fallback
  integrations/supabase/client.ts ← Supabase client
  components/
    auth/LoginPage.tsx             ← Login/signup with Doctor/Patient tab
    doctor/DoctorDashboard.tsx     ← Dark clinical doctor UI
    patient/PatientDashboard.tsx   ← Patient portal
  App.tsx                          ← Routes based on profile.role

supabase/
  RUN_THIS_IN_SUPABASE.sql        ← THE ONLY SQL FILE YOU NEED TO RUN
```
