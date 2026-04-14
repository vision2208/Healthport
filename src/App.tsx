import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { ThemeProvider } from '@/components/ThemeProvider';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { LoginPage } from '@/components/auth/LoginPage';
import { PatientDashboard } from '@/components/patient/PatientDashboard';
import { DoctorDashboard } from '@/components/doctor/DoctorDashboard';

function AppContent() {
  const { user, profile, loading } = useAuth();
  const [forceShow, setForceShow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setForceShow(true), 5500); return () => clearTimeout(t); }, []);

  if (loading && !forceShow) return (
    <div style={{ minHeight:'100vh', background:'linear-gradient(135deg,#0c1220,#0f2744)', display:'flex', alignItems:'center', justifyContent:'center' }}>
      <div style={{ textAlign:'center' }}>
        <div style={{ width:42, height:42, border:'3px solid rgba(255,255,255,0.08)', borderTop:'3px solid #14b8a6', borderRadius:'50%', animation:'spin 0.8s linear infinite', margin:'0 auto 14px' }} />
        <p style={{ color:'rgba(255,255,255,0.25)', fontSize:13, fontFamily:'sans-serif', margin:0 }}>Loading HealthPort…</p>
      </div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  if (!user) return <LoginPage />;
  if (profile?.role === 'doctor') return <DoctorDashboard />;
  return <PatientDashboard />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
        <Toaster position="top-right" richColors closeButton />
      </AuthProvider>
    </ThemeProvider>
  );
}
