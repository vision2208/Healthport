import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ChevronRight, Loader2, Plus, X, User, HeartPulse, AlertTriangle, Activity, Heart } from 'lucide-react';

const BLOOD_GROUPS = ['A+','A-','B+','B-','AB+','AB-','O+','O-'];
const GENDERS = ['Male','Female','Other','Prefer not to say'];
const ALLERGY_SUGGESTIONS = ['Penicillin','Aspirin','Peanuts','Shellfish','Latex','Pollen','Dust','Ibuprofen','Sulfa','Codeine'];
const CONDITION_SUGGESTIONS = ['Diabetes','Hypertension','Asthma','Heart Disease','Epilepsy','Thyroid','Arthritis','Depression','Anxiety','COPD'];

function TagInput({ tags, setTags, suggestions, placeholder, colorStyle }: any) {
  const [val, setVal] = useState('');
  const add = (t: string) => { const v = t.trim(); if (v && !tags.includes(v)) setTags([...tags, v]); setVal(''); };
  const remove = (t: string) => setTags(tags.filter((x: string) => x !== t));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', gap: '8px' }}>
        <input value={val} onChange={e => setVal(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(val); } }}
          placeholder={placeholder}
          style={{ flex: 1, padding: '10px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '13px', color: '#0f172a', outline: 'none', fontFamily: 'inherit', background: 'white' }} />
        <button type="button" onClick={() => add(val)}
          style={{ padding: '10px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', background: '#f8fafc', cursor: 'pointer', color: '#64748b' }}>
          <Plus size={14} />
        </button>
      </div>
      {tags.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {tags.map((t: string) => (
            <span key={t} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 600, ...colorStyle }}>
              {t}
              <button onClick={() => remove(t)} type="button" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: 'inherit', opacity: 0.7 }}><X size={10} /></button>
            </span>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
        {suggestions.filter((s: string) => !tags.includes(s)).slice(0, 6).map((s: string) => (
          <button key={s} type="button" onClick={() => add(s)}
            style={{ padding: '4px 10px', borderRadius: '20px', fontSize: '11px', background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0', cursor: 'pointer', fontFamily: 'inherit' }}>
            + {s}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ProfileSetup() {
  const { user, refreshProfile } = useAuth();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    full_name: '', date_of_birth: '', gender: '', blood_group: '',
    weight: '', height: '', emergency_contact: '', emergency_phone: '',
    allergies: [] as string[], conditions: [] as string[],
  });

  const set = (k: string, v: any) => setForm(p => ({ ...p, [k]: v }));

  const handleSubmit = async () => {
    if (!form.full_name.trim()) { toast.error('Full name is required'); return; }
    setSaving(true);
    const medicalId = 'MED-' + Math.random().toString(36).substring(2, 10).toUpperCase();
    const { error } = await supabase.from('patient_profiles').upsert({
      id: user!.id,
      email: user!.email,
      full_name: form.full_name,
      date_of_birth: form.date_of_birth || null,
      gender: form.gender,
      blood_group: form.blood_group,
      weight: form.weight,
      height: form.height,
      emergency_contact: form.emergency_contact,
      emergency_phone: form.emergency_phone,
      allergies: form.allergies,
      conditions: form.conditions,
      medical_id: medicalId,
      role: 'patient',
    }, { onConflict: 'id' });

    if (error) { toast.error('Failed to save profile: ' + error.message); }
    else { toast.success('medical profile created! 🎉'); await refreshProfile(); }
    setSaving(false);
  };

  const inp = { width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '14px', color: '#0f172a', outline: 'none', fontFamily: 'inherit', background: 'white', boxSizing: 'border-box' as const };

  const steps = [
    { label: 'Personal', icon: User },
    { label: 'Medical', icon: Heart },
    { label: 'Conditions', icon: AlertTriangle },
  ];

  return (
    <div style={{ minHeight: '100vh', background: '#f0f4f8', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', fontFamily: "'DM Sans', sans-serif" }}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Syne:wght@700;800&display=swap'); @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      <div style={{ width: '100%', maxWidth: '520px' }}>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'linear-gradient(135deg, #0ea5e9, #0d9488)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Activity size={16} color="white" />
            </div>
            <span style={{ fontFamily: "'Syne', sans-serif", fontSize: '18px', fontWeight: 800, color: '#0f172a' }}>HealthPort</span>
          </div>
          <h1 style={{ fontFamily: "'Syne', sans-serif", fontSize: '22px', fontWeight: 800, color: '#0f172a', margin: '0 0 4px' }}>Set up your medical profile</h1>
          <p style={{ color: '#94a3b8', fontSize: '13px' }}>Fill in your details to get your Medical ID QR code</p>
        </div>

        {/* Step progress */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0', marginBottom: '20px', background: 'white', borderRadius: '14px', padding: '12px 16px', border: '1px solid #e2e8f0' }}>
          {steps.map((s, i) => (
            <div key={i} style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '4px', transition: 'all 0.2s',
                  background: step > i + 1 ? '#0ea5e9' : step === i + 1 ? 'linear-gradient(135deg, #0ea5e9, #0d9488)' : '#f1f5f9',
                  color: step >= i + 1 ? 'white' : '#94a3b8' }}>
                  <s.icon size={14} />
                </div>
                <p style={{ fontSize: '10px', fontWeight: 600, color: step >= i + 1 ? '#0ea5e9' : '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{s.label}</p>
              </div>
              {i < steps.length - 1 && <div style={{ width: '32px', height: '2px', background: step > i + 1 ? '#0ea5e9' : '#e2e8f0', flexShrink: 0, marginBottom: '14px', borderRadius: '2px', transition: 'all 0.3s' }} />}
            </div>
          ))}
        </div>

        {/* Card */}
        <div style={{ background: 'white', borderRadius: '20px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.06)' }}>
          {/* Card header */}
          <div style={{ padding: '20px 24px', background: 'linear-gradient(135deg, #0c1a2e, #0a2540)', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(14,165,233,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {step === 1 ? <User size={18} color="#38bdf8" /> : step === 2 ? <Heart size={18} color="#38bdf8" /> : <AlertTriangle size={18} color="#38bdf8" />}
            </div>
            <div>
              <p style={{ color: 'white', fontWeight: 700, fontSize: '15px', margin: 0 }}>
                {step === 1 ? 'Personal Information' : step === 2 ? 'Medical Details' : 'Allergies & Conditions'}
              </p>
              <p style={{ color: '#475569', fontSize: '12px', margin: 0 }}>Step {step} of 3</p>
            </div>
          </div>

          <div style={{ padding: '24px' }}>
            {/* Step 1 */}
            {step === 1 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '7px' }}>Full Name *</label>
                  <input value={form.full_name} onChange={e => set('full_name', e.target.value)} placeholder="John Smith" style={inp} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '7px' }}>Date of Birth</label>
                    <input type="date" value={form.date_of_birth} onChange={e => set('date_of_birth', e.target.value)} style={inp} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '7px' }}>Gender</label>
                    <select value={form.gender} onChange={e => set('gender', e.target.value)} style={inp}>
                      <option value="">Select...</option>
                      {GENDERS.map(g => <option key={g}>{g}</option>)}
                    </select>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '7px' }}>Emergency Contact</label>
                    <input value={form.emergency_contact} onChange={e => set('emergency_contact', e.target.value)} placeholder="Jane Smith" style={inp} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '7px' }}>Emergency Phone</label>
                    <input value={form.emergency_phone} onChange={e => set('emergency_phone', e.target.value)} placeholder="+1 234 567 8900" style={inp} />
                  </div>
                </div>
              </div>
            )}

            {/* Step 2 */}
            {step === 2 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '10px' }}>Blood Group</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
                    {BLOOD_GROUPS.map(b => (
                      <button key={b} type="button" onClick={() => set('blood_group', b)}
                        style={{ padding: '10px', borderRadius: '10px', border: `2px solid ${form.blood_group === b ? '#ef4444' : '#e2e8f0'}`, background: form.blood_group === b ? '#ef4444' : 'white', color: form.blood_group === b ? 'white' : '#64748b', fontSize: '14px', fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s', fontFamily: 'inherit' }}>
                        {b}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '7px' }}>Weight (kg)</label>
                    <input type="number" value={form.weight} onChange={e => set('weight', e.target.value)} placeholder="70" style={inp} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '7px' }}>Height (cm)</label>
                    <input type="number" value={form.height} onChange={e => set('height', e.target.value)} placeholder="175" style={inp} />
                  </div>
                </div>
              </div>
            )}

            {/* Step 3 */}
            {step === 3 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '10px' }}>Allergies</label>
                  <TagInput tags={form.allergies} setTags={(t: string[]) => set('allergies', t)}
                    suggestions={ALLERGY_SUGGESTIONS} placeholder="Add allergy..."
                    colorStyle={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', color: '#92400e' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: '10px' }}>Medical Conditions</label>
                  <TagInput tags={form.conditions} setTags={(t: string[]) => set('conditions', t)}
                    suggestions={CONDITION_SUGGESTIONS} placeholder="Add condition..."
                    colorStyle={{ background: 'rgba(14,165,233,0.08)', border: '1px solid rgba(14,165,233,0.2)', color: '#0369a1' }} />
                </div>
                <div style={{ padding: '12px 14px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '12px', color: '#64748b', lineHeight: 1.5 }}>
                  ℹ️ Visible to doctors who scan your QR code in emergencies.
                </div>
              </div>
            )}

            {/* Navigation */}
            <div style={{ display: 'flex', gap: '10px', marginTop: '24px' }}>
              {step > 1 && (
                <button type="button" onClick={() => setStep(s => s - 1)}
                  style={{ flex: 1, padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0', background: 'white', color: '#64748b', fontSize: '14px', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>
                  Back
                </button>
              )}
              {step < 3 ? (
                <button type="button" onClick={() => setStep(s => s + 1)}
                  disabled={step === 1 && !form.full_name.trim()}
                  style={{ flex: 1, padding: '12px', borderRadius: '12px', border: 'none', background: step === 1 && !form.full_name.trim() ? '#e2e8f0' : 'linear-gradient(135deg, #0ea5e9, #0d9488)', color: step === 1 && !form.full_name.trim() ? '#94a3b8' : 'white', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontFamily: 'inherit' }}>
                  Next <ChevronRight size={15} />
                </button>
              ) : (
                <button type="button" onClick={handleSubmit} disabled={saving}
                  style={{ flex: 1, padding: '12px', borderRadius: '12px', border: 'none', background: 'linear-gradient(135deg, #0ea5e9, #0d9488)', color: 'white', fontSize: '14px', fontWeight: 700, cursor: saving ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontFamily: 'inherit', opacity: saving ? 0.7 : 1 }}>
                  {saving ? <><Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite' }} />Creating...</> : '🎉 Create My medical profile'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
