import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Eye, EyeOff, Loader2, AlertCircle, Stethoscope, User, ShieldCheck, Activity, Mail } from 'lucide-react';
import { toast } from 'sonner';

type Role = 'patient' | 'doctor';
type Mode = 'login' | 'signup' | 'forgot';

export function LoginPage() {
  const [role, setRole]               = useState<Role>('patient');
  const [mode, setMode]               = useState<Mode>('login');
  const [email, setEmail]             = useState('');
  const [password, setPassword]       = useState('');
  const [confirmPw, setConfirmPw]     = useState('');
  const [showPw, setShowPw]           = useState(false);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');
  const [info, setInfo]               = useState('');

  const clearError = () => setError('');
  const reset = () => { setError(''); setInfo(''); };
  const switchMode = (m: Mode) => { setMode(m); setError(''); setInfo(''); setPassword(''); setConfirmPw(''); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    reset();

    // ── Forgot password ─────────────────────────────────────────────────────
    if (mode === 'forgot') {
      if (!email.trim()) { setError('Enter your email address first.'); return; }
      setLoading(true);
      const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim());
      setLoading(false);
      if (err) setError(err.message);
      else setInfo('Password reset link sent! Check your inbox (and spam folder).');
      return;
    }

    // ── Basic validation ─────────────────────────────────────────────────────
    if (!email.trim())    { setError('Email address is required.'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    if (mode === 'signup' && password !== confirmPw) { setError('Passwords do not match.'); return; }

    setLoading(true);

    try {
      if (mode === 'signup') {
        // ── Sign Up ───────────────────────────────────────────────────────────
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { role } },
        });

        if (signUpErr) {
          // "User already registered" — just try to sign them in instead
          if (signUpErr.message.toLowerCase().includes('already') ||
              signUpErr.message.toLowerCase().includes('registered')) {
            setError('This email is already registered. Try signing in instead, or use "Forgot password" if you forgot your password.');
          } else {
            setError(signUpErr.message);
          }
          setLoading(false);
          return;
        }

        if (data.user && !data.session) {
          // Email confirmation is ON in Supabase — user needs to verify
          setInfo('Account created! Check your email for a confirmation link, then come back and sign in.\n\n⚠️ Tip: To skip email confirmation, go to Supabase → Authentication → Providers → Email → turn OFF "Confirm email".');
          setLoading(false);
          return;
        }

        if (data.user && data.session) {
          // Auto-signed in (email confirm is OFF — good!)
          // Create profile row
          const loginId = (role === 'patient' ? 'PT' : 'DR') + '-' + Math.random().toString(36).substring(2,8).toUpperCase();
          await supabase.from('patient_profiles').upsert({
            id: data.user.id,
            email: data.user.email,
            role,
            full_name: '',
            login_id: loginId,
          }, { onConflict: 'id', ignoreDuplicates: true });
          toast.success('Account created! Welcome to Healthport 🎉');
          // AuthContext will detect the new session automatically
        }

      } else {
        // ── Sign In ────────────────────────────────────────────────────────────
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

        if (signInErr) {
          const msg = signInErr.message.toLowerCase();
          if (msg.includes('invalid') || msg.includes('credentials') || msg.includes('wrong')) {
            setError('Incorrect email or password. Double-check and try again.\n\nIf you just signed up and haven\'t confirmed your email yet, check your inbox first.');
          } else if (msg.includes('not confirmed') || msg.includes('email') && msg.includes('confirm')) {
            setError('Your email is not confirmed yet. Check your inbox for the confirmation link, or go to Supabase → Authentication → Email → turn OFF "Confirm email" to skip this.');
          } else if (msg.includes('fetch') || msg.includes('network')) {
            setError('Cannot connect to the server. Check your .env file has the correct Supabase URL and key, then restart npm run dev.');
          } else {
            setError(signInErr.message);
          }
          setLoading(false);
          return;
        }

        if (data.user) {
          // Ensure profile row exists (in case it was missed at signup)
          const { data: existing } = await supabase
            .from('patient_profiles')
            .select('id')
            .eq('id', data.user.id)
            .single();

          if (!existing) {
            const loginId = (role === 'patient' ? 'PT' : 'DR') + '-' + Math.random().toString(36).substring(2,8).toUpperCase();
            await supabase.from('patient_profiles').upsert({
              id: data.user.id,
              email: data.user.email,
              role,
              full_name: '',
              login_id: loginId,
            }, { onConflict: 'id', ignoreDuplicates: true });
          }

          toast.success('Welcome back!');
          // Send login alert (fire and forget — non-blocking)
          sendLoginAlert(data.user.email || email, role).catch(() => {});
        }
      }
    } catch (err: any) {
      const msg = err?.message || '';
      if (msg.includes('fetch') || msg.includes('network') || msg.includes('Failed to fetch')) {
        setError('Cannot reach Supabase. Make sure your .env has real values (not placeholders) and restart npm run dev.');
      } else {
        setError(msg || 'Something went wrong. Please try again.');
      }
    }

    setLoading(false);
  };

  async function sendLoginAlert(userEmail: string, userRole: string) {
    const time = new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
    await supabase.functions.invoke('send-login-alert', {
      body: { email: userEmail, role: userRole, time, device: navigator.userAgent.slice(0, 80) }
    });
  }

  // ── Styles ────────────────────────────────────────────────────────────────
  const inp: React.CSSProperties = {
    width: '100%', padding: '12px 16px', borderRadius: '12px',
    border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.05)',
    color: 'white', fontSize: '14px', outline: 'none',
    boxSizing: 'border-box', fontFamily: 'inherit',
    transition: 'border-color 0.2s',
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', fontFamily: "'DM Sans', sans-serif", background: 'linear-gradient(135deg, #0f172a 0%, #0d2340 50%, #0a3d3d 100%)' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Syne:wght@700;800&display=swap');
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeUp { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        .auth-card { animation: fadeUp 0.35s ease; }
        input::placeholder { color: rgba(100,116,139,0.7); }
        input:focus { border-color: rgba(56,189,248,0.6) !important; background: rgba(255,255,255,0.08) !important; }
        select option { background: #1e293b; color: white; }
      `}</style>

      {/* Left branding panel */}
      <div className="hidden lg:flex" style={{ width: '48%', flexDirection: 'column', justifyContent: 'space-between', padding: '52px', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position:'absolute', inset:0, opacity:0.04, backgroundImage:'linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)', backgroundSize:'48px 48px' }} />
        <div style={{ position:'absolute', top:'15%', left:'10%', width:'500px', height:'500px', borderRadius:'50%', opacity:0.07, background:'radial-gradient(circle,#38bdf8,transparent 70%)' }} />
        <div style={{ position:'absolute', bottom:'15%', right:'5%', width:'300px', height:'300px', borderRadius:'50%', opacity:0.07, background:'radial-gradient(circle,#2dd4bf,transparent 70%)' }} />

        {/* Logo */}
        <div style={{ position:'relative', display:'flex', alignItems:'center', gap:'12px' }}>
          <div style={{ width:'42px', height:'42px', borderRadius:'12px', background:'linear-gradient(135deg,#0ea5e9,#0d9488)', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 0 28px rgba(14,165,233,0.35)' }}>
            <Activity size={20} color="white" />
          </div>
          <span style={{ fontFamily:"'Syne',sans-serif", fontSize:'24px', fontWeight:800, color:'white', letterSpacing:'-0.5px' }}>Healthport</span>
        </div>

        {/* Hero */}
        <div style={{ position:'relative' }}>
          <p style={{ color:'#38bdf8', fontSize:'12px', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.12em', marginBottom:'16px' }}>Your Health, Digitized</p>
          <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:'54px', fontWeight:800, lineHeight:1.05, color:'white', letterSpacing:'-2px', marginBottom:'20px' }}>
            Your complete<br/>
            <span style={{ color:'#38bdf8' }}>health platform</span><br/>
            in one click .
          </h1>
          <p style={{ color:'#334155', fontSize:'16px', lineHeight:1.7, maxWidth:'380px', marginBottom:'36px' }}>
            Store medical history, manage hospital records, track appointments, and share with any doctor — instantly and securely.
          </p>
          <div style={{ display:'flex', gap:'36px' }}>
            {[{ val:'100%', label:'Encrypted' },{ val:'Instant', label:'QR Access' },{ val:'∞', label:'Records' }].map(s => (
              <div key={s.label}>
                <p style={{ fontFamily:"'Syne',sans-serif", fontSize:'30px', fontWeight:800, color:'#38bdf8', lineHeight:1 }}>{s.val}</p>
                <p style={{ color:'#1e293b', fontSize:'13px', marginTop:'4px' }}>{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        <p style={{ position:'relative', color:'#1e293b', fontSize:'12px' }}>© {new Date().getFullYear()} Healthport</p>
      </div>

      {/* Right form panel */}
      <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', padding:'24px' }}>
        <div className="auth-card" style={{ width:'100%', maxWidth:'420px' }}>

          {/* Mobile logo */}
          <div className="lg:hidden" style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'28px', justifyContent:'center' }}>
            <div style={{ width:'36px', height:'36px', borderRadius:'10px', background:'linear-gradient(135deg,#0ea5e9,#0d9488)', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <Activity size={18} color="white" />
            </div>
            <span style={{ fontFamily:"'Syne',sans-serif", fontSize:'20px', fontWeight:800, color:'white' }}>Healthport</span>
          </div>

          <div style={{ background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.08)', borderRadius:'24px', padding:'36px', backdropFilter:'blur(24px)' }}>

            {/* Role toggle (hidden on forgot) */}
            {mode !== 'forgot' && (
              <div style={{ display:'flex', gap:'6px', padding:'4px', borderRadius:'14px', background:'rgba(0,0,0,0.3)', marginBottom:'28px' }}>
                {([{ id:'patient', label:'Patient', Icon:User },{ id:'doctor', label:'Doctor', Icon:Stethoscope }] as const).map(r => (
                  <button key={r.id} type="button" onClick={() => setRole(r.id)}
                    style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:'7px', padding:'10px', borderRadius:'10px', border:'none', cursor:'pointer', fontSize:'13px', fontWeight:600, fontFamily:'inherit', transition:'all 0.2s',
                      background: role===r.id ? 'rgba(56,189,248,0.12)' : 'transparent',
                      color: role===r.id ? '#38bdf8' : '#475569',
                      outline: role===r.id ? '1px solid rgba(56,189,248,0.25)' : 'none',
                    }}>
                    <r.Icon size={14} /> {r.label}
                  </button>
                ))}
              </div>
            )}

            {/* Title */}
            <div style={{ marginBottom:'24px' }}>
              <h2 style={{ fontFamily:"'Syne',sans-serif", fontSize:'26px', fontWeight:800, color:'white', letterSpacing:'-0.5px', margin:'0 0 6px' }}>
                {mode==='login' ? 'Welcome back' : mode==='signup' ? 'Create account' : 'Reset password'}
              </h2>
              <p style={{ color:'#475569', fontSize:'14px', margin:0 }}>
                {mode==='login' ? `Sign in to your ${role} account`
                  : mode==='signup' ? `Register as a new ${role}`
                  : 'Get a password reset link by email'}
              </p>
            </div>

            {/* Info banner (success messages) */}
            {info && (
              <div style={{ display:'flex', alignItems:'flex-start', gap:'10px', padding:'14px', borderRadius:'12px', background:'rgba(16,185,129,0.1)', border:'1px solid rgba(16,185,129,0.25)', marginBottom:'16px' }}>
                <Mail size={16} style={{ color:'#34d399', flexShrink:0, marginTop:'1px' }} />
                <p style={{ color:'#6ee7b7', fontSize:'13px', lineHeight:1.5, margin:0, whiteSpace:'pre-wrap' }}>{info}</p>
              </div>
            )}

            {/* Error banner */}
            {error && (
              <div style={{ display:'flex', alignItems:'flex-start', gap:'10px', padding:'14px', borderRadius:'12px', background:'rgba(239,68,68,0.08)', border:'1px solid rgba(239,68,68,0.2)', marginBottom:'16px' }}>
                <AlertCircle size={16} style={{ color:'#f87171', flexShrink:0, marginTop:'1px' }} />
                <p style={{ color:'#fca5a5', fontSize:'13px', lineHeight:1.5, margin:0, whiteSpace:'pre-wrap' }}>{error}</p>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} style={{ display:'flex', flexDirection:'column', gap:'14px' }}>
              {/* Email */}
              <div>
                <label style={{ display:'block', fontSize:'11px', fontWeight:700, color:'#64748b', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'7px' }}>Email Address</label>
                <input type="email" value={email} onChange={e => { setEmail(e.target.value); clearError(); }}
                  placeholder={role==='patient' ? 'patient@email.com' : 'doctor@hospital.com'}
                  required autoComplete="email" style={inp} />
              </div>

              {/* Password */}
              {mode !== 'forgot' && (
                <div>
                  <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:'7px' }}>
                    <label style={{ fontSize:'11px', fontWeight:700, color:'#64748b', textTransform:'uppercase', letterSpacing:'0.08em' }}>Password</label>
                    {mode==='login' && (
                      <button type="button" onClick={() => switchMode('forgot')}
                        style={{ fontSize:'12px', color:'#38bdf8', background:'none', border:'none', cursor:'pointer', fontFamily:'inherit', padding:0 }}>
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div style={{ position:'relative' }}>
                    <input type={showPw ? 'text' : 'password'} value={password}
                      onChange={e => { setPassword(e.target.value); clearError(); }}
                      placeholder="••••••••" required minLength={6}
                      autoComplete={mode==='signup' ? 'new-password' : 'current-password'}
                      style={{ ...inp, paddingRight:'44px' }} />
                    <button type="button" onClick={() => setShowPw(p => !p)}
                      style={{ position:'absolute', right:'13px', top:'50%', transform:'translateY(-50%)', background:'none', border:'none', cursor:'pointer', color:'#475569', padding:'2px', display:'flex' }}>
                      {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {mode==='signup' && <p style={{ color:'#334155', fontSize:'11px', marginTop:'5px' }}>Must be at least 6 characters</p>}
                </div>
              )}

              {/* Confirm password */}
              {mode==='signup' && (
                <div>
                  <label style={{ display:'block', fontSize:'11px', fontWeight:700, color:'#64748b', textTransform:'uppercase', letterSpacing:'0.08em', marginBottom:'7px' }}>Confirm Password</label>
                  <input type={showPw ? 'text' : 'password'} value={confirmPw}
                    onChange={e => { setConfirmPw(e.target.value); clearError(); }}
                    placeholder="••••••••" required
                    style={inp} />
                </div>
              )}

              {/* Submit */}
              <button type="submit" disabled={loading}
                style={{ padding:'14px', borderRadius:'12px', border:'none', cursor:loading ? 'not-allowed' : 'pointer', fontSize:'15px', fontWeight:700, fontFamily:'inherit',
                  display:'flex', alignItems:'center', justifyContent:'center', gap:'8px', marginTop:'6px',
                  background: loading ? 'rgba(14,165,233,0.3)' : 'linear-gradient(135deg,#0ea5e9 0%,#0d9488 100%)',
                  color:'white', opacity: loading ? 0.8 : 1, transition:'opacity 0.2s',
                }}>
                {loading
                  ? <><Loader2 size={16} style={{ animation:'spin 0.8s linear infinite' }} />Please wait...</>
                  : mode==='login' ? 'Sign In →'
                  : mode==='signup' ? 'Create Account →'
                  : 'Send Reset Link →'}
              </button>
            </form>

            {/* Mode switcher */}
            <p style={{ textAlign:'center', marginTop:'20px', fontSize:'13px', color:'#334155' }}>
              {mode==='login' && <>Don't have an account?{' '}
                <button type="button" onClick={() => switchMode('signup')}
                  style={{ color:'#38bdf8', fontWeight:700, background:'none', border:'none', cursor:'pointer', fontSize:'13px', fontFamily:'inherit' }}>
                  Sign up free
                </button>
              </>}
              {mode==='signup' && <>Already have an account?{' '}
                <button type="button" onClick={() => switchMode('login')}
                  style={{ color:'#38bdf8', fontWeight:700, background:'none', border:'none', cursor:'pointer', fontSize:'13px', fontFamily:'inherit' }}>
                  Sign in
                </button>
              </>}
              {mode==='forgot' && <>
                <button type="button" onClick={() => switchMode('login')}
                  style={{ color:'#38bdf8', fontWeight:700, background:'none', border:'none', cursor:'pointer', fontSize:'13px', fontFamily:'inherit' }}>
                  ← Back to Sign In
                </button>
              </>}
            </p>

            {/* Security note */}
            <div style={{ display:'flex', alignItems:'center', gap:'8px', marginTop:'16px', padding:'10px 12px', borderRadius:'10px', background:'rgba(0,0,0,0.2)', border:'1px solid rgba(255,255,255,0.04)' }}>
              <ShieldCheck size={13} style={{ color:'#2dd4bf', flexShrink:0 }} />
              <p style={{ color:'#1e293b', fontSize:'11px', margin:0, lineHeight:1.5 }}>
                {mode==='login'
                  ? 'A login alert will be sent to your email for security.'
                  : 'Your data is encrypted and stored securely.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
