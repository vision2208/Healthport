import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: 'patient' | 'doctor';
  medical_id?: string;
  login_id?: string;
  blood_group?: string;
  date_of_birth?: string;
  gender?: string;
  weight?: string;
  height?: string;
  emergency_contact?: string;
  emergency_phone?: string;
  allergies?: string[];
  conditions?: string[];
  specialization?: string;
  phone?: string;
  address?: string;
  occupation?: string;
  marital_status?: string;
  blood_pressure?: string;
  glucose_level?: string;
  cholesterol?: string;
  insurance_provider?: string;
  insurance_id?: string;
  primary_doctor?: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null, session: null, profile: null, loading: true,
  signOut: async () => {}, refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const IS_CONFIGURED = !!(
  SUPABASE_URL && SUPABASE_KEY &&
  !SUPABASE_URL.includes('your-project-id') &&
  !SUPABASE_KEY.includes('your-anon-key') &&
  SUPABASE_URL.includes('supabase.co')
);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]       = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async (authUser: User) => {
    // Role from auth metadata — set at signup, always reliable
    const metaRole = (authUser.user_metadata?.role as 'patient' | 'doctor') || 'patient';

    try {
      // Try patient_profiles first (has full profile data)
      const { data: pp } = await supabase
        .from('patient_profiles')
        .select('*')
        .eq('id', authUser.id)
        .single();

      if (pp) {
        const resolvedRole: 'patient' | 'doctor' =
          (pp.role === 'doctor' || pp.role === 'patient') ? pp.role : metaRole;
        // Silently fix wrong role in background
        if (resolvedRole !== pp.role) {
          supabase.from('patient_profiles').update({ role: resolvedRole }).eq('id', authUser.id).then(() => {});
        }
        setProfile({ ...pp, role: resolvedRole } as Profile);
        return;
      }

      // Try the profiles table (the schema's primary role table)
      const { data: p } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .single();

      if (p) {
        const resolvedRole: 'patient' | 'doctor' =
          (p.role === 'doctor' || p.role === 'patient') ? p.role : metaRole;
        setProfile({
          id: p.id,
          email: p.email ?? authUser.email ?? '',
          full_name: p.full_name ?? '',
          role: resolvedRole,
        } as Profile);
        return;
      }

      // No row in either table — create one from auth metadata
      const newProfile: Profile = {
        id: authUser.id,
        email: authUser.email ?? '',
        full_name: authUser.user_metadata?.full_name ?? '',
        role: metaRole,
      };
      // Insert into patient_profiles
      supabase.from('patient_profiles').upsert(
        { ...newProfile, login_id: (metaRole === 'doctor' ? 'DR' : 'PT') + '-' + Math.random().toString(36).substring(2,8).toUpperCase() },
        { onConflict: 'id', ignoreDuplicates: true }
      ).then(() => {});
      setProfile(newProfile);

    } catch {
      // Any error — fall back to auth metadata so the app still routes correctly
      setProfile({
        id: authUser.id,
        email: authUser.email ?? '',
        full_name: authUser.user_metadata?.full_name ?? '',
        role: metaRole,
      });
    }
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user);
  };

  useEffect(() => {
    if (!IS_CONFIGURED) { setLoading(false); return; }

    let settled = false;
    const settle = () => { if (!settled) { settled = true; setLoading(false); } };
    const hardTimeout = setTimeout(settle, 5000);

    const init = async () => {
      try {
        const { data } = await Promise.race([
          supabase.auth.getSession(),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000)),
        ]) as any;
        const s: Session | null = data?.session ?? null;
        setSession(s);
        setUser(s?.user ?? null);
        if (s?.user) await fetchProfile(s.user);
      } catch {
        setUser(null); setSession(null); setProfile(null);
      } finally {
        clearTimeout(hardTimeout);
        settle();
      }
    };

    init();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, s) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.user) await fetchProfile(s.user);
      else setProfile(null);
      settle();
    });

    return () => { clearTimeout(hardTimeout); subscription.unsubscribe(); };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null); setSession(null); setProfile(null);
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, loading, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}
