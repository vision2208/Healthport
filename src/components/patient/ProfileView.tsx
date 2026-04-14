import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useTheme } from '@/components/ThemeProvider';
import { toast } from 'sonner';
import {
  User, Activity, Phone, AlertTriangle,
  Edit3, Save, X, Loader2
} from 'lucide-react';

// ── Standalone Row component — defined OUTSIDE ProfileView so it never remounts ──
function Row({ label, viewVal, editing, isDark, children }: {
  label: string; viewVal: string; editing: boolean; isDark: boolean; children: React.ReactNode;
}) {
  const labelS: React.CSSProperties = {
    fontSize: 11, fontWeight: 600,
    color: isDark ? '#94a3b8' : '#6b7280',
    textTransform: 'uppercase', letterSpacing: '0.06em',
    display: 'block', marginBottom: 6,
  };
  const valueS: React.CSSProperties = {
    fontSize: 14, fontWeight: 600,
    color: isDark ? '#e2e8f0' : '#111827',
    margin: 0, lineHeight: 1.5,
  };
  return (
    <div style={{ minWidth: 0 }}>
      <label style={labelS}>{label}</label>
      {editing ? children : <p style={valueS}>{viewVal || '—'}</p>}
    </div>
  );
}

// ── Stable input — value/onChange passed as props, no closure capture ──
function Inp({ value, onChange, placeholder, type = 'text', isDark, accentColor = '#0ea5e9' }: {
  value: string; onChange: (v: string) => void; placeholder?: string;
  type?: string; isDark: boolean; accentColor?: string;
}) {
  const base: React.CSSProperties = {
    display: 'block', width: '100%', padding: '11px 14px',
    borderRadius: 10,
    border: `1.5px solid ${isDark ? 'rgba(255,255,255,0.18)' : '#d1d5db'}`,
    background: isDark ? '#2a3347' : '#ffffff',
    color: isDark ? '#f1f5f9' : '#111827',
    fontSize: 14, fontFamily: 'inherit', outline: 'none',
    boxSizing: 'border-box', lineHeight: '1.5',
    transition: 'border-color 0.15s, box-shadow 0.15s',
  };
  return (
    <input
      type={type}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      style={base}
      onFocus={e => {
        e.currentTarget.style.borderColor = accentColor;
        e.currentTarget.style.boxShadow = `0 0 0 3px ${accentColor}28`;
      }}
      onBlur={e => {
        e.currentTarget.style.borderColor = isDark ? 'rgba(255,255,255,0.18)' : '#d1d5db';
        e.currentTarget.style.boxShadow = 'none';
      }}
    />
  );
}

// ── Stable select ──
function Sel({ value, onChange, isDark, accentColor = '#0ea5e9', children }: {
  value: string; onChange: (v: string) => void;
  isDark: boolean; accentColor?: string; children: React.ReactNode;
}) {
  const base: React.CSSProperties = {
    display: 'block', width: '100%', padding: '11px 14px',
    borderRadius: 10,
    border: `1.5px solid ${isDark ? 'rgba(255,255,255,0.18)' : '#d1d5db'}`,
    background: isDark ? '#2a3347' : '#ffffff',
    color: isDark ? '#f1f5f9' : '#111827',
    fontSize: 14, fontFamily: 'inherit', outline: 'none',
    boxSizing: 'border-box', cursor: 'pointer',
    transition: 'border-color 0.15s, box-shadow 0.15s',
  };
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      style={base}
      onFocus={e => {
        e.currentTarget.style.borderColor = accentColor;
        e.currentTarget.style.boxShadow = `0 0 0 3px ${accentColor}28`;
      }}
      onBlur={e => {
        e.currentTarget.style.borderColor = isDark ? 'rgba(255,255,255,0.18)' : '#d1d5db';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {children}
    </select>
  );
}

// ═══════════════════════════════════════════════════
// MAIN PROFILE VIEW
// ═══════════════════════════════════════════════════
export function ProfileView({ uid, user, profileData, onSaved }: any) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<any>(profileData || {});
  const initializedRef = useRef(false);

  // Load profile data once on mount or when profileData first arrives
  useEffect(() => {
    if (profileData && !initializedRef.current) {
      initializedRef.current = true;
      setForm({ ...profileData });
    }
  }, [profileData]);

  // Stable setter — doesn't recreate on every render
  const set = useCallback((k: string, v: any) => {
    setForm((p: any) => ({ ...p, [k]: v }));
  }, []);

  const save = async () => {
    setSaving(true);
    const parseArr = (v: any) =>
      Array.isArray(v) ? v : (v || '').split(',').map((s: string) => s.trim()).filter(Boolean);
    const { data, error } = await supabase
      .from('patient_profiles')
      .update({
        full_name: form.full_name || null,
        phone: form.phone || null,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender || null,
        blood_group: form.blood_group || null,
        weight: form.weight || null,
        height: form.height || null,
        emergency_contact: form.emergency_contact || null,
        emergency_phone: form.emergency_phone || null,
        allergies: parseArr(form.allergies),
        conditions: parseArr(form.conditions),
      })
      .eq('id', uid)
      .select()
      .single();
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    onSaved(data);
    setEditing(false);
    initializedRef.current = false; // allow re-sync after save
    toast.success('Profile updated!');
  };

  const cancel = useCallback(() => {
    setEditing(false);
    if (profileData) setForm({ ...profileData });
  }, [profileData]);

  // Derived display values
  const av = (form.full_name || user?.email || 'P')
    .split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase();
  const bColors: Record<string, string> = {
    'A+': '#ef4444', 'A-': '#f97316', 'B+': '#8b5cf6', 'B-': '#a78bfa',
    'AB+': '#0ea5e9', 'AB-': '#38bdf8', 'O+': '#10b981', 'O-': '#14b8a6',
  };
  const bc = bColors[form.blood_group] || '#94a3b8';
  const age = (() => {
    if (!form.date_of_birth) return null;
    const b = new Date(form.date_of_birth), n = new Date();
    let a = n.getFullYear() - b.getFullYear();
    if (n < new Date(n.getFullYear(), b.getMonth(), b.getDate())) a--;
    return a;
  })();
  // Linking ID — SAME formula as doctor side so they always match
  // Format: FirstInitial + LastInitial + "-" + PhoneDigitsOnly
  // Example: "Manthan Nalavade" + "9158294146" → "MN-9158294146"
  const linkingId = (() => {
    const parts = (form.full_name || '').trim().split(' ').filter(Boolean);
    if (!parts.length) return '—';
    const ini = parts.length >= 2
      ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
      : parts[0].substring(0, 2).toUpperCase();
    const ph = (form.phone || '').replace(/[^0-9]/g, '');
    return ph ? `${ini}-${ph}` : (ini || '—');
  })();
  const allergiesStr = Array.isArray(form.allergies) ? form.allergies.join(', ') : (form.allergies || '');
  const conditionsStr = Array.isArray(form.conditions) ? form.conditions.join(', ') : (form.conditions || '');
  const allergiesArr = Array.isArray(form.allergies)
    ? form.allergies : (form.allergies || '').split(',').map((s: string) => s.trim()).filter(Boolean);
  const conditionsArr = Array.isArray(form.conditions)
    ? form.conditions : (form.conditions || '').split(',').map((s: string) => s.trim()).filter(Boolean);

  // Card style
  const cardS: React.CSSProperties = {
    background: isDark ? '#1c2333' : '#ffffff',
    border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : '#e5e7eb'}`,
    borderRadius: 20, padding: 24,
    boxShadow: isDark ? 'none' : '0 1px 4px rgba(0,0,0,0.04)',
  };

  const SectionHdr = ({ icon, title, color }: { icon: React.ReactNode; title: string; color: string }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 20, paddingBottom: 14, borderBottom: `1px solid ${isDark ? 'rgba(255,255,255,0.06)' : '#f3f4f6'}` }}>
      <div style={{ width: 32, height: 32, borderRadius: 9, background: `${color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</div>
      <p style={{ fontWeight: 700, fontSize: 14, color: isDark ? '#f1f5f9' : '#111827', margin: 0 }}>{title}</p>
    </div>
  );

  return (
    <div style={{ maxWidth: 820, margin: '0 auto', paddingBottom: 40 }}>

      {/* ── Hero ── */}
      <div style={{ background: 'linear-gradient(135deg,#0c1220 0%,#0f2744 60%,#0a1f40 100%)', borderRadius: 24, padding: '28px 32px', marginBottom: 24, position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: '50%', background: 'rgba(14,165,233,0.07)' }} />
        <div style={{ position: 'absolute', bottom: -30, right: 120, width: 140, height: 140, borderRadius: '50%', background: 'rgba(99,102,241,0.07)' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
            <div style={{ width: 68, height: 68, borderRadius: 18, background: 'linear-gradient(135deg,#0ea5e9,#6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800, color: 'white', flexShrink: 0, boxShadow: '0 8px 24px rgba(14,165,233,0.35)' }}>
              {av}
            </div>
            <div style={{ minWidth: 0 }}>
              <h1 style={{ fontSize: 20, fontWeight: 800, color: 'white', margin: '0 0 3px', letterSpacing: '-0.3px' }}>
                {form.full_name || user?.email?.split('@')[0] || 'Patient'}
              </h1>
              <p style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', margin: 0 }}>{user?.email}</p>
              <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                {form.blood_group && <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: `${bc}22`, color: bc, border: `1px solid ${bc}35` }}>🩸 {form.blood_group}</span>}
                {form.gender && <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(255,255,255,0.09)', color: 'rgba(255,255,255,0.6)' }}>{form.gender}</span>}
                {age !== null && <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: 11, fontWeight: 600, background: 'rgba(255,255,255,0.09)', color: 'rgba(255,255,255,0.6)' }}>{age} yrs</span>}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            {editing ? (
              <>
                <button onClick={cancel} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.07)', color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                  <X size={13} /> Cancel
                </button>
                <button onClick={save} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 10, border: 'none', background: 'linear-gradient(135deg,#0ea5e9,#0d9488)', color: 'white', fontSize: 13, fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', fontFamily: 'inherit', opacity: saving ? 0.7 : 1 }}>
                  {saving ? <Loader2 size={13} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Save size={13} />}
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </>
            ) : (
              <button onClick={() => setEditing(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.09)', color: 'white', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                <Edit3 size={13} /> Edit Profile
              </button>
            )}
          </div>
        </div>
        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 10, marginTop: 20, position: 'relative' }}>
          {[
            { label: 'Weight', value: form.weight ? `${form.weight} kg` : '—', icon: '⚖️' },
            { label: 'Height', value: form.height ? `${form.height} cm` : '—', icon: '📏' },
            { label: 'Blood', value: form.blood_group || '—', icon: '🩸' },
            { label: 'Emergency', value: form.emergency_contact || '—', icon: '🆘' },
          ].map(s => (
            <div key={s.label} style={{ background: 'rgba(255,255,255,0.07)', borderRadius: 11, padding: '10px 12px', border: '1px solid rgba(255,255,255,0.09)', overflow: 'hidden' }}>
              <div style={{ fontSize: 16, marginBottom: 3 }}>{s.icon}</div>
              <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>{s.label}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'white', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Edit notice */}
      {editing && (
        <div style={{ background: isDark ? 'rgba(14,165,233,0.1)' : 'rgba(14,165,233,0.06)', border: '1px solid rgba(14,165,233,0.25)', borderRadius: 12, padding: '12px 18px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <Edit3 size={14} style={{ color: '#0ea5e9', flexShrink: 0 }} />
          <p style={{ fontSize: 13, color: isDark ? '#7dd3fc' : '#0369a1', margin: 0, fontWeight: 500 }}>
            Edit mode — make your changes below and click <strong>Save Changes</strong>.
          </p>
        </div>
      )}

      {/* Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: editing ? '1fr' : '1fr 1fr', gap: 16 }}>

        {/* Personal Info */}
        <div style={cardS}>
          <SectionHdr icon={<User size={15} style={{ color: '#0ea5e9' }} />} title="Personal Information" color="#0ea5e9" />
          <div style={{ display: 'grid', gridTemplateColumns: editing ? '1fr 1fr' : '1fr', gap: 16 }}>
            <Row label="Full Name" viewVal={form.full_name || ''} editing={editing} isDark={isDark}>
              <Inp value={form.full_name || ''} onChange={v => set('full_name', v)} placeholder="Your full name" isDark={isDark} />
            </Row>
            <Row label="Date of Birth" viewVal={form.date_of_birth ? new Date(form.date_of_birth).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : ''} editing={editing} isDark={isDark}>
              <Inp type="date" value={form.date_of_birth || ''} onChange={v => set('date_of_birth', v)} isDark={isDark} />
            </Row>
            <Row label="Gender" viewVal={form.gender || ''} editing={editing} isDark={isDark}>
              <Sel value={form.gender || ''} onChange={v => set('gender', v)} isDark={isDark}>
                <option value="">Select gender</option>
                <option>Male</option><option>Female</option><option>Non-binary</option><option>Prefer not to say</option>
              </Sel>
            </Row>
            <Row label="Phone Number" viewVal={form.phone || ''} editing={editing} isDark={isDark}>
              <Inp value={form.phone || ''} onChange={v => set('phone', v)} placeholder="+91 98765 43210" isDark={isDark} />
            </Row>
          </div>
        </div>

        {/* Health Details */}
        <div style={cardS}>
          <SectionHdr icon={<Activity size={15} style={{ color: '#ef4444' }} />} title="Health Details" color="#ef4444" />
          <div style={{ display: 'grid', gridTemplateColumns: editing ? '1fr 1fr' : '1fr', gap: 16 }}>
            <Row label="Blood Group" viewVal={form.blood_group || ''} editing={editing} isDark={isDark}>
              <Sel value={form.blood_group || ''} onChange={v => set('blood_group', v)} isDark={isDark}>
                <option value="">Select blood group</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(b => <option key={b}>{b}</option>)}
              </Sel>
            </Row>
            <Row label="Weight (kg)" viewVal={form.weight || ''} editing={editing} isDark={isDark}>
              <Inp value={form.weight || ''} onChange={v => set('weight', v)} placeholder="70" isDark={isDark} />
            </Row>
            <Row label="Height (cm)" viewVal={form.height || ''} editing={editing} isDark={isDark}>
              <Inp value={form.height || ''} onChange={v => set('height', v)} placeholder="175" isDark={isDark} />
            </Row>
            <Row label="Allergies (comma separated)" viewVal={allergiesStr} editing={editing} isDark={isDark}>
              <Inp value={allergiesStr} onChange={v => set('allergies', v)} placeholder="Penicillin, Pollen" isDark={isDark} />
            </Row>
          </div>
        </div>

        {/* Emergency Contact */}
        <div style={{ ...cardS, borderColor: isDark ? 'rgba(245,158,11,0.2)' : '#fde68a' }}>
          <SectionHdr icon={<Phone size={15} style={{ color: '#f59e0b' }} />} title="Emergency Contact" color="#f59e0b" />
          <div style={{ display: 'grid', gridTemplateColumns: editing ? '1fr 1fr' : '1fr', gap: 16 }}>
            <Row label="Contact Name" viewVal={form.emergency_contact || ''} editing={editing} isDark={isDark}>
              <Inp value={form.emergency_contact || ''} onChange={v => set('emergency_contact', v)} placeholder="e.g. John Doe (Spouse)" isDark={isDark} accentColor="#f59e0b" />
            </Row>
            <Row label="Contact Phone" viewVal={form.emergency_phone || ''} editing={editing} isDark={isDark}>
              <Inp value={form.emergency_phone || ''} onChange={v => set('emergency_phone', v)} placeholder="+91 98765 43210" isDark={isDark} accentColor="#f59e0b" />
            </Row>
          </div>
        </div>

        {/* Medical Conditions */}
        <div style={{ ...cardS, borderColor: isDark ? 'rgba(16,185,129,0.2)' : '#a7f3d0' }}>
          <SectionHdr icon={<AlertTriangle size={15} style={{ color: '#10b981' }} />} title="Medical Conditions" color="#10b981" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: isDark ? '#94a3b8' : '#6b7280', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 6 }}>Conditions (comma separated)</label>
              {editing
                ? <Inp value={conditionsStr} onChange={v => set('conditions', v)} placeholder="Diabetes, Hypertension" isDark={isDark} accentColor="#10b981" />
                : <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                  {conditionsArr.length > 0
                    ? conditionsArr.map((c: string, i: number) => <span key={i} style={{ padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, background: 'rgba(16,185,129,0.1)', color: '#059669', border: '1px solid rgba(16,185,129,0.2)' }}>{c}</span>)
                    : <p style={{ fontSize: 14, fontWeight: 600, color: isDark ? '#e2e8f0' : '#111827', margin: 0 }}>—</p>}
                </div>
              }
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: isDark ? '#94a3b8' : '#6b7280', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 6 }}>Allergies</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {allergiesArr.length > 0
                  ? allergiesArr.map((a: string, i: number) => <span key={i} style={{ padding: '4px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, background: 'rgba(239,68,68,0.08)', color: '#dc2626', border: '1px solid rgba(239,68,68,0.15)' }}>{a}</span>)
                  : <p style={{ fontSize: 14, fontWeight: 600, color: isDark ? '#e2e8f0' : '#111827', margin: 0 }}>—</p>}
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* Linking ID */}
      <div style={{ marginTop: 16, background: isDark ? 'rgba(14,165,233,0.07)' : 'rgba(14,165,233,0.04)', border: `1px solid ${isDark ? 'rgba(14,165,233,0.2)' : 'rgba(14,165,233,0.15)'}`, borderRadius: 16, padding: '18px 22px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <p style={{ fontWeight: 700, fontSize: 14, color: isDark ? '#e2e8f0' : '#0f172a', margin: '0 0 4px' }}>🔗 Your Linking ID</p>
          <p style={{ fontSize: 12, color: isDark ? '#64748b' : '#94a3b8', margin: 0 }}>Share this with your doctor to connect your account to their records</p>
        </div>
        <div style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: 20, color: '#0ea5e9', letterSpacing: 3, padding: '10px 22px', background: isDark ? 'rgba(14,165,233,0.1)' : 'rgba(14,165,233,0.07)', borderRadius: 12, border: '1px solid rgba(14,165,233,0.2)', userSelect: 'all' }}>
          {linkingId}
        </div>
      </div>

    </div>
  );
}
