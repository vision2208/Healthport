import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { PatientData } from '@/components/PatientForm';
import { toast } from 'sonner';
import {
  FolderOpen, Plus, Upload, FileText, Image, FlaskConical,
  Pill, Stethoscope, Scissors, File, ChevronDown, ChevronRight,
  Trash2, Download, Eye, X, Loader2, Calendar, User, Lock,
  ClipboardList, AlertCircle
} from 'lucide-react';

interface Patient extends PatientData { id: string; }

interface MedicalRecord {
  id: string;
  patient_id: string;
  doctor_id: string;
  doctor_email: string;
  doctor_name: string;
  specialization: string;
  record_type: string;
  title: string;
  description: string;
  notes: string;
  created_at: string;
  files?: MedicalFile[];
}

interface MedicalFile {
  id: string;
  record_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  storage_path: string;
  created_at: string;
}

interface Props {
  patient: Patient;
  onBack: () => void;
}

const RECORD_TYPES = [
  { value: 'consultation', label: 'Consultation', icon: Stethoscope, color: 'blue' },
  { value: 'xray',         label: 'X-Ray / Scan', icon: Image,       color: 'purple' },
  { value: 'lab_report',   label: 'Lab Report',   icon: FlaskConical, color: 'teal' },
  { value: 'prescription', label: 'Prescription', icon: Pill,         color: 'green' },
  { value: 'surgery',      label: 'Surgery Note', icon: Scissors,     color: 'red' },
  { value: 'other',        label: 'Other',        icon: File,         color: 'slate' },
];

const TYPE_COLORS: Record<string, string> = {
  consultation: 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
  xray:         'bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
  lab_report:   'bg-teal-50 dark:bg-teal-900/20 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  prescription: 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800',
  surgery:      'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
  other:        'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
};

function formatBytes(b: number) {
  if (!b) return '0 B';
  const k = 1024, sizes = ['B','KB','MB','GB'];
  const i = Math.floor(Math.log(b) / Math.log(k));
  return `${parseFloat((b / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function FileIcon({ type }: { type: string }) {
  if (type.startsWith('image/')) return <Image size={16} className="text-purple-500" />;
  if (type === 'application/pdf') return <FileText size={16} className="text-red-500" />;
  return <File size={16} className="text-slate-500" />;
}

// Group records by doctor
function groupByDoctor(records: MedicalRecord[]) {
  const map = new Map<string, { email: string; name: string; specialization: string; records: MedicalRecord[] }>();
  records.forEach(r => {
    if (!map.has(r.doctor_id)) {
      map.set(r.doctor_id, { email: r.doctor_email, name: r.doctor_name || r.doctor_email.split('@')[0], specialization: r.specialization, records: [] });
    }
    map.get(r.doctor_id)!.records.push(r);
  });
  return map;
}

export function MedicalRecords({ patient, onBack }: Props) {
  const { user } = useAuth();
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [expandedDoctors, setExpandedDoctors] = useState<Set<string>>(new Set());
  const [expandedRecords, setExpandedRecords] = useState<Set<string>>(new Set());
  const [previewFile, setPreviewFile] = useState<{ url: string; type: string; name: string } | null>(null);
  const [deletingRecord, setDeletingRecord] = useState<string | null>(null);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    const { data: recs, error } = await supabase
      .from('medical_records')
      .select('*')
      .eq('patient_id', patient.id)
      .order('created_at', { ascending: false });

    if (error) { toast.error('Failed to load records'); setLoading(false); return; }

    // Fetch files for each record
    const recordsWithFiles = await Promise.all((recs || []).map(async (rec) => {
      const { data: files } = await supabase
        .from('medical_files')
        .select('*')
        .eq('record_id', rec.id)
        .order('created_at', { ascending: true });
      return { ...rec, files: files || [] };
    }));

    setRecords(recordsWithFiles);
    // Auto-expand current doctor's folder
    if (user?.id) setExpandedDoctors(new Set([user.id]));
    setLoading(false);
  }, [patient.id, user?.id]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const deleteRecord = async (recordId: string, files: MedicalFile[]) => {
    if (!confirm('Delete this record and all its files?')) return;
    setDeletingRecord(recordId);

    // Delete files from storage
    for (const f of files) {
      await supabase.storage.from('medical-files').remove([f.storage_path]);
    }

    const { error } = await supabase.from('medical_records').delete().eq('id', recordId);
    if (error) toast.error('Failed to delete record');
    else { toast.success('Record deleted'); fetchRecords(); }
    setDeletingRecord(null);
  };

  const downloadFile = async (file: MedicalFile) => {
    const { data, error } = await supabase.storage.from('medical-files').download(file.storage_path);
    if (error || !data) { toast.error('Download failed'); return; }
    const url = URL.createObjectURL(data);
    const a = document.createElement('a'); a.href = url; a.download = file.file_name; a.click();
    URL.revokeObjectURL(url);
  };

  const previewFileClick = async (file: MedicalFile) => {
    const { data, error } = await supabase.storage.from('medical-files').download(file.storage_path);
    if (error || !data) { toast.error('Preview failed'); return; }
    const url = URL.createObjectURL(data);
    setPreviewFile({ url, type: file.file_type, name: file.file_name });
  };

  const toggleDoctor = (id: string) => setExpandedDoctors(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const toggleRecord = (id: string) => setExpandedRecords(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  const doctorGroups = groupByDoctor(records);
  const typeInfo = (type: string) => RECORD_TYPES.find(t => t.value === type) || RECORD_TYPES[5];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-slate-500">
            ←
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Lock size={16} className="text-blue-600 dark:text-blue-400" />
              <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Medical Records</h2>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              <span className="font-medium text-slate-700 dark:text-slate-300">{patient.name}</span>
              {' · '} ID: {patient.medicalId}
              {' · '} <span className="text-blue-600 dark:text-blue-400">Authenticated Access Only</span>
            </p>
          </div>
        </div>
        <button onClick={() => setShowForm(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors shadow-sm shrink-0">
          <Plus size={15} /> Add Record
        </button>
      </div>

      {/* Auth badge */}
      <div className="flex items-center gap-3 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800">
        <Lock size={16} className="text-blue-600 dark:text-blue-400 shrink-0" />
        <p className="text-sm text-blue-700 dark:text-blue-300">
          All records are encrypted and access-controlled. Only authenticated doctors can view and upload files.
          You are signed in as <strong>{user?.email}</strong>.
        </p>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center">
          <Loader2 size={28} className="animate-spin text-blue-500" />
        </div>
      ) : records.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-16 text-center">
          <ClipboardList size={40} className="mx-auto mb-3 text-slate-200 dark:text-slate-700" />
          <p className="font-semibold text-slate-600 dark:text-slate-400">No medical records yet</p>
          <p className="text-sm text-slate-400 mt-1">Click "Add Record" to upload the first document</p>
          <button onClick={() => setShowForm(true)} className="mt-4 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors">
            Add First Record
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Stats bar */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
            {RECORD_TYPES.map(t => {
              const count = records.filter(r => r.record_type === t.value).length;
              if (!count) return null;
              return (
                <div key={t.value} className={`rounded-xl border px-3 py-2.5 text-center ${TYPE_COLORS[t.value]}`}>
                  <t.icon size={16} className="mx-auto mb-1" />
                  <p className="text-lg font-bold">{count}</p>
                  <p className="text-xs opacity-75">{t.label}</p>
                </div>
              );
            })}
          </div>

          {/* Doctor folders */}
          {Array.from(doctorGroups.entries()).map(([doctorId, doctor]) => {
            const isExpanded = expandedDoctors.has(doctorId);
            const isCurrentUser = doctorId === user?.id;
            const fileCount = doctor.records.reduce((a, r) => a + (r.files?.length || 0), 0);

            return (
              <div key={doctorId} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
                {/* Doctor folder header */}
                <button onClick={() => toggleDoctor(doctorId)}
                  className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors text-left">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isCurrentUser ? 'bg-blue-600' : 'bg-slate-500'}`}>
                    <FolderOpen className="text-white" size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        Dr. {doctor.name}
                      </p>
                      {isCurrentUser && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 text-xs font-medium">You</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 truncate">
                      {doctor.email} {doctor.specialization && `· ${doctor.specialization}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right hidden sm:block">
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">{doctor.records.length} records</p>
                      <p className="text-xs text-slate-400">{fileCount} files</p>
                    </div>
                    {isExpanded ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
                  </div>
                </button>

                {/* Records inside folder */}
                {isExpanded && (
                  <div className="border-t border-slate-100 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                    {doctor.records.map(record => {
                      const tInfo = typeInfo(record.record_type);
                      const isRecExpanded = expandedRecords.has(record.id);

                      return (
                        <div key={record.id}>
                          {/* Record row */}
                          <div className="flex items-start gap-3 px-5 py-3.5 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                            <div className="pt-0.5 shrink-0">
                              <tInfo.icon size={16} style={{ color: tInfo.color === 'blue' ? '#3b82f6' : tInfo.color === 'purple' ? '#a855f7' : tInfo.color === 'teal' ? '#14b8a6' : tInfo.color === 'green' ? '#22c55e' : tInfo.color === 'red' ? '#ef4444' : '#64748b' }} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="font-medium text-slate-800 dark:text-slate-100 text-sm">{record.title}</p>
                                    <span className={`px-2 py-0.5 rounded-full text-xs border ${TYPE_COLORS[record.record_type]}`}>
                                      {tInfo.label}
                                    </span>
                                  </div>
                                  {record.description && (
                                    <p className="text-xs text-slate-500 mt-0.5 truncate">{record.description}</p>
                                  )}
                                  <div className="flex items-center gap-3 mt-1">
                                    <span className="text-xs text-slate-400 flex items-center gap-1">
                                      <Calendar size={11} />
                                      {new Date(record.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                                    </span>
                                    {record.files && record.files.length > 0 && (
                                      <span className="text-xs text-slate-400">{record.files.length} file{record.files.length > 1 ? 's' : ''}</span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {record.files && record.files.length > 0 && (
                                    <button onClick={() => toggleRecord(record.id)}
                                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors text-xs flex items-center gap-1">
                                      {isRecExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                      Files
                                    </button>
                                  )}
                                  {record.doctor_id === user?.id && (
                                    <button onClick={() => deleteRecord(record.id, record.files || [])}
                                      disabled={deletingRecord === record.id}
                                      className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-400 hover:text-red-500 transition-colors">
                                      {deletingRecord === record.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Notes */}
                              {record.notes && (
                                <div className="mt-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300 border border-slate-100 dark:border-slate-700">
                                  <p className="font-medium text-slate-500 mb-0.5 uppercase tracking-wider text-[10px]">Doctor's Notes</p>
                                  {record.notes}
                                </div>
                              )}

                              {/* Files list */}
                              {isRecExpanded && record.files && record.files.length > 0 && (
                                <div className="mt-2 space-y-1.5">
                                  {record.files.map(file => (
                                    <div key={file.id}
                                      className="flex items-center gap-2.5 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                      <FileIcon type={file.file_type} />
                                      <div className="flex-1 min-w-0">
                                        <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{file.file_name}</p>
                                        <p className="text-[10px] text-slate-400">{formatBytes(file.file_size)}</p>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        {(file.file_type.startsWith('image/') || file.file_type === 'application/pdf') && (
                                          <button onClick={() => previewFileClick(file)}
                                            className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20 text-slate-400 hover:text-blue-600 transition-colors">
                                            <Eye size={13} />
                                          </button>
                                        )}
                                        <button onClick={() => downloadFile(file)}
                                          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors">
                                          <Download size={13} />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Record Modal */}
      {showForm && (
        <AddRecordModal
          patientId={patient.id}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); fetchRecords(); }}
        />
      )}

      {/* File Preview Modal */}
      {previewFile && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setPreviewFile(null)}>
          <div className="relative max-w-4xl max-h-[90vh] w-full" onClick={e => e.stopPropagation()}>
            <button onClick={() => setPreviewFile(null)}
              className="absolute -top-10 right-0 text-white hover:text-slate-300 transition-colors flex items-center gap-2 text-sm">
              <X size={18} /> Close
            </button>
            <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-2xl">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
                <FileIcon type={previewFile.type} />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">{previewFile.name}</span>
              </div>
              <div className="max-h-[80vh] overflow-auto">
                {previewFile.type.startsWith('image/') ? (
                  <img src={previewFile.url} alt={previewFile.name} className="w-full h-auto object-contain" />
                ) : previewFile.type === 'application/pdf' ? (
                  <iframe src={previewFile.url} className="w-full h-[75vh]" title={previewFile.name} />
                ) : (
                  <div className="p-8 text-center text-slate-500">Preview not available</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Add Record Modal ─────────────────────────────────────────────────────────
interface AddRecordModalProps {
  patientId: string;
  onClose: () => void;
  onSaved: () => void;
}

function AddRecordModal({ patientId, onClose, onSaved }: AddRecordModalProps) {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ record_type: 'consultation', title: '', description: '', notes: '', doctorName: '', specialization: '' });
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    const valid = selected.filter(f => f.size <= 20 * 1024 * 1024); // 20MB max
    if (valid.length < selected.length) toast.warning('Some files exceed 20MB and were skipped');
    setFiles(p => [...p, ...valid]);
  };

  const removeFile = (i: number) => setFiles(p => p.filter((_, j) => j !== i));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { toast.error('Title is required'); return; }
    if (!user) return;

    setSaving(true);
    setUploadProgress(0);

    try {
      // Create record
      const { data: record, error: recErr } = await supabase.from('medical_records').insert([{
        patient_id: patientId,
        doctor_id: user.id,
        doctor_email: user.email,
        doctor_name: form.doctorName || user.email?.split('@')[0],
        specialization: form.specialization,
        record_type: form.record_type,
        title: form.title,
        description: form.description,
        notes: form.notes,
      }]).select().single();

      if (recErr || !record) throw recErr || new Error('Failed to create record');

      // Upload files
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const path = `${user.id}/${patientId}/${record.id}/${Date.now()}-${file.name}`;

        const { error: upErr } = await supabase.storage.from('medical-files').upload(path, file);
        if (upErr) { toast.error(`Failed to upload ${file.name}`); continue; }

        await supabase.from('medical_files').insert([{
          record_id: record.id,
          patient_id: patientId,
          doctor_id: user.id,
          file_name: file.name,
          file_type: file.type,
          file_size: file.size,
          storage_path: path,
        }]);

        setUploadProgress(Math.round(((i + 1) / files.length) * 100));
      }

      toast.success('Record saved successfully!');
      onSaved();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to save record';
      toast.error(message);
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 sticky top-0 bg-white dark:bg-slate-900 z-10">
          <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Add Medical Record</h3>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 transition-colors"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Doctor info */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Doctor Name</label>
              <input value={form.doctorName} onChange={e => set('doctorName', e.target.value)} placeholder="Dr. Smith"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Specialization</label>
              <input value={form.specialization} onChange={e => set('specialization', e.target.value)} placeholder="Cardiology"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm" />
            </div>
          </div>

          {/* Record type */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">Record Type</label>
            <div className="grid grid-cols-3 gap-2">
              {RECORD_TYPES.map(t => (
                <button key={t.value} type="button" onClick={() => set('record_type', t.value)}
                  className={`flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-xl border text-xs font-medium transition-all ${form.record_type === t.value ? `${TYPE_COLORS[t.value]} border-current` : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-slate-300'}`}>
                  <t.icon size={16} />
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Title <span className="text-red-400">*</span></label>
            <input value={form.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Chest X-Ray — Annual Checkup" required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm" />
          </div>

          {/* Description */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Description</label>
            <input value={form.description} onChange={e => set('description', e.target.value)} placeholder="Brief summary of the record"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm" />
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Doctor's Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Clinical notes, observations, treatment plan..."
              rows={3}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm resize-none" />
          </div>

          {/* File upload */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">Attach Files</label>
            <button type="button" onClick={() => fileInputRef.current?.click()}
              className="w-full border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-5 text-center hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-900/10 transition-colors group">
              <Upload className="mx-auto mb-2 text-slate-300 group-hover:text-blue-400 transition-colors" size={24} />
              <p className="text-sm font-medium text-slate-500 group-hover:text-blue-600 dark:group-hover:text-blue-400">Click to upload files</p>
              <p className="text-xs text-slate-400 mt-1">X-rays, reports, scans, PDFs — max 20MB each</p>
            </button>
            <input ref={fileInputRef} type="file" multiple accept="image/*,.pdf,.doc,.docx" className="hidden" onChange={handleFiles} />

            {files.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {files.map((f, i) => (
                  <div key={i} className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <FileIcon type={f.type} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{f.name}</p>
                      <p className="text-[10px] text-slate-400">{formatBytes(f.size)}</p>
                    </div>
                    <button type="button" onClick={() => removeFile(i)} className="p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-400 hover:text-red-500 transition-colors"><X size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upload progress */}
          {saving && files.length > 0 && uploadProgress > 0 && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Uploading files...</span><span>{uploadProgress}%</span>
              </div>
              <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
              </div>
            </div>
          )}

          {/* Storage note */}
          <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
            <AlertCircle size={14} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Files require a <strong>medical-files</strong> storage bucket in Supabase. See SETUP.md for instructions.
            </p>
          </div>

          {/* Buttons */}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-sm">
              Cancel
            </button>
            <button type="submit" disabled={saving}
              className="flex-1 py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors disabled:opacity-70 flex items-center justify-center gap-2 text-sm">
              {saving ? <><Loader2 size={15} className="animate-spin" />Saving...</> : <><Plus size={15} />Save Record</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
