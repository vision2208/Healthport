import { useState } from 'react';
import { z } from 'zod';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { ArrowLeft, Plus, X, AlertTriangle, HeartPulse, Loader2, CheckCircle } from 'lucide-react';

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  gender: z.string().min(1, 'Gender is required'),
  bloodGroup: z.string().min(1, 'Blood group is required'),
  weight: z.string().optional(),
  height: z.string().optional(),
  medicalId: z.string().trim().min(1, 'Medical ID is required').max(50),
  emergencyContact: z.string().trim().min(1, 'Emergency contact is required').max(100),
  allergies: z.array(z.string()),
  conditions: z.array(z.string()),
});

export type PatientData = z.infer<typeof schema>;

interface Props { onSubmit: (data: PatientData) => void; onBack: () => void; }

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const COMMON_ALLERGIES = ['Penicillin', 'Aspirin', 'Ibuprofen', 'Sulfa drugs', 'Latex', 'Peanuts', 'Shellfish', 'Eggs'];
const COMMON_CONDITIONS = ['Diabetes', 'Hypertension', 'Asthma', 'Heart Disease', 'Arthritis', 'Depression', 'Epilepsy', 'Thyroid Disorder'];

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{label}</label>
      {children}
      {error && <p className="text-xs text-red-500 flex items-center gap-1"><span>⚠</span>{error}</p>}
    </div>
  );
}

function Input({ hasError, className = '', ...props }: React.InputHTMLAttributes<HTMLInputElement> & { hasError?: boolean }) {
  return (
    <input className={`w-full px-4 py-2.5 rounded-xl border ${hasError ? 'border-red-400 focus:ring-red-400' : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'} bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:border-transparent transition text-sm ${className}`} {...props} />
  );
}

function TagInput({ items, onAdd, onRemove, placeholder, suggestions }: { items: string[]; onAdd: (v: string) => void; onRemove: (i: number) => void; placeholder: string; suggestions: string[]; }) {
  const [val, setVal] = useState('');
  const add = () => { const t = val.trim(); if (t && !items.includes(t)) { onAdd(t); setVal(''); } };
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input value={val} onChange={e => setVal(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), add())} placeholder={placeholder}
          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition text-sm" />
        <button type="button" onClick={add} className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition flex items-center gap-1.5"><Plus size={14} />Add</button>
      </div>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {items.map((item, i) => (
            <span key={i} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-sm border border-blue-200 dark:border-blue-800">
              {item}<button type="button" onClick={() => onRemove(i)} className="hover:text-red-500 transition-colors"><X size={11} /></button>
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {suggestions.filter(s => !items.includes(s)).map(s => (
          <button type="button" key={s} onClick={() => onAdd(s)} className="px-2.5 py-1 rounded-full text-xs border border-slate-200 dark:border-slate-700 text-slate-400 hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors">+ {s}</button>
        ))}
      </div>
    </div>
  );
}

export function PatientForm({ onSubmit, onBack }: Props) {
  const { user } = useAuth();
  const [form, setForm] = useState({ name: '', dateOfBirth: '', gender: '', bloodGroup: '', weight: '', height: '', medicalId: '', emergencyContact: '' });
  const [allergies, setAllergies] = useState<string[]>([]);
  const [conditions, setConditions] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<1 | 2>(1);
  const [saving, setSaving] = useState(false);

  const set = (k: string, v: string) => { setForm(p => ({ ...p, [k]: v })); if (errors[k]) setErrors(p => { const n = { ...p }; delete n[k]; return n; }); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const data = schema.parse({ ...form, allergies, conditions });
      setErrors({});
      setSaving(true);

      // Save to Supabase
      const { error } = await supabase.from('patients').insert([{ ...data, user_id: user?.id }]);
      setSaving(false);

      if (error) {
        toast.error('Failed to save patient: ' + error.message);
        return;
      }
      toast.success('Patient saved successfully!');
      onSubmit(data);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const errs: Record<string, string> = {};
        err.errors.forEach(e => { if (e.path[0]) errs[e.path[0] as string] = e.message; });
        setErrors(errs);
        if (errs.name || errs.dateOfBirth || errs.gender || errs.bloodGroup || errs.medicalId || errs.emergencyContact) setStep(1);
      }
    }
  };

  const steps = [{ label: 'Basic Info' }, { label: 'Medical Details' }];

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6 flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-500"><ArrowLeft size={18} /></button>
        <div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Register New Patient</h2>
          <p className="text-sm text-slate-500">Complete all fields and generate a QR code</p>
        </div>
      </div>

      {/* Steps */}
      <div className="flex gap-3 mb-6">
        {steps.map((s, i) => (
          <div key={s.label} className="flex items-center gap-2 flex-1">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors shrink-0 ${i + 1 < step ? 'bg-green-500 text-white' : i + 1 === step ? 'bg-blue-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-500'}`}>
              {i + 1 < step ? <CheckCircle size={14} /> : i + 1}
            </div>
            <span className={`text-sm font-medium hidden sm:block ${i + 1 === step ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'}`}>{s.label}</span>
            {i < steps.length - 1 && <div className={`flex-1 h-0.5 rounded-full ${step > i + 1 ? 'bg-green-500' : 'bg-slate-200 dark:bg-slate-700'}`} />}
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit}>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-6 space-y-5">
          {step === 1 && (
            <>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Full Name" error={errors.name}><Input value={form.name} onChange={e => set('name', e.target.value)} placeholder="Patient's full name" hasError={!!errors.name} /></Field>
                <Field label="Date of Birth" error={errors.dateOfBirth}><Input type="date" value={form.dateOfBirth} onChange={e => set('dateOfBirth', e.target.value)} hasError={!!errors.dateOfBirth} /></Field>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Gender" error={errors.gender}>
                  <div className="flex gap-2">
                    {['Male', 'Female', 'Other'].map(g => (
                      <button key={g} type="button" onClick={() => set('gender', g)}
                        className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-colors ${form.gender === g ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-blue-400'}`}>
                        {g}
                      </button>
                    ))}
                  </div>
                  {errors.gender && <p className="text-xs text-red-500">⚠ {errors.gender}</p>}
                </Field>
                <Field label="Blood Group" error={errors.bloodGroup}>
                  <div className="grid grid-cols-4 gap-1.5">
                    {BLOOD_GROUPS.map(bg => (
                      <button key={bg} type="button" onClick={() => set('bloodGroup', bg)}
                        className={`py-2 rounded-lg text-sm font-medium border transition-colors ${form.bloodGroup === bg ? 'bg-red-500 text-white border-red-500' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-red-400'}`}>
                        {bg}
                      </button>
                    ))}
                  </div>
                  {errors.bloodGroup && <p className="text-xs text-red-500">⚠ {errors.bloodGroup}</p>}
                </Field>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Weight (kg)"><Input type="number" value={form.weight} onChange={e => set('weight', e.target.value)} placeholder="e.g. 70" /></Field>
                <Field label="Height (cm)"><Input type="number" value={form.height} onChange={e => set('height', e.target.value)} placeholder="e.g. 175" /></Field>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Medical ID" error={errors.medicalId}><Input value={form.medicalId} onChange={e => set('medicalId', e.target.value)} placeholder="Hospital patient ID" hasError={!!errors.medicalId} /></Field>
                <Field label="Emergency Contact" error={errors.emergencyContact}><Input value={form.emergencyContact} onChange={e => set('emergencyContact', e.target.value)} placeholder="Name & phone number" hasError={!!errors.emergencyContact} /></Field>
              </div>
              <button type="button" onClick={() => setStep(2)} className="w-full py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors shadow-sm">
                Next: Medical Details →
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400 mb-3">
                  <AlertTriangle size={16} /><span className="text-sm font-semibold">Known Allergies</span>
                </div>
                <TagInput items={allergies} onAdd={v => setAllergies(p => [...p, v])} onRemove={i => setAllergies(p => p.filter((_, j) => j !== i))} placeholder="Type allergy and press Enter" suggestions={COMMON_ALLERGIES} />
              </div>
              <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-2">
                <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 mb-3">
                  <HeartPulse size={16} /><span className="text-sm font-semibold">Medical Conditions</span>
                </div>
                <TagInput items={conditions} onAdd={v => setConditions(p => [...p, v])} onRemove={i => setConditions(p => p.filter((_, j) => j !== i))} placeholder="Type condition and press Enter" suggestions={COMMON_CONDITIONS} />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setStep(1)} className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                  ← Back
                </button>
                <button type="submit" disabled={saving} className="flex-1 py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors disabled:opacity-70 flex items-center justify-center gap-2">
                  {saving ? <><Loader2 size={16} className="animate-spin" />Saving...</> : 'Save & Generate QR'}
                </button>
              </div>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
