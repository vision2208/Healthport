import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import {
  Plus, FolderOpen, ChevronRight, ChevronDown, Trash2, Loader2,
  Building2, FileText, Image, Pill, ClipboardList, File,
  Upload, X, Eye, Download, Calendar, Edit3, Check, Search,
  MapPin, Phone, Globe, StickyNote
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Hospital {
  id: string;
  user_id: string;
  name: string;
  address?: string;
  phone?: string;
  website?: string;
  notes?: string;
  cover_color: string;
  created_at: string;
  entries?: HospitalEntry[];
}

interface HospitalEntry {
  id: string;
  hospital_id: string;
  title: string;
  content?: string;
  entry_type: string;
  created_at: string;
  files?: HospitalFile[];
}

interface HospitalFile {
  id: string;
  entry_id: string;
  file_name: string;
  file_type: string;
  file_size: number;
  storage_path: string;
  created_at: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────
const COLORS = [
  { id: 'blue',   bg: 'bg-blue-600',   light: 'bg-blue-50 dark:bg-blue-900/20',   border: 'border-blue-200 dark:border-blue-800',   text: 'text-blue-600 dark:text-blue-400' },
  { id: 'teal',   bg: 'bg-teal-600',   light: 'bg-teal-50 dark:bg-teal-900/20',   border: 'border-teal-200 dark:border-teal-800',   text: 'text-teal-600 dark:text-teal-400' },
  { id: 'purple', bg: 'bg-purple-600', light: 'bg-purple-50 dark:bg-purple-900/20', border: 'border-purple-200 dark:border-purple-800', text: 'text-purple-600 dark:text-purple-400' },
  { id: 'rose',   bg: 'bg-rose-600',   light: 'bg-rose-50 dark:bg-rose-900/20',   border: 'border-rose-200 dark:border-rose-800',   text: 'text-rose-600 dark:text-rose-400' },
  { id: 'amber',  bg: 'bg-amber-500',  light: 'bg-amber-50 dark:bg-amber-900/20', border: 'border-amber-200 dark:border-amber-800', text: 'text-amber-600 dark:text-amber-400' },
  { id: 'green',  bg: 'bg-green-600',  light: 'bg-green-50 dark:bg-green-900/20', border: 'border-green-200 dark:border-green-800', text: 'text-green-600 dark:text-green-400' },
];

const ENTRY_TYPES = [
  { value: 'note',         label: 'Note',         icon: StickyNote },
  { value: 'report',       label: 'Report',       icon: ClipboardList },
  { value: 'prescription', label: 'Prescription', icon: Pill },
  { value: 'image',        label: 'Image/Scan',   icon: Image },
  { value: 'other',        label: 'Other',        icon: File },
];

function getColor(id: string) { return COLORS.find(c => c.id === id) || COLORS[0]; }
function formatBytes(b: number) {
  if (!b) return '0 B';
  const k = 1024, s = ['B','KB','MB','GB'];
  const i = Math.floor(Math.log(b) / Math.log(k));
  return `${parseFloat((b / Math.pow(k, i)).toFixed(1))} ${s[i]}`;
}

function FileIcon({ type }: { type: string }) {
  if (type.startsWith('image/')) return <Image size={14} className="text-purple-500" />;
  if (type === 'application/pdf') return <FileText size={14} className="text-red-500" />;
  return <File size={14} className="text-slate-400" />;
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function MedicalHistory() {
  const { user } = useAuth();
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [expandedEntries, setExpandedEntries] = useState<Set<string>>(new Set());
  const [showAddHospital, setShowAddHospital] = useState(false);
  const [showAddEntry, setShowAddEntry] = useState<string | null>(null); // hospital id
  const [preview, setPreview] = useState<{ url: string; type: string; name: string } | null>(null);
  const [deletingHospital, setDeletingHospital] = useState<string | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<string | null>(null);

  const fetchHospitals = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data: hosp } = await supabase
      .from('hospitals')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (!hosp) { setLoading(false); return; }

    const full = await Promise.all(hosp.map(async h => {
      const { data: entries } = await supabase
        .from('hospital_entries')
        .select('*')
        .eq('hospital_id', h.id)
        .order('created_at', { ascending: false });

      const entriesWithFiles = await Promise.all((entries || []).map(async e => {
        const { data: files } = await supabase
          .from('hospital_files')
          .select('*')
          .eq('entry_id', e.id);
        return { ...e, files: files || [] };
      }));

      return { ...h, entries: entriesWithFiles };
    }));

    setHospitals(full);
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchHospitals(); }, [fetchHospitals]);

  const toggleHospital = (id: string) => setExpanded(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const toggleEntry = (id: string) => setExpandedEntries(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  const deleteHospital = async (id: string) => {
    if (!confirm('Delete this hospital folder and all its contents?')) return;
    setDeletingHospital(id);
    await supabase.from('hospitals').delete().eq('id', id);
    toast.success('Hospital folder deleted');
    setHospitals(p => p.filter(h => h.id !== id));
    setDeletingHospital(null);
  };

  const deleteEntry = async (hospitalId: string, entryId: string, files: HospitalFile[]) => {
    if (!confirm('Delete this entry and all its files?')) return;
    setDeletingEntry(entryId);
    for (const f of files) await supabase.storage.from('medical-files').remove([f.storage_path]);
    await supabase.from('hospital_entries').delete().eq('id', entryId);
    toast.success('Entry deleted');
    setHospitals(p => p.map(h => h.id === hospitalId
      ? { ...h, entries: h.entries?.filter(e => e.id !== entryId) }
      : h
    ));
    setDeletingEntry(null);
  };

  const downloadFile = async (file: HospitalFile) => {
    const { data } = await supabase.storage.from('medical-files').download(file.storage_path);
    if (!data) { toast.error('Download failed'); return; }
    const url = URL.createObjectURL(data);
    const a = document.createElement('a'); a.href = url; a.download = file.file_name; a.click();
    URL.revokeObjectURL(url);
  };

  const previewFile = async (file: HospitalFile) => {
    const { data } = await supabase.storage.from('medical-files').download(file.storage_path);
    if (!data) { toast.error('Preview failed'); return; }
    const url = URL.createObjectURL(data);
    setPreview({ url, type: file.file_type, name: file.file_name });
  };

  const filtered = hospitals.filter(h =>
    h.name.toLowerCase().includes(search.toLowerCase()) ||
    (h.address || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalEntries = hospitals.reduce((a, h) => a + (h.entries?.length || 0), 0);
  const totalFiles = hospitals.reduce((a, h) => a + (h.entries?.reduce((b, e) => b + (e.files?.length || 0), 0) || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">All Medical History</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            {hospitals.length} hospitals · {totalEntries} entries · {totalFiles} files
          </p>
        </div>
        <button onClick={() => setShowAddHospital(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors shadow-sm shrink-0">
          <Plus size={16} /> Add Hospital
        </button>
      </div>

      {/* Search */}
      {hospitals.length > 0 && (
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search hospitals..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="py-20 flex items-center justify-center">
          <Loader2 size={28} className="animate-spin text-blue-500" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-16 text-center">
          <Building2 size={48} className="mx-auto mb-4 text-slate-200 dark:text-slate-700" />
          <p className="text-lg font-semibold text-slate-600 dark:text-slate-400">No hospitals yet</p>
          <p className="text-sm text-slate-400 mt-1">Click "Add Hospital" to create your first folder</p>
          <button onClick={() => setShowAddHospital(true)}
            className="mt-5 px-6 py-3 rounded-xl bg-blue-600 text-white font-semibold text-sm hover:bg-blue-700 transition-colors">
            Add First Hospital
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map(hospital => {
            const color = getColor(hospital.cover_color);
            const isOpen = expanded.has(hospital.id);
            const entryCount = hospital.entries?.length || 0;
            const fileCount = hospital.entries?.reduce((a, e) => a + (e.files?.length || 0), 0) || 0;

            return (
              <div key={hospital.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
                {/* Hospital folder header */}
                <div className="flex items-center gap-0">
                  {/* Color bar */}
                  <div className={`w-1.5 self-stretch ${color.bg} shrink-0`} />

                  <div className="flex-1 flex items-center gap-4 px-5 py-4">
                    {/* Icon */}
                    <div className={`w-12 h-12 rounded-2xl ${color.bg} flex items-center justify-center shrink-0 shadow-sm`}>
                      <Building2 className="text-white" size={22} />
                    </div>

                    {/* Info */}
                    <button onClick={() => toggleHospital(hospital.id)} className="flex-1 text-left min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-100 text-base">{hospital.name}</p>
                      <div className="flex items-center gap-3 flex-wrap mt-0.5">
                        {hospital.address && (
                          <span className="text-xs text-slate-400 flex items-center gap-1">
                            <MapPin size={10} />{hospital.address}
                          </span>
                        )}
                        {hospital.phone && (
                          <span className="text-xs text-slate-400 flex items-center gap-1">
                            <Phone size={10} />{hospital.phone}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{entryCount} entries · {fileCount} files</p>
                    </button>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => { setShowAddEntry(hospital.id); if (!isOpen) toggleHospital(hospital.id); }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg ${color.light} ${color.text} text-xs font-semibold hover:opacity-80 transition-opacity border ${color.border}`}>
                        <Plus size={12} /> Add Entry
                      </button>
                      <button onClick={() => deleteHospital(hospital.id)} disabled={deletingHospital === hospital.id}
                        className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-300 hover:text-red-500 transition-colors">
                        {deletingHospital === hospital.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                      </button>
                      <button onClick={() => toggleHospital(hospital.id)} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 transition-colors">
                        {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Entries */}
                {isOpen && (
                  <div className="border-t border-slate-100 dark:border-slate-800">
                    {/* Hospital notes */}
                    {hospital.notes && (
                      <div className="mx-5 my-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-sm text-slate-600 dark:text-slate-300 border border-slate-100 dark:border-slate-700">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Hospital Notes</p>
                        {hospital.notes}
                      </div>
                    )}

                    {entryCount === 0 ? (
                      <div className="py-10 text-center">
                        <FolderOpen size={28} className="mx-auto mb-2 text-slate-200 dark:text-slate-700" />
                        <p className="text-sm text-slate-400">No entries yet</p>
                        <button onClick={() => setShowAddEntry(hospital.id)}
                          className={`mt-3 px-4 py-2 rounded-xl text-xs font-semibold ${color.light} ${color.text} border ${color.border} hover:opacity-80 transition-opacity`}>
                          + Add First Entry
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {hospital.entries?.map(entry => {
                          const eType = ENTRY_TYPES.find(t => t.value === entry.entry_type) || ENTRY_TYPES[0];
                          const isEntryOpen = expandedEntries.has(entry.id);

                          return (
                            <div key={entry.id} className="px-5 py-3.5 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                              <div className="flex items-start gap-3">
                                <div className={`mt-0.5 w-7 h-7 rounded-lg ${color.light} flex items-center justify-center shrink-0`}>
                                  <eType.icon size={13} className={color.text} />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex-1">
                                      <p className="font-semibold text-slate-800 dark:text-slate-100 text-sm">{entry.title}</p>
                                      <div className="flex items-center gap-2 mt-0.5">
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${color.light} ${color.text} ${color.border}`}>
                                          {eType.label}
                                        </span>
                                        <span className="text-[10px] text-slate-400 flex items-center gap-1">
                                          <Calendar size={9} />
                                          {new Date(entry.created_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}
                                        </span>
                                        {entry.files && entry.files.length > 0 && (
                                          <span className="text-[10px] text-slate-400">{entry.files.length} file{entry.files.length > 1 ? 's' : ''}</span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      {entry.files && entry.files.length > 0 && (
                                        <button onClick={() => toggleEntry(entry.id)}
                                          className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 text-xs flex items-center gap-1 transition-colors">
                                          {isEntryOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Files
                                        </button>
                                      )}
                                      <button onClick={() => deleteEntry(hospital.id, entry.id, entry.files || [])}
                                        disabled={deletingEntry === entry.id}
                                        className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-300 hover:text-red-500 transition-colors">
                                        {deletingEntry === entry.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                                      </button>
                                    </div>
                                  </div>

                                  {/* Entry content/text */}
                                  {entry.content && (
                                    <div className="mt-2 p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                      {entry.content}
                                    </div>
                                  )}

                                  {/* Files */}
                                  {isEntryOpen && entry.files && entry.files.length > 0 && (
                                    <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                      {entry.files.map(file => (
                                        <div key={file.id}
                                          className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                          <FileIcon type={file.file_type} />
                                          <div className="flex-1 min-w-0">
                                            <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{file.file_name}</p>
                                            <p className="text-[10px] text-slate-400">{formatBytes(file.file_size)}</p>
                                          </div>
                                          <div className="flex gap-1">
                                            {(file.file_type.startsWith('image/') || file.file_type === 'application/pdf') && (
                                              <button onClick={() => previewFile(file)}
                                                className="p-1 rounded hover:bg-blue-50 dark:hover:bg-blue-900/20 text-slate-400 hover:text-blue-500 transition-colors">
                                                <Eye size={12} />
                                              </button>
                                            )}
                                            <button onClick={() => downloadFile(file)}
                                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 transition-colors">
                                              <Download size={12} />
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
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add Hospital Modal */}
      {showAddHospital && (
        <AddHospitalModal
          onClose={() => setShowAddHospital(false)}
          onSaved={() => { setShowAddHospital(false); fetchHospitals(); }}
        />
      )}

      {/* Add Entry Modal */}
      {showAddEntry && (
        <AddEntryModal
          hospitalId={showAddEntry}
          hospitalName={hospitals.find(h => h.id === showAddEntry)?.name || ''}
          onClose={() => setShowAddEntry(null)}
          onSaved={() => { setShowAddEntry(null); fetchHospitals(); }}
        />
      )}

      {/* File Preview */}
      {preview && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <div className="relative max-w-4xl max-h-[90vh] w-full" onClick={e => e.stopPropagation()}>
            <button onClick={() => setPreview(null)}
              className="absolute -top-10 right-0 text-white flex items-center gap-2 text-sm hover:text-slate-300">
              <X size={18} /> Close
            </button>
            <div className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-2xl">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2">
                <FileIcon type={preview.type} />
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">{preview.name}</span>
              </div>
              <div className="max-h-[80vh] overflow-auto">
                {preview.type.startsWith('image/') ? (
                  <img src={preview.url} alt={preview.name} className="w-full h-auto" />
                ) : preview.type === 'application/pdf' ? (
                  <iframe src={preview.url} className="w-full h-[75vh]" title={preview.name} />
                ) : (
                  <div className="p-8 text-center text-slate-400">Preview not available</div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Add Hospital Modal ───────────────────────────────────────────────────────
function AddHospitalModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const [form, setForm] = useState({ name: '', address: '', phone: '', website: '', notes: '', cover_color: 'blue' });
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    const { error } = await supabase.from('hospitals').insert([{ ...form, user_id: user?.id }]);
    setSaving(false);
    if (error) toast.error('Failed to create hospital');
    else { toast.success('Hospital folder created!'); onSaved(); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 sticky top-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center">
              <Building2 className="text-white" size={18} />
            </div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Add Hospital</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Color picker */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">Folder Color</label>
            <div className="flex gap-2">
              {COLORS.map(c => (
                <button key={c.id} type="button" onClick={() => set('cover_color', c.id)}
                  className={`w-8 h-8 rounded-xl ${c.bg} transition-all ${form.cover_color === c.id ? 'ring-2 ring-offset-2 ring-slate-400 dark:ring-offset-slate-900 scale-110' : 'opacity-60 hover:opacity-100'}`} />
              ))}
            </div>
          </div>

          {/* Name */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Hospital Name <span className="text-red-400">*</span></label>
            <input value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. City General Hospital" required
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" />
          </div>

          {/* Address & Phone */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Address</label>
              <input value={form.address} onChange={e => set('address', e.target.value)} placeholder="123 Medical Dr"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Phone</label>
              <input value={form.phone} onChange={e => set('phone', e.target.value)} placeholder="+1 234 567 8900"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" />
            </div>
          </div>

          {/* Website */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Website</label>
            <input value={form.website} onChange={e => set('website', e.target.value)} placeholder="https://hospital.com"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" />
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Notes</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Any notes about this hospital..." rows={3}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm resize-none" />
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-sm">Cancel</button>
            <button type="submit" disabled={saving}
              className="flex-1 py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors disabled:opacity-70 flex items-center justify-center gap-2 text-sm">
              {saving ? <><Loader2 size={14} className="animate-spin" />Creating...</> : <><Plus size={14} />Create Hospital</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Add Entry Modal ──────────────────────────────────────────────────────────
function AddEntryModal({ hospitalId, hospitalName, onClose, onSaved }: {
  hospitalId: string; hospitalName: string; onClose: () => void; onSaved: () => void;
}) {
  const { user } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ title: '', content: '', entry_type: 'note' });
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sel = Array.from(e.target.files || []).filter(f => f.size <= 20 * 1024 * 1024);
    setFiles(p => [...p, ...sel]);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer.files).filter(f => f.size <= 20 * 1024 * 1024);
    setFiles(p => [...p, ...dropped]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);

    const { data: entry, error } = await supabase.from('hospital_entries').insert([{
      hospital_id: hospitalId,
      user_id: user?.id,
      title: form.title,
      content: form.content,
      entry_type: form.entry_type,
    }]).select().single();

    if (error || !entry) { toast.error('Failed to save entry'); setSaving(false); return; }

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const path = `${user?.id}/hospitals/${hospitalId}/${entry.id}/${Date.now()}-${file.name}`;
      const { error: upErr } = await supabase.storage.from('medical-files').upload(path, file);
      if (!upErr) {
        await supabase.from('hospital_files').insert([{
          entry_id: entry.id, hospital_id: hospitalId, user_id: user?.id,
          file_name: file.name, file_type: file.type, file_size: file.size, storage_path: path,
        }]);
      }
      setProgress(Math.round(((i + 1) / files.length) * 100));
    }

    toast.success('Entry saved!');
    setSaving(false);
    onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700 sticky top-0 bg-white dark:bg-slate-900">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">Add Entry</h3>
            <p className="text-xs text-slate-400 mt-0.5">→ {hospitalName}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Entry type */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">Type</label>
            <div className="flex flex-wrap gap-2">
              {ENTRY_TYPES.map(t => (
                <button key={t.value} type="button" onClick={() => set('entry_type', t.value)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${form.entry_type === t.value ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:border-blue-300'}`}>
                  <t.icon size={12} />{t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Title <span className="text-red-400">*</span></label>
            <input value={form.title} onChange={e => set('title', e.target.value)} placeholder="e.g. Annual Blood Test Results" required
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" />
          </div>

          {/* Content / text */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1.5">Description / Notes</label>
            <textarea value={form.content} onChange={e => set('content', e.target.value)}
              placeholder="Write detailed notes, observations, diagnosis, treatment plan..."
              rows={5}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm resize-none" />
          </div>

          {/* File upload with drag & drop */}
          <div>
            <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">Attach Files</label>
            <div
              onDrop={handleDrop}
              onDragOver={e => e.preventDefault()}
              onClick={() => fileRef.current?.click()}
              className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-6 text-center cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/30 dark:hover:bg-blue-900/10 transition-all group">
              <Upload className="mx-auto mb-2 text-slate-300 group-hover:text-blue-400 transition-colors" size={28} />
              <p className="text-sm font-medium text-slate-500 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                Click or drag & drop files here
              </p>
              <p className="text-xs text-slate-400 mt-1">Images, PDFs, documents — max 20MB each</p>
            </div>
            <input ref={fileRef} type="file" multiple accept="image/*,.pdf,.doc,.docx" className="hidden" onChange={handleFiles} />

            {files.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {files.map((f, i) => (
                  <div key={i} className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <FileIcon type={f.type} />
                    {f.type.startsWith('image/') && (
                      <img src={URL.createObjectURL(f)} className="w-8 h-8 rounded object-cover shrink-0" alt="" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">{f.name}</p>
                      <p className="text-[10px] text-slate-400">{formatBytes(f.size)}</p>
                    </div>
                    <button type="button" onClick={() => setFiles(p => p.filter((_, j) => j !== i))}
                      className="p-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 text-slate-400 hover:text-red-500 transition-colors"><X size={12} /></button>
                  </div>
                ))}
              </div>
            )}

            {saving && files.length > 0 && progress > 0 && (
              <div className="mt-3 space-y-1">
                <div className="flex justify-between text-xs text-slate-500"><span>Uploading...</span><span>{progress}%</span></div>
                <div className="h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-sm">Cancel</button>
            <button type="submit" disabled={saving}
              className="flex-1 py-3 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition-colors disabled:opacity-70 flex items-center justify-center gap-2 text-sm">
              {saving ? <><Loader2 size={14} className="animate-spin" />Saving...</> : <><Check size={14} />Save Entry</>}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
