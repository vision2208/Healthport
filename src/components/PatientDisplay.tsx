import { useState } from 'react';
import { ArrowLeft, ScanLine, User, Calendar, Phone, FileText, AlertTriangle, HeartPulse, CheckCircle, ClipboardList, Lock } from 'lucide-react';
import { PatientData } from './PatientForm';
import { MedicalRecords } from './medical/MedicalRecords';

interface Patient extends PatientData { id?: string; }

interface Props {
  patientData: Patient;
  onBack: () => void;
  onScanAnother: () => void;
}

type Tab = 'overview' | 'records';

export function PatientDisplay({ patientData, onBack, onScanAnother }: Props) {
  const [tab, setTab] = useState<Tab>('overview');

  const age = (() => {
    if (!patientData.dateOfBirth) return null;
    const b = new Date(patientData.dateOfBirth), t = new Date();
    let a = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
    return a;
  })();

  return (
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-500">
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <CheckCircle size={16} className="text-emerald-500" />
              <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Patient Record</h2>
            </div>
            <p className="text-sm text-slate-500">Scanned {new Date().toLocaleString()}</p>
          </div>
        </div>
        <button onClick={onScanAnother}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors">
          <ScanLine size={14} /> Scan Another
        </button>
      </div>

      {/* Patient hero card */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 rounded-2xl p-5 mb-5 text-white shadow-lg shadow-blue-200 dark:shadow-blue-900/30">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center text-2xl font-bold shrink-0">
            {patientData.name.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1">
            <h3 className="text-xl font-bold">{patientData.name}</h3>
            <p className="text-blue-100 text-sm font-mono">ID: {patientData.medicalId}</p>
            <p className="text-blue-200 text-sm mt-0.5">{patientData.gender} {age ? `· ${age} years old` : ''}</p>
          </div>
          {patientData.bloodGroup && (
            <div className="bg-white/20 rounded-xl px-4 py-3 text-center shrink-0">
              <p className="text-xs text-blue-200 uppercase tracking-wider">Blood</p>
              <p className="text-xl font-bold">{patientData.bloodGroup}</p>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl mb-5">
        {[
          { id: 'overview', label: 'Patient Overview', icon: User },
          { id: 'records',  label: 'Medical Records',  icon: Lock },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id as Tab)}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold transition-all ${tab === t.id ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>
            <t.icon size={15} />{t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-4">
          {/* Info grid */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-5">
            <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">Basic Information</h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="flex items-start gap-3">
                <Calendar size={15} className="text-blue-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-400">Date of Birth</p>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {patientData.dateOfBirth ? new Date(patientData.dateOfBirth).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '—'}
                  </p>
                  {age && <p className="text-xs text-slate-400">{age} years old</p>}
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone size={15} className="text-blue-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-400">Emergency Contact</p>
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{patientData.emergencyContact}</p>
                </div>
              </div>
            </div>

            {(patientData.weight || patientData.height) && (
              <div className="flex gap-3 mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                {patientData.weight && (
                  <div className="flex-1 bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                    <p className="text-xs text-slate-400">Weight</p>
                    <p className="text-lg font-bold text-slate-700 dark:text-slate-200">{patientData.weight}<span className="text-sm font-normal text-slate-400"> kg</span></p>
                  </div>
                )}
                {patientData.height && (
                  <div className="flex-1 bg-slate-50 dark:bg-slate-800 rounded-xl p-3 text-center">
                    <p className="text-xs text-slate-400">Height</p>
                    <p className="text-lg font-bold text-slate-700 dark:text-slate-200">{patientData.height}<span className="text-sm font-normal text-slate-400"> cm</span></p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Allergies */}
          {patientData.allergies?.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-orange-200 dark:border-orange-900 shadow-sm p-5">
              <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400 font-semibold mb-3">
                <AlertTriangle size={16} />
                <span>Allergies</span>
                <span className="ml-auto text-xs bg-orange-100 dark:bg-orange-900/40 px-2 py-0.5 rounded-full">{patientData.allergies.length}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {patientData.allergies.map((a, i) => (
                  <span key={i} className="px-3 py-1.5 rounded-full bg-orange-50 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300 text-sm border border-orange-200 dark:border-orange-800 font-medium">{a}</span>
                ))}
              </div>
            </div>
          )}

          {/* Conditions */}
          {patientData.conditions?.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-200 dark:border-blue-900 shadow-sm p-5">
              <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-semibold mb-3">
                <HeartPulse size={16} />
                <span>Medical Conditions</span>
                <span className="ml-auto text-xs bg-blue-100 dark:bg-blue-900/40 px-2 py-0.5 rounded-full">{patientData.conditions.length}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {patientData.conditions.map((c, i) => (
                  <span key={i} className="px-3 py-1.5 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-sm border border-blue-200 dark:border-blue-800 font-medium">{c}</span>
                ))}
              </div>
            </div>
          )}

          {!patientData.allergies?.length && !patientData.conditions?.length && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 text-center text-slate-400">
              <FileText size={28} className="mx-auto mb-2 opacity-30" />
              <p className="text-sm">No allergies or medical conditions on record</p>
            </div>
          )}
        </div>
      )}

      {tab === 'records' && (
        patientData.id ? (
          <MedicalRecords patient={patientData as Patient & { id: string }} onBack={() => setTab('overview')} />
        ) : (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-12 text-center">
            <Lock size={32} className="mx-auto mb-3 text-slate-300" />
            <p className="font-semibold text-slate-600 dark:text-slate-400">Records not available</p>
            <p className="text-sm text-slate-400 mt-1">This patient was loaded from a QR scan without a database ID. Open from the Patient Dashboard to view records.</p>
          </div>
        )
      )}
    </div>
  );
}
