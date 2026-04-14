import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { PatientData } from '@/components/PatientForm';
import {
  UserPlus, ScanLine, Search, Users, AlertTriangle,
  HeartPulse, Eye, Trash2, Loader2, TrendingUp, Activity,
  ClipboardList
} from 'lucide-react';
import { toast } from 'sonner';

export interface Patient extends PatientData {
  id: string;
  created_at: string;
  user_id: string;
}

interface Props {
  onCreateNew: () => void;
  onScan: () => void;
  onViewPatient: (p: Patient) => void;
}

export function PatientList({ onCreateNew, onScan, onViewPatient }: Props) {
  const { user } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);

  const fetchPatients = async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('patients')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (!error && data) setPatients(data as Patient[]);
    setLoading(false);
  };

  useEffect(() => { fetchPatients(); }, [user]);

  const deletePatient = async (id: string) => {
    if (!confirm('Delete this patient and all their medical records?')) return;
    setDeleting(id);
    const { error } = await supabase.from('patients').delete().eq('id', id);
    if (error) toast.error('Failed to delete patient');
    else { toast.success('Patient deleted'); setPatients(p => p.filter(x => x.id !== id)); }
    setDeleting(null);
  };

  const filtered = patients.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.medicalId.toLowerCase().includes(search.toLowerCase()) ||
    (p.bloodGroup || '').toLowerCase().includes(search.toLowerCase())
  );

  const stats = [
    { label: 'Total Patients',  value: patients.length, icon: Users,         bg: 'bg-blue-50 dark:bg-blue-900/20',   text: 'text-blue-600 dark:text-blue-400' },
    { label: 'With Allergies',  value: patients.filter(p => p.allergies?.length > 0).length, icon: AlertTriangle, bg: 'bg-orange-50 dark:bg-orange-900/20', text: 'text-orange-600 dark:text-orange-400' },
    { label: 'With Conditions', value: patients.filter(p => p.conditions?.length > 0).length, icon: HeartPulse,   bg: 'bg-red-50 dark:bg-red-900/20',     text: 'text-red-600 dark:text-red-400' },
    { label: 'This Month',      value: patients.filter(p => new Date(p.created_at).getMonth() === new Date().getMonth()).length, icon: TrendingUp, bg: 'bg-teal-50 dark:bg-teal-900/20', text: 'text-teal-600 dark:text-teal-400' },
  ];

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">Patient Dashboard</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={onScan} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-sm font-medium">
            <ScanLine size={15} /> Scan QR
          </button>
          <button onClick={onCreateNew} className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white transition-colors text-sm font-medium shadow-sm">
            <UserPlus size={15} /> New Patient
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm">
            <div className={`w-10 h-10 rounded-xl ${s.bg} flex items-center justify-center mb-3`}>
              <s.icon className={s.text} size={18} />
            </div>
            <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">{s.value}</p>
            <p className="text-xs text-slate-500 mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 gap-3 flex-wrap">
          <h2 className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Activity size={16} className="text-blue-500" /> Patient Records
          </h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, ID, blood..."
              className="pl-8 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-52" />
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center"><Loader2 size={24} className="animate-spin text-blue-400" /></div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <Users size={40} className="mx-auto mb-3 text-slate-200 dark:text-slate-700" />
            <p className="text-slate-500 font-medium">{search ? 'No patients match your search' : 'No patients yet'}</p>
            {!search && (
              <button onClick={onCreateNew} className="mt-4 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors">
                Register First Patient
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 text-left">
                  {['Patient', 'Medical ID', 'Blood', 'Gender', 'Flags', 'Registered', 'Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map(p => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors group">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex items-center justify-center text-sm font-bold shrink-0">
                          {p.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{p.name}</p>
                          <p className="text-xs text-slate-400">{p.dateOfBirth ? `Born ${new Date(p.dateOfBirth).toLocaleDateString()}` : ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm font-mono text-slate-500 dark:text-slate-400">{p.medicalId}</td>
                    <td className="px-4 py-3">
                      {p.bloodGroup ? (
                        <span className="px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-xs font-bold border border-red-100 dark:border-red-900">{p.bloodGroup}</span>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500">{p.gender || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5 flex-wrap">
                        {p.allergies?.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 text-xs font-medium border border-orange-100 dark:border-orange-900">
                            ⚠ {p.allergies.length} allerg{p.allergies.length > 1 ? 'ies' : 'y'}
                          </span>
                        )}
                        {p.conditions?.length > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 text-xs font-medium border border-blue-100 dark:border-blue-900">
                            ♥ {p.conditions.length} condition{p.conditions.length > 1 ? 's' : ''}
                          </span>
                        )}
                        {!p.allergies?.length && !p.conditions?.length && <span className="text-slate-300 text-xs">None</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400 whitespace-nowrap">{new Date(p.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button onClick={() => onViewPatient(p)}
                          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/30 text-slate-400 hover:text-blue-600 transition-colors text-xs font-medium">
                          <Eye size={13} /> View
                        </button>
                        <button onClick={() => deletePatient(p.id)} disabled={deleting === p.id}
                          className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-300 hover:text-red-500 transition-colors disabled:opacity-50">
                          {deleting === p.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-400">
              Showing {filtered.length} of {patients.length} patients
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
