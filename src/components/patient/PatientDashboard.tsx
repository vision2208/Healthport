import { useState, useEffect, useRef, useCallback } from 'react';
import { ProfileView } from './ProfileView';
import { useTheme } from '@/components/ThemeProvider';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  Activity, LayoutDashboard, FolderOpen, Calendar, Pill,
  Stethoscope, LogOut, Menu, X, Plus, Trash2, Edit3,
  Loader2, ChevronRight, Download, Eye, Upload, FileText,
  Image, File, FlaskConical, ClipboardList, Search,
  Bell, CheckCircle, Clock, AlertTriangle, Phone, Mail,
  MapPin, Building2, ChevronDown, Filter, Tag, Paperclip,
  MoreVertical, XCircle, RefreshCw, User, Moon, Sun, Save
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Doctor { id:string; name:string; specialization?:string; hospital?:string; phone?:string; email?:string; address?:string; notes?:string; color:string; }
interface DoctorAppt { id:string; patient_name?:string; doctor_name?:string; appointment_date:string; appointment_time?:string; appointment_type:string; reason?:string; notes?:string; status:string; created_at:string; }
interface DoctorVital { id:string; blood_pressure_sys?:number; blood_pressure_dia?:number; heart_rate?:number; temperature?:number; oxygen_sat?:number; glucose?:number; recorded_at:string; notes?:string; }
interface DoctorRecord { id:string; title:string; content?:string; entry_type:string; creator_name?:string; created_at:string; hospital_name?:string; }
interface LinkedPatient { id:string; patient_code:string; full_name:string; status:string; linking_id?:string; phone?:string; }
interface PatientFile { id:string; title:string; description?:string; file_type:string; file_name?:string; file_size?:number; storage_path?:string; file_date?:string; tags:string[]; doctor_id?:string; created_at:string; }
interface Appointment { id:string; doctor_id?:string; doctor_name?:string; hospital?:string; appointment_date:string; appointment_type:string; reason?:string; notes?:string; status:string; }
interface Medication { id:string; doctor_id?:string; name:string; dosage?:string; frequency?:string; start_date?:string; end_date?:string; instructions?:string; is_active:boolean; reminder_times:string[]; }

type View = 'dashboard' | 'files' | 'appointments' | 'medications' | 'doctors' | 'myrecords' | 'profile';

// ─── Constants ────────────────────────────────────────────────────────────────
const FONTS = `@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Instrument+Serif:ital@0;1&display=swap');`;

const DOC_COLORS = ['#0ea5e9','#8b5cf6','#10b981','#f59e0b','#ef4444','#ec4899','#6366f1','#14b8a6'];

const FILE_TYPES = [
  { value:'lab_report',  label:'Lab Report',    icon:FlaskConical, color:'#0ea5e9' },
  { value:'xray',        label:'X-Ray / Scan',  icon:Image,        color:'#8b5cf6' },
  { value:'prescription',label:'Prescription',  icon:Pill,         color:'#10b981' },
  { value:'discharge',   label:'Discharge',     icon:ClipboardList,color:'#f59e0b' },
  { value:'scan',        label:'Scan / MRI',    icon:Image,        color:'#ec4899' },
  { value:'other',       label:'Other',         icon:File,         color:'#64748b' },
];

const APPT_TYPES = ['consultation','follow-up','checkup','lab test','surgery','vaccination','therapy','emergency','other'];
const FREQ_OPTIONS = ['Once daily','Twice daily','Three times daily','Every 8 hours','Every 12 hours','As needed','Weekly','Monthly'];

function fmtBytes(b:number) { if(!b) return '—'; const k=1024,s=['B','KB','MB','GB']; const i=Math.floor(Math.log(b)/Math.log(k)); return `${(b/Math.pow(k,i)).toFixed(1)} ${s[i]}`; }
function fmtDate(d:string) { return new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}); }
function fmtDateTime(d:string) { return new Date(d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}); }
function isUpcoming(d:string) { return new Date(d) > new Date(); }
function FileTypeIcon({ type, size=16 }:{ type:string; size?:number }) {
  const t = FILE_TYPES.find(f=>f.value===type)||FILE_TYPES[5];
  return <t.icon size={size} style={{color:t.color}} />;
}

// ─── Shared input style ───────────────────────────────────────────────────────
const INP:React.CSSProperties = { width:'100%', padding:'10px 14px', borderRadius:'10px', border:'1px solid #e2e8f0', fontSize:'13px', color:'#0f172a', outline:'none', fontFamily:'inherit', background:'white', boxSizing:'border-box' };

// ═════════════════════════════════════════════════════════════════════════════
// MAIN DASHBOARD
// ═════════════════════════════════════════════════════════════════════════════
export function PatientDashboard() {
  const { user, profile, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const isDark = theme === 'dark';
  const [view, setView] = useState<View>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [files, setFiles] = useState<PatientFile[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [profileData, setProfileData] = useState<any>(null);
  const handleProfileSaved = useCallback((updated:any) => setProfileData(updated), []);
  // Doctor-shared data (visible to patient from doctor's records)
  const [linkedPatient, setLinkedPatient] = useState<LinkedPatient|null>(null);
  const [doctorAppts, setDoctorAppts] = useState<DoctorAppt[]>([]);
  const [doctorVitals, setDoctorVitals] = useState<DoctorVital[]>([]);
  const [doctorRecords, setDoctorRecords] = useState<DoctorRecord[]>([]);
  const [doctorFiles, setDoctorFiles] = useState<any[]>([]);
  const [loadingDoctor, setLoadingDoctor] = useState(true);
  const [patientUID, setPatientUID] = useState('');
  // Set from profile immediately on mount

  const uid = user?.id || '';
  const name = profile?.full_name || user?.email?.split('@')[0] || 'Patient';
  const initials = name.split(' ').map((n:string)=>n[0]).join('').slice(0,2).toUpperCase();
  // Patient's own login_id from profile - always available, no linking needed
  const myLoginId = profile?.login_id || patientUID || '';

  // Load all data
  useEffect(() => {
    if (!uid) return;
    setLoadingData(true);
    Promise.all([
      supabase.from('doctor_contacts').select('*').eq('patient_id',uid).order('name'),
      supabase.from('patient_files').select('*').eq('patient_id',uid).order('created_at',{ascending:false}),
      supabase.from('patient_appointments').select('*').eq('patient_id',uid).order('appointment_date'),
      supabase.from('medications').select('*').eq('patient_id',uid).order('created_at',{ascending:false}),
      supabase.from('patient_profiles').select('*').eq('id',uid).single(),
    ]).then(([d,f,a,m,p]) => {
      setDoctors(d.data||[]);
      setFiles(f.data||[]);
      setAppointments(a.data||[]);
      setMedications(m.data||[]);
      setProfileData(p.data||null);
      setLoadingData(false);
    });
  }, [uid]);

  // Compute linking ID — same formula as doctor side: initials(name) + phone
  // This is what patient shares with doctor to link accounts
  useEffect(() => {
    const computeID = (fullName:string, phone:string) => {
      const parts = (fullName||'').trim().split(' ').filter(Boolean);
      if (!parts.length) return '';
      const ini = parts.length>=2
        ? (parts[0][0]+parts[parts.length-1][0]).toUpperCase()
        : parts[0].substring(0,2).toUpperCase();
      const ph = (phone||'').replace(/[^0-9]/g,'');
      return ph ? `${ini}-${ph}` : ini;
    };

    // If linked to doctor, show doctor's linking_id (authoritative)
    if (linkedPatient?.linking_id) {
      setPatientUID(linkedPatient.linking_id);
      return;
    }
    // Not linked yet — compute from patient_profiles name+phone
    if (uid) {
      supabase.from('patient_profiles').select('full_name,phone').eq('id',uid).single()
        .then(({ data }) => {
          if (data?.full_name && data?.phone) {
            setPatientUID(computeID(data.full_name, data.phone));
          } else if (profile?.full_name && (data as any)?.phone) {
            setPatientUID(computeID(profile.full_name, (data as any).phone));
          } else if (profile?.full_name) {
            setPatientUID(computeID(profile.full_name, ''));
          }
        });
    }
  }, [uid, profile, linkedPatient]);

  // Load doctor-linked data using user_id linkage
  useEffect(() => {
    if (!uid) return;
    setLoadingDoctor(true);
    // Find the patient record in doctor's system that links to this user
    supabase.from('patients').select('id,patient_code,full_name,status,linking_id,phone').eq('user_id', uid).single()
      .then(async ({ data: pt }) => {
        if (!pt) { setLoadingDoctor(false); return; }
        setLinkedPatient(pt as LinkedPatient);
        setPatientUID(pt.patient_code || pt.id);
        // Fetch doctor-managed data for this patient
        const [appts, vitals, records, files] = await Promise.all([
          supabase.from('appointments').select('*').eq('patient_id', pt.id).order('appointment_date', {ascending:false}),
          supabase.from('vitals').select('*').eq('patient_id', pt.id).order('recorded_at', {ascending:false}).limit(20),
          supabase.from('patient_hospital_entries').select('*, patient_hospitals(name)').eq('patient_id', pt.id).order('created_at', {ascending:false}),
          supabase.from('patient_record_files').select('*').eq('patient_id', pt.id).order('created_at', {ascending:false}),
        ]);
        setDoctorAppts((appts.data||[]) as DoctorAppt[]);
        setDoctorVitals((vitals.data||[]) as DoctorVital[]);
        setDoctorRecords((records.data||[]).map((r:any)=>({...r, hospital_name: r.patient_hospitals?.name||''})) as DoctorRecord[]);
        setDoctorFiles(files.data||[]);
        setLoadingDoctor(false);
      });
  }, [uid]);

  const NAV = [
    { id:'dashboard',    label:'Overview',      icon:LayoutDashboard },
    { id:'files',        label:'My Files',      icon:FolderOpen },
    { id:'appointments', label:'Appointments',  icon:Calendar },
    { id:'medications',  label:'Medications',   icon:Pill },
    { id:'doctors',      label:'My Doctors',    icon:Stethoscope },
    { id:'myrecords',    label:'Medical Record',  icon:FileText },
    { id:'profile',      label:'My Profile',       icon:User },
  ];

  const upcomingAppts = appointments.filter(a=>a.status==='upcoming' && isUpcoming(a.appointment_date));
  const activeMeds = medications.filter(m=>m.is_active);

  return (
    <div style={{minHeight:'100vh',display:'flex',fontFamily:"'Plus Jakarta Sans',sans-serif",background:isDark?'#0f1117':'#f8fafc',color:isDark?'#e2e8f0':'#0f172a',transition:'background 0.2s,color 0.2s'}}>
      <style>{`
        ${FONTS}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes fadeIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
        .view-content{animation:fadeIn 0.25s ease}
        * { box-sizing: border-box; }
        input,select,textarea { transition: border-color 0.15s, background 0.2s, color 0.2s; }
        input:focus,select:focus,textarea:focus{border-color:#0ea5e9!important;outline:none;box-shadow:0 0 0 3px rgba(14,165,233,0.15)!important}
        input::placeholder,textarea::placeholder{color:${isDark?'#475569':'#9ca3af'}}
        select option{background:${isDark?'#1c2333':'#ffffff'};color:${isDark?'#e2e8f0':'#0f172a'}}
        ::-webkit-scrollbar{width:4px} ::-webkit-scrollbar-track{background:transparent} ::-webkit-scrollbar-thumb{background:${isDark?'#334155':'#e2e8f0'};border-radius:4px}
        .hp-card{background:${isDark?'#1c2333':'#ffffff'};border:1px solid ${isDark?'rgba(255,255,255,0.08)':'#e5e7eb'};border-radius:16px;}
        .hp-label{font-size:11px;font-weight:600;color:${isDark?'#94a3b8':'#374151'};text-transform:uppercase;letter-spacing:0.06em;margin:0 0 5px;display:block}
        .hp-value{font-size:14px;font-weight:600;color:${isDark?'#e2e8f0':'#0f172a'};margin:0}
        .hp-input{width:100%;padding:10px 14px;border-radius:10px;border:1.5px solid ${isDark?'rgba(255,255,255,0.14)':'#d1d5db'};background:${isDark?'rgba(255,255,255,0.06)':'#ffffff'};color:${isDark?'#e2e8f0':'#0f172a'};font-size:14px;font-family:inherit;outline:none;box-sizing:border-box}
        .hp-input:focus{border-color:#0ea5e9;box-shadow:0 0 0 3px rgba(14,165,233,0.15)}
        .hp-section{background:${isDark?'#1c2333':'#ffffff'};border:1px solid ${isDark?'rgba(255,255,255,0.08)':'#e5e7eb'};border-radius:20px;padding:24px}
      `}</style>

      {/* Mobile overlay */}
      {sidebarOpen && <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.5)',zIndex:40}} onClick={()=>setSidebarOpen(false)} />}

      {/* ── Sidebar ── */}
      <aside style={{
        position:'fixed',top:0,left:0,height:'100%',zIndex:50,width:'240px',
        background:'#0c1220',display:'flex',flexDirection:'column',
        boxShadow:'4px 0 24px rgba(0,0,0,0.15)',
        transition:'transform 0.3s',
        transform: sidebarOpen ? 'translateX(0)' : 'translateX(-100%)',
      }} className="lg:translate-x-0 lg:static lg:flex">

        {/* Logo */}
        <div style={{padding:'24px 20px 16px',borderBottom:'1px solid rgba(255,255,255,0.05)'}}>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
            <div style={{display:'flex',alignItems:'center',gap:'10px'}}>
              <div style={{width:'34px',height:'34px',borderRadius:'10px',background:'linear-gradient(135deg,#0ea5e9,#6366f1)',display:'flex',alignItems:'center',justifyContent:'center',boxShadow:'0 0 20px rgba(14,165,233,0.3)'}}>
                <Activity size={16} color="white" />
              </div>
              <div>
                <p style={{color:'white',fontWeight:800,fontSize:'16px',margin:0,letterSpacing:'-0.3px'}}>HealthPort</p>
                <p style={{color:'rgba(255,255,255,0.3)',fontSize:'10px',margin:0}}>Patient Portal</p>
              </div>
            </div>
            <button onClick={()=>setSidebarOpen(false)} className="lg:hidden" style={{background:'none',border:'none',cursor:'pointer',color:'rgba(255,255,255,0.4)',padding:'4px'}}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Patient badge */}
        <div style={{padding:'12px 16px',borderBottom:'1px solid rgba(255,255,255,0.05)'}}>
          <div style={{background:'rgba(255,255,255,0.04)',borderRadius:'12px',padding:'12px',display:'flex',alignItems:'center',gap:'10px'}}>
            <div style={{width:'40px',height:'40px',borderRadius:'11px',background:'linear-gradient(135deg,#0ea5e9,#6366f1)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'14px',fontWeight:800,color:'white',flexShrink:0,boxShadow:'0 4px 12px rgba(14,165,233,0.3)'}}>
              {initials}
            </div>
            <div style={{minWidth:0,flex:1}}>
              <p style={{color:'white',fontSize:'13px',fontWeight:700,margin:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{name}</p>
              <p style={{color:'rgba(255,255,255,0.3)',fontSize:'10px',margin:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{user?.email}</p>
            </div>
            <button onClick={()=>setView('profile')} title="Edit Profile"
              style={{width:28,height:28,borderRadius:8,border:'1px solid rgba(255,255,255,0.12)',background:'rgba(255,255,255,0.06)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,color:'rgba(255,255,255,0.5)'}}>
              <Edit3 size={12}/>
            </button>
          </div>
        </div>

        {/* Nav */}
        <nav style={{flex:1,padding:'12px',overflowY:'auto'}}>
          {NAV.map(item=>(
            <button key={item.id} onClick={()=>{setView(item.id as View);setSidebarOpen(false);}}
              style={{display:'flex',alignItems:'center',gap:'10px',width:'100%',padding:'10px 12px',borderRadius:'10px',border:'none',cursor:'pointer',textAlign:'left',fontFamily:'inherit',marginBottom:'2px',transition:'all 0.15s',
                background: view===item.id ? 'rgba(14,165,233,0.15)' : 'transparent',
                color: view===item.id ? '#38bdf8' : 'rgba(255,255,255,0.4)',
                outline: view===item.id ? '1px solid rgba(14,165,233,0.2)' : 'none',
              }}>
              <item.icon size={15} />
              <span style={{fontSize:'13px',fontWeight:view===item.id?700:500,flex:1}}>{item.label}</span>
              {view===item.id && <ChevronRight size={12} />}
            </button>
          ))}
        </nav>

        {/* Stats pills */}
        <div style={{padding:'12px 16px',borderTop:'1px solid rgba(255,255,255,0.05)',display:'flex',gap:'6px',flexWrap:'wrap'}}>
          {[
            {label:`${upcomingAppts.length} appts`,color:'#0ea5e9'},
            {label:`${activeMeds.length} meds`,color:'#10b981'},
            {label:`${files.length} files`,color:'#8b5cf6'},
          ].map(s=>(
            <span key={s.label} style={{padding:'3px 8px',borderRadius:'20px',fontSize:'10px',fontWeight:600,background:`${s.color}15`,color:s.color,border:`1px solid ${s.color}30`}}>
              {s.label}
            </span>
          ))}
        </div>

        {/* Sign out */}
        <div style={{padding:'8px 12px 16px'}}>
          <button onClick={signOut}
            style={{display:'flex',alignItems:'center',gap:'8px',width:'100%',padding:'9px 12px',borderRadius:'10px',border:'none',cursor:'pointer',background:'transparent',color:'rgba(255,255,255,0.25)',fontSize:'13px',fontWeight:500,fontFamily:'inherit',transition:'all 0.15s'}}
            onMouseEnter={e=>{(e.currentTarget as HTMLElement).style.background='rgba(239,68,68,0.1)';(e.currentTarget as HTMLElement).style.color='#f87171'}}
            onMouseLeave={e=>{(e.currentTarget as HTMLElement).style.background='transparent';(e.currentTarget as HTMLElement).style.color='rgba(255,255,255,0.25)'}}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      {/* ── Main ── */}
      <div style={{flex:1,display:'flex',flexDirection:'column',minWidth:0}}>
        {/* ── Top Navigation Bar ── */}
        <header style={{position:'sticky',top:0,zIndex:30,background:isDark?'rgba(22,27,39,0.97)':'rgba(255,255,255,0.98)',backdropFilter:'blur(16px)',borderBottom:`1px solid ${isDark?'rgba(255,255,255,0.07)':'#e2e8f0'}`,boxShadow:isDark?'0 1px 8px rgba(0,0,0,0.4)':'0 1px 8px rgba(0,0,0,0.06)'}}>
          {/* Top row: logo + user */}
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'0 20px',height:'48px',borderBottom:`1px solid ${isDark?'rgba(255,255,255,0.05)':'#f1f5f9'}`}}>
            <div style={{display:'flex',alignItems:'center',gap:'10px'}}>
              <button onClick={()=>setSidebarOpen(true)} className="lg:hidden" style={{padding:'6px',borderRadius:'8px',border:'none',background:'transparent',cursor:'pointer',color:'#64748b',display:'flex'}}>
                <Menu size={18} />
              </button>
              <div style={{display:'flex',alignItems:'center',gap:'8px'}}>
                <div style={{width:'28px',height:'28px',borderRadius:'8px',background:'linear-gradient(135deg,#0ea5e9,#6366f1)',display:'flex',alignItems:'center',justifyContent:'center'}}>
                  <Activity size={14} color="white" />
                </div>
                <span style={{fontWeight:800,fontSize:'15px',color:isDark?'#f1f5f9':'#0f172a',letterSpacing:'-0.3px'}}>HealthPort</span>
              </div>
            </div>
            <div style={{display:'flex',alignItems:'center',gap:'10px'}}>
              {upcomingAppts.length > 0 && (
                <div style={{display:'flex',alignItems:'center',gap:'5px',padding:'4px 10px',borderRadius:'20px',background:'rgba(14,165,233,0.08)',border:'1px solid rgba(14,165,233,0.15)'}}>
                  <Bell size={11} style={{color:'#0ea5e9'}} />
                  <span style={{fontSize:'11px',color:'#0369a1',fontWeight:600}}>{upcomingAppts.length} upcoming</span>
                </div>
              )}
              <button onClick={()=>setTheme(isDark?'light':'dark')}
                style={{width:36,height:36,borderRadius:'10px',border:`1px solid ${isDark?'rgba(255,255,255,0.12)':'#e2e8f0'}`,background:isDark?'rgba(255,255,255,0.06)':'#f8fafc',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',color:isDark?'#fbbf24':'#64748b',flexShrink:0}}>
                {isDark ? <Sun size={16}/> : <Moon size={16}/>}
              </button>
              <div style={{display:'flex',alignItems:'center',gap:'7px',padding:'4px 10px',borderRadius:'20px',background:isDark?'rgba(255,255,255,0.06)':'#f8fafc',border:`1px solid ${isDark?'rgba(255,255,255,0.1)':'#e2e8f0'}`}}>
                <div style={{width:'22px',height:'22px',borderRadius:'6px',background:'linear-gradient(135deg,#0ea5e9,#6366f1)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'10px',fontWeight:700,color:'white'}}>{initials}</div>
                <span style={{fontSize:'12px',fontWeight:600,color:isDark?'#e2e8f0':'#334155',maxWidth:'120px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{name}</span>
              </div>
            </div>
          </div>
          {/* Tab row */}
          <div style={{display:'flex',alignItems:'center',padding:'0 12px',overflowX:'auto',scrollbarWidth:'none'}}>
            {NAV.map(item => (
              <button key={item.id} onClick={() => { setView(item.id as View); setSidebarOpen(false); }}
                style={{display:'flex',alignItems:'center',gap:'6px',padding:'10px 14px',border:'none',borderBottom: view===item.id ? '2px solid #0ea5e9' : '2px solid transparent',borderRadius:0,cursor:'pointer',fontFamily:'inherit',fontSize:'13px',fontWeight: view===item.id ? 700 : 500,whiteSpace:'nowrap',transition:'all 0.15s',background:'transparent',color: view===item.id ? '#0ea5e9' : '#64748b'}}>
                <item.icon size={14} />
                {item.label}
              </button>
            ))}
            <div style={{flex:1}} />
            <button onClick={signOut} style={{display:'flex',alignItems:'center',gap:'5px',padding:'6px 12px',borderRadius:'8px',border:'1px solid #fee2e2',background:'#fff5f5',color:'#ef4444',fontSize:'12px',fontWeight:600,cursor:'pointer',fontFamily:'inherit',margin:'6px 0 6px 8px',whiteSpace:'nowrap'}}>
              <LogOut size={12} /> Sign Out
            </button>
          </div>
        </header>

        {/* Content */}
        <main style={{flex:1,padding:'24px',overflowY:'auto',background:isDark?'#0f1117':'#f8fafc'}}>
          {loadingData ? (
            <div style={{display:'flex',alignItems:'center',justifyContent:'center',padding:'80px 0'}}>
              <Loader2 size={28} style={{animation:'spin 0.8s linear infinite',color:'#0ea5e9'}} />
            </div>
          ) : (
            <div className="view-content">
              {view==='dashboard'    && <DashboardView name={name} files={files} appointments={appointments} medications={medications} doctors={doctors} doctorAppts={doctorAppts} linkedPatient={linkedPatient} onNavigate={setView} />}
              {view==='files'        && <FilesView uid={uid} files={files} setFiles={setFiles} doctors={doctors} />}
              {view==='appointments' && <AppointmentsView uid={uid} appointments={appointments} setAppointments={setAppointments} doctors={doctors} userEmail={user?.email||''} />}
              {view==='medications'  && <MedicationsView uid={uid} medications={medications} setMedications={setMedications} doctors={doctors} userEmail={user?.email||''} />}
              {view==='doctors'      && <DoctorsView uid={uid} doctors={doctors} setDoctors={setDoctors} />}
              {view==='profile'      && <ProfileView uid={uid} user={user} profileData={profileData} onSaved={handleProfileSaved} />}
              {view==='myrecords'    && <MyMedicalRecord linkedPatient={linkedPatient} doctorAppts={doctorAppts} doctorVitals={doctorVitals} doctorRecords={doctorRecords} doctorFiles={doctorFiles} loading={loadingDoctor} patientUID={profile?.login_id || patientUID} />}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// DASHBOARD OVERVIEW
// ═════════════════════════════════════════════════════════════════════════════
function DashboardView({ name, files, appointments, medications, doctors, doctorAppts, linkedPatient, onNavigate }:any) {
  const upcomingAppts = appointments.filter((a:Appointment)=>a.status==='upcoming' && isUpcoming(a.appointment_date)).slice(0,3);
  const activeMeds = medications.filter((m:Medication)=>m.is_active).slice(0,4);
  const recentFiles = files.slice(0,4);

  const StatCard = ({ icon:Icon, label, value, color, bg, onClick }:any) => (
    <div onClick={onClick} style={{background:'white',borderRadius:'16px',padding:'20px',border:'1px solid #f1f5f9',cursor:'pointer',transition:'all 0.2s',boxShadow:'0 1px 4px rgba(0,0,0,0.04)'}}
      onMouseEnter={e=>(e.currentTarget as HTMLElement).style.transform='translateY(-2px)'}
      onMouseLeave={e=>(e.currentTarget as HTMLElement).style.transform='translateY(0)'}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'14px'}}>
        <div style={{width:'38px',height:'38px',borderRadius:'10px',background:bg,display:'flex',alignItems:'center',justifyContent:'center'}}>
          <Icon size={17} style={{color}} />
        </div>
        <ChevronRight size={14} style={{color:'#cbd5e1'}} />
      </div>
      <p style={{fontSize:'28px',fontWeight:800,color:'#0f172a',margin:'0 0 2px',letterSpacing:'-0.5px'}}>{value}</p>
      <p style={{fontSize:'12px',color:'#94a3b8',margin:0,fontWeight:500}}>{label}</p>
    </div>
  );

  return (
    <div style={{maxWidth:'960px',margin:'0 auto',display:'flex',flexDirection:'column',gap:'24px'}}>
      {/* Greeting */}
      <div style={{background:'linear-gradient(135deg,#0c1220 0%,#0f2744 60%,#0a3d2e 100%)',borderRadius:'20px',padding:'28px 32px',position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',top:'-30px',right:'-30px',width:'200px',height:'200px',borderRadius:'50%',background:'rgba(14,165,233,0.06)'}} />
        <div style={{position:'absolute',bottom:'-40px',right:'100px',width:'150px',height:'150px',borderRadius:'50%',background:'rgba(99,102,241,0.06)'}} />
        <p style={{color:'rgba(255,255,255,0.4)',fontSize:'12px',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.1em',margin:'0 0 6px'}}>
          {new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})}
        </p>
        <h1 style={{fontFamily:"'Instrument Serif',serif",fontSize:'32px',color:'white',margin:'0 0 8px',fontStyle:'italic',letterSpacing:'-0.5px'}}>
          Good {new Date().getHours()<12?'morning':new Date().getHours()<17?'afternoon':'evening'}, {name.split(' ')[0]}
        </h1>
        <p style={{color:'rgba(255,255,255,0.4)',fontSize:'14px',margin:0}}>
          {upcomingAppts.length>0 ? `You have ${upcomingAppts.length} upcoming appointment${upcomingAppts.length>1?'s':''}.` : 'All clear today. Stay healthy!'}
        </p>
      </div>

      {/* Stats */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))',gap:'14px'}}>
        <StatCard icon={FolderOpen} label="Total Files" value={files.length} color="#8b5cf6" bg="rgba(139,92,246,0.08)" onClick={()=>onNavigate('files')} />
        <StatCard icon={Calendar} label="Appointments" value={appointments.filter((a:Appointment)=>a.status==='upcoming').length} color="#0ea5e9" bg="rgba(14,165,233,0.08)" onClick={()=>onNavigate('appointments')} />
        <StatCard icon={Pill} label="Active Meds" value={medications.filter((m:Medication)=>m.is_active).length} color="#10b981" bg="rgba(16,185,129,0.08)" onClick={()=>onNavigate('medications')} />
        <StatCard icon={Stethoscope} label="Doctors" value={doctors.length} color="#f59e0b" bg="rgba(245,158,11,0.08)" onClick={()=>onNavigate('doctors')} />
      </div>

      {/* Grid: Appointments + Medications + Recent Files */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:'16px'}}>
        {/* Upcoming Appointments */}
        <div style={{background:'white',borderRadius:'18px',border:'1px solid #f1f5f9',overflow:'hidden',boxShadow:'0 1px 4px rgba(0,0,0,0.03)'}}>
          <div style={{padding:'16px 20px',borderBottom:'1px solid #f8fafc',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
            <p style={{fontWeight:700,fontSize:'14px',color:'#0f172a',margin:0}}>Upcoming Appointments</p>
            <button onClick={()=>onNavigate('appointments')} style={{fontSize:'12px',color:'#0ea5e9',fontWeight:600,background:'none',border:'none',cursor:'pointer',fontFamily:'inherit'}}>View all →</button>
          </div>
          <div style={{padding:'8px 12px'}}>
            {upcomingAppts.length===0 ? (
              <div style={{padding:'24px',textAlign:'center'}}>
                <Calendar size={28} style={{color:'#e2e8f0',margin:'0 auto 8px',display:'block'}} />
                <p style={{color:'#94a3b8',fontSize:'13px',margin:0}}>No upcoming appointments</p>
              </div>
            ) : upcomingAppts.map((a:Appointment)=>(
              <div key={a.id} style={{display:'flex',alignItems:'center',gap:'12px',padding:'10px 8px',borderRadius:'10px',marginBottom:'2px'}}>
                <div style={{width:'38px',height:'38px',borderRadius:'10px',background:'rgba(14,165,233,0.08)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                  <p style={{fontSize:'14px',fontWeight:800,color:'#0ea5e9',margin:0,lineHeight:1}}>{new Date(a.appointment_date).getDate()}</p>
                  <p style={{fontSize:'9px',color:'#94a3b8',margin:0,textTransform:'uppercase'}}>{new Date(a.appointment_date).toLocaleDateString('en-US',{month:'short'})}</p>
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <p style={{fontSize:'13px',fontWeight:600,color:'#0f172a',margin:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{a.doctor_name || a.appointment_type}</p>
                  <p style={{fontSize:'11px',color:'#94a3b8',margin:0}}>{a.hospital || a.appointment_type}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active Medications */}
        <div style={{background:'white',borderRadius:'18px',border:'1px solid #f1f5f9',overflow:'hidden',boxShadow:'0 1px 4px rgba(0,0,0,0.03)'}}>
          <div style={{padding:'16px 20px',borderBottom:'1px solid #f8fafc',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
            <p style={{fontWeight:700,fontSize:'14px',color:'#0f172a',margin:0}}>Active Medications</p>
            <button onClick={()=>onNavigate('medications')} style={{fontSize:'12px',color:'#10b981',fontWeight:600,background:'none',border:'none',cursor:'pointer',fontFamily:'inherit'}}>View all →</button>
          </div>
          <div style={{padding:'8px 12px'}}>
            {activeMeds.length===0 ? (
              <div style={{padding:'24px',textAlign:'center'}}>
                <Pill size={28} style={{color:'#e2e8f0',margin:'0 auto 8px',display:'block'}} />
                <p style={{color:'#94a3b8',fontSize:'13px',margin:0}}>No active medications</p>
              </div>
            ) : activeMeds.map((m:Medication)=>(
              <div key={m.id} style={{display:'flex',alignItems:'center',gap:'12px',padding:'10px 8px',borderRadius:'10px',marginBottom:'2px'}}>
                <div style={{width:'36px',height:'36px',borderRadius:'10px',background:'rgba(16,185,129,0.08)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                  <Pill size={15} style={{color:'#10b981'}} />
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <p style={{fontSize:'13px',fontWeight:600,color:'#0f172a',margin:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{m.name}</p>
                  <p style={{fontSize:'11px',color:'#94a3b8',margin:0}}>{m.dosage} · {m.frequency}</p>
                </div>
                <div style={{width:'8px',height:'8px',borderRadius:'50%',background:'#10b981',flexShrink:0}} />
              </div>
            ))}
          </div>
        </div>

        {/* Doctor Appointments (from doctor's system) */}
        {doctorAppts.length>0&&(
        <div style={{background:'white',borderRadius:'18px',border:'1px solid #f1f5f9',overflow:'hidden',boxShadow:'0 1px 4px rgba(0,0,0,0.03)',borderLeft:'3px solid #14b8a6'}}>
          <div style={{padding:'16px 20px',borderBottom:'1px solid #f8fafc',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
            <div><p style={{fontWeight:700,fontSize:'14px',color:'#0f172a',margin:0}}>Doctor Appointments</p><p style={{fontSize:'11px',color:'#94a3b8',margin:'2px 0 0'}}>Scheduled by your doctor</p></div>
            <button onClick={()=>onNavigate('myrecords')} style={{fontSize:'12px',color:'#14b8a6',fontWeight:600,background:'none',border:'none',cursor:'pointer',fontFamily:'inherit'}}>View record →</button>
          </div>
          <div style={{padding:'8px 12px'}}>
            {doctorAppts.slice(0,3).map((a:any)=>(
              <div key={a.id} style={{display:'flex',alignItems:'center',gap:'12px',padding:'10px 8px',borderRadius:'10px',marginBottom:'2px'}}>
                <div style={{width:'38px',height:'38px',borderRadius:'10px',background:'rgba(20,184,166,0.08)',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                  <p style={{fontSize:'14px',fontWeight:800,color:'#14b8a6',margin:0,lineHeight:1}}>{new Date(a.appointment_date).getDate()}</p>
                  <p style={{fontSize:'9px',color:'#94a3b8',margin:0,textTransform:'uppercase'}}>{new Date(a.appointment_date).toLocaleDateString('en-US',{month:'short'})}</p>
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <p style={{fontSize:'13px',fontWeight:600,color:'#0f172a',margin:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{a.doctor_name||a.appointment_type}</p>
                  <p style={{fontSize:'11px',color:'#94a3b8',margin:0,textTransform:'capitalize'}}>{a.appointment_type} · <span style={{color:a.status==='completed'?'#10b981':a.status==='cancelled'?'#ef4444':'#f59e0b'}}>{a.status}</span></p>
                </div>
              </div>
            ))}
          </div>
        </div>
        )}

        {/* Recent Files */}
        <div style={{background:'white',borderRadius:'18px',border:'1px solid #f1f5f9',overflow:'hidden',boxShadow:'0 1px 4px rgba(0,0,0,0.03)'}}>
          <div style={{padding:'16px 20px',borderBottom:'1px solid #f8fafc',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
            <p style={{fontWeight:700,fontSize:'14px',color:'#0f172a',margin:0}}>Recent Files</p>
            <button onClick={()=>onNavigate('files')} style={{fontSize:'12px',color:'#8b5cf6',fontWeight:600,background:'none',border:'none',cursor:'pointer',fontFamily:'inherit'}}>View all →</button>
          </div>
          <div style={{padding:'8px 12px'}}>
            {recentFiles.length===0 ? (
              <div style={{padding:'24px',textAlign:'center'}}>
                <FolderOpen size={28} style={{color:'#e2e8f0',margin:'0 auto 8px',display:'block'}} />
                <p style={{color:'#94a3b8',fontSize:'13px',margin:0}}>No files uploaded yet</p>
              </div>
            ) : recentFiles.map((f:PatientFile)=>(
              <div key={f.id} style={{display:'flex',alignItems:'center',gap:'12px',padding:'10px 8px',borderRadius:'10px',marginBottom:'2px'}}>
                <div style={{width:'36px',height:'36px',borderRadius:'10px',background:'rgba(139,92,246,0.07)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                  <FileTypeIcon type={f.file_type} size={14} />
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <p style={{fontSize:'13px',fontWeight:600,color:'#0f172a',margin:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{f.title}</p>
                  <p style={{fontSize:'11px',color:'#94a3b8',margin:0}}>{FILE_TYPES.find(t=>t.value===f.file_type)?.label} · {fmtDate(f.created_at)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// FILES VIEW
// ═════════════════════════════════════════════════════════════════════════════
function FilesView({ uid, files, setFiles, doctors }:any) {
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [filterDoctor, setFilterDoctor] = useState('all');
  const [preview, setPreview] = useState<{url:string;type:string;name:string}|null>(null);
  const [deleting, setDeleting] = useState<string|null>(null);

  const filtered = files.filter((f:PatientFile) => {
    const matchSearch = f.title.toLowerCase().includes(search.toLowerCase()) || (f.description||'').toLowerCase().includes(search.toLowerCase());
    const matchType = filterType==='all' || f.file_type===filterType;
    const matchDoc = filterDoctor==='all' || f.doctor_id===filterDoctor;
    return matchSearch && matchType && matchDoc;
  });

  const deleteFile = async (file:PatientFile) => {
    if (!confirm('Delete this file?')) return;
    setDeleting(file.id);
    if (file.storage_path) await supabase.storage.from('patient-files').remove([file.storage_path]);
    await supabase.from('patient_files').delete().eq('id',file.id);
    setFiles((p:PatientFile[])=>p.filter(f=>f.id!==file.id));
    toast.success('File deleted');
    setDeleting(null);
  };

  const downloadFile = async (file:PatientFile) => {
    if (!file.storage_path) { toast.error('No file attached'); return; }
    const { data } = await supabase.storage.from('patient-files').download(file.storage_path);
    if (!data) { toast.error('Download failed'); return; }
    const url = URL.createObjectURL(data);
    const a = document.createElement('a'); a.href=url; a.download=file.file_name||file.title; a.click();
    URL.revokeObjectURL(url);
  };

  const previewFileClick = async (file:PatientFile) => {
    if (!file.storage_path) { toast.error('No file attached'); return; }
    const { data } = await supabase.storage.from('patient-files').download(file.storage_path);
    if (!data) { toast.error('Preview failed'); return; }
    const url = URL.createObjectURL(data);
    const type = data.type || (file.file_name?.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    setPreview({ url, type, name: file.file_name||file.title });
  };

  return (
    <div style={{maxWidth:'960px',margin:'0 auto'}}>
      {/* Header */}
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'20px',gap:'12px',flexWrap:'wrap'}}>
        <div>
          <h2 style={{fontWeight:800,fontSize:'20px',color:'#0f172a',margin:'0 0 2px',letterSpacing:'-0.3px'}}>My Medical Files</h2>
          <p style={{color:'#94a3b8',fontSize:'13px',margin:0}}>{files.length} total files</p>
        </div>
        <button onClick={()=>setShowModal(true)}
          style={{display:'flex',alignItems:'center',gap:'7px',padding:'10px 18px',borderRadius:'12px',border:'none',background:'linear-gradient(135deg,#0ea5e9,#6366f1)',color:'white',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit',boxShadow:'0 4px 12px rgba(14,165,233,0.3)'}}>
          <Plus size={14}/> Add File
        </button>
      </div>

      {/* Filters */}
      <div style={{display:'flex',gap:'10px',marginBottom:'20px',flexWrap:'wrap'}}>
        <div style={{position:'relative',flex:1,minWidth:'200px'}}>
          <Search size={14} style={{position:'absolute',left:'12px',top:'50%',transform:'translateY(-50%)',color:'#94a3b8'}} />
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search files..."
            style={{...INP,paddingLeft:'34px'}} />
        </div>
        <select value={filterType} onChange={e=>setFilterType(e.target.value)} style={{...INP,width:'auto'}}>
          <option value="all">All Types</option>
          {FILE_TYPES.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <select value={filterDoctor} onChange={e=>setFilterDoctor(e.target.value)} style={{...INP,width:'auto'}}>
          <option value="all">All Doctors</option>
          {doctors.map((d:Doctor)=><option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>

      {/* Files grid */}
      {filtered.length===0 ? (
        <div style={{background:'white',borderRadius:'20px',border:'1px solid #f1f5f9',padding:'60px 24px',textAlign:'center'}}>
          <FolderOpen size={40} style={{color:'#e2e8f0',margin:'0 auto 12px',display:'block'}} />
          <p style={{fontWeight:700,color:'#94a3b8',fontSize:'15px',margin:'0 0 4px'}}>No files yet</p>
          <p style={{color:'#cbd5e1',fontSize:'13px',margin:'0 0 16px'}}>Upload lab reports, prescriptions, X-rays and more</p>
          <button onClick={()=>setShowModal(true)} style={{padding:'10px 20px',borderRadius:'10px',border:'none',background:'#0ea5e9',color:'white',fontWeight:700,cursor:'pointer',fontFamily:'inherit',fontSize:'13px'}}>
            Upload First File
          </button>
        </div>
      ) : (
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))',gap:'14px'}}>
          {filtered.map((file:PatientFile)=>{
            const ft = FILE_TYPES.find(t=>t.value===file.file_type)||FILE_TYPES[5];
            const doc = doctors.find((d:Doctor)=>d.id===file.doctor_id);
            return (
              <div key={file.id} style={{background:'white',borderRadius:'16px',border:'1px solid #f1f5f9',overflow:'hidden',boxShadow:'0 1px 4px rgba(0,0,0,0.04)',transition:'all 0.2s'}}
                onMouseEnter={e=>(e.currentTarget as HTMLElement).style.boxShadow='0 4px 16px rgba(0,0,0,0.08)'}
                onMouseLeave={e=>(e.currentTarget as HTMLElement).style.boxShadow='0 1px 4px rgba(0,0,0,0.04)'}>
                {/* Color bar */}
                <div style={{height:'4px',background:`linear-gradient(90deg,${ft.color},${ft.color}80)`}} />
                <div style={{padding:'16px'}}>
                  <div style={{display:'flex',alignItems:'flex-start',gap:'12px',marginBottom:'10px'}}>
                    <div style={{width:'40px',height:'40px',borderRadius:'10px',background:`${ft.color}12`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                      <ft.icon size={18} style={{color:ft.color}} />
                    </div>
                    <div style={{flex:1,minWidth:0}}>
                      <p style={{fontWeight:700,fontSize:'14px',color:'#0f172a',margin:'0 0 2px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{file.title}</p>
                      <span style={{display:'inline-block',padding:'2px 8px',borderRadius:'20px',fontSize:'10px',fontWeight:600,background:`${ft.color}12`,color:ft.color}}>{ft.label}</span>
                    </div>
                  </div>
                  {file.description && <p style={{fontSize:'12px',color:'#64748b',margin:'0 0 8px',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical',overflow:'hidden'}}>{file.description}</p>}
                  <div style={{display:'flex',alignItems:'center',gap:'8px',fontSize:'11px',color:'#94a3b8',marginBottom:'10px',flexWrap:'wrap'}}>
                    {file.file_date && <span style={{display:'flex',alignItems:'center',gap:'3px'}}><Clock size={10}/>{fmtDate(file.file_date)}</span>}
                    {doc && <span style={{display:'flex',alignItems:'center',gap:'3px'}}><Stethoscope size={10}/>{doc.name}</span>}
                    {file.file_name && <span style={{display:'flex',alignItems:'center',gap:'3px'}}><Paperclip size={10}/>{fmtBytes(file.file_size||0)}</span>}
                  </div>
                  {file.tags?.length>0 && (
                    <div style={{display:'flex',gap:'4px',flexWrap:'wrap',marginBottom:'10px'}}>
                      {file.tags.map((tag:string)=>(
                        <span key={tag} style={{padding:'2px 8px',borderRadius:'20px',fontSize:'10px',background:'#f1f5f9',color:'#64748b'}}>{tag}</span>
                      ))}
                    </div>
                  )}
                  <div style={{display:'flex',gap:'6px',borderTop:'1px solid #f8fafc',paddingTop:'10px'}}>
                    {file.storage_path && <>
                      <button onClick={()=>previewFileClick(file)} style={{flex:1,display:'flex',alignItems:'center',justifyContent:'center',gap:'5px',padding:'7px',borderRadius:'8px',border:'1px solid #e2e8f0',background:'white',color:'#64748b',fontSize:'12px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                        <Eye size={12}/> Preview
                      </button>
                      <button onClick={()=>downloadFile(file)} style={{flex:1,display:'flex',alignItems:'center',justifyContent:'center',gap:'5px',padding:'7px',borderRadius:'8px',border:'1px solid #e2e8f0',background:'white',color:'#64748b',fontSize:'12px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                        <Download size={12}/> Download
                      </button>
                    </>}
                    <button onClick={()=>deleteFile(file)} disabled={deleting===file.id} style={{padding:'7px 10px',borderRadius:'8px',border:'1px solid #fee2e2',background:'#fff5f5',color:'#ef4444',cursor:'pointer'}}>
                      {deleting===file.id ? <Loader2 size={12} style={{animation:'spin 0.8s linear infinite'}}/> : <Trash2 size={12}/>}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add file modal */}
      {showModal && <AddFileModal uid={uid} doctors={doctors} onClose={()=>setShowModal(false)} onSaved={(f:PatientFile)=>{ setFiles((p:PatientFile[])=>[f,...p]); setShowModal(false); toast.success('File saved!'); }} />}

      {/* Preview modal */}
      {preview && (
        <div style={{position:'fixed',inset:0,zIndex:50,background:'rgba(0,0,0,0.85)',display:'flex',alignItems:'center',justifyContent:'center',padding:'16px'}} onClick={()=>setPreview(null)}>
          <div style={{background:'white',borderRadius:'16px',overflow:'hidden',maxWidth:'900px',width:'100%',maxHeight:'90vh',display:'flex',flexDirection:'column'}} onClick={e=>e.stopPropagation()}>
            <div style={{padding:'12px 16px',borderBottom:'1px solid #e2e8f0',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
              <p style={{fontWeight:600,fontSize:'14px',color:'#0f172a',margin:0}}>{preview.name}</p>
              <button onClick={()=>setPreview(null)} style={{background:'none',border:'none',cursor:'pointer',color:'#94a3b8',padding:'4px'}}><X size={18}/></button>
            </div>
            <div style={{flex:1,overflow:'auto'}}>
              {preview.type.startsWith('image/') ? <img src={preview.url} alt="preview" style={{width:'100%',height:'auto'}} /> : preview.type==='application/pdf' ? <iframe src={preview.url} style={{width:'100%',height:'75vh',border:'none'}} /> : <div style={{padding:'40px',textAlign:'center',color:'#94a3b8'}}>Preview not available</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Add File Modal ───────────────────────────────────────────────────────────
function AddFileModal({ uid, doctors, onClose, onSaved }:any) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ title:'', description:'', file_type:'lab_report', file_date:'', doctor_id:'', tags:'' });
  const [file, setFile] = useState<File|null>(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(0);
  const set = (k:string,v:string) => setForm(p=>({...p,[k]:v}));

  const handleSubmit = async (e:React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { toast.error('Title required'); return; }
    setSaving(true);
    let storagePath:string|undefined, fileName:string|undefined, fileSize:number|undefined;

    if (file) {
      const path = `${uid}/${Date.now()}-${file.name}`;
      const { error } = await supabase.storage.from('patient-files').upload(path, file);
      if (error) { toast.error('Upload failed: '+error.message); setSaving(false); return; }
      storagePath=path; fileName=file.name; fileSize=file.size;
      setProgress(100);
    }

    const tags = form.tags.split(',').map(t=>t.trim()).filter(Boolean);
    const { data, error } = await supabase.from('patient_files').insert([{
      patient_id:uid, title:form.title, description:form.description||null,
      file_type:form.file_type, file_date:form.file_date||null,
      doctor_id:form.doctor_id||null, tags,
      file_name:fileName, file_size:fileSize, storage_path:storagePath,
    }]).select().single();

    setSaving(false);
    if (error) toast.error(error.message);
    else onSaved(data);
  };

  return (
    <Modal title="Add Medical File" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <FormGrid>
          <FormField label="Title *" colSpan={2}><input value={form.title} onChange={e=>set('title',e.target.value)} placeholder="e.g. Blood Test Results — March 2025" required style={INP} /></FormField>
          <FormField label="File Type"><select value={form.file_type} onChange={e=>set('file_type',e.target.value)} style={INP}>{FILE_TYPES.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></FormField>
          <FormField label="Date"><input type="date" value={form.file_date} onChange={e=>set('file_date',e.target.value)} style={INP} /></FormField>
          <FormField label="Doctor" colSpan={2}><select value={form.doctor_id} onChange={e=>set('doctor_id',e.target.value)} style={INP}><option value="">— No doctor —</option>{doctors.map((d:Doctor)=><option key={d.id} value={d.id}>{d.name}</option>)}</select></FormField>
          <FormField label="Description" colSpan={2}><textarea value={form.description} onChange={e=>set('description',e.target.value)} rows={3} placeholder="Notes about this file..." style={{...INP,resize:'none'}} /></FormField>
          <FormField label="Tags (comma separated)" colSpan={2}><input value={form.tags} onChange={e=>set('tags',e.target.value)} placeholder="blood test, annual, Dr. Smith" style={INP} /></FormField>
        </FormGrid>

        {/* File upload */}
        <div style={{marginTop:'16px'}}>
          <label style={{display:'block',fontSize:'11px',fontWeight:700,color:'#94a3b8',textTransform:'uppercase',letterSpacing:'0.07em',marginBottom:'8px'}}>Attach File</label>
          <div onClick={()=>fileRef.current?.click()} style={{border:'2px dashed #e2e8f0',borderRadius:'12px',padding:'24px',textAlign:'center',cursor:'pointer',transition:'all 0.2s',background:file?'rgba(14,165,233,0.03)':'transparent'}}
            onMouseEnter={e=>(e.currentTarget as HTMLElement).style.borderColor='#0ea5e9'}
            onMouseLeave={e=>(e.currentTarget as HTMLElement).style.borderColor='#e2e8f0'}>
            {file ? (
              <div style={{display:'flex',alignItems:'center',gap:'10px',justifyContent:'center'}}>
                <Paperclip size={16} style={{color:'#0ea5e9'}} />
                <p style={{fontWeight:600,fontSize:'13px',color:'#0f172a',margin:0}}>{file.name}</p>
                <p style={{fontSize:'12px',color:'#94a3b8',margin:0}}>{fmtBytes(file.size)}</p>
                <button type="button" onClick={e=>{e.stopPropagation();setFile(null);}} style={{background:'none',border:'none',cursor:'pointer',color:'#ef4444',padding:'2px'}}><X size={14}/></button>
              </div>
            ) : (
              <>
                <Upload size={24} style={{color:'#cbd5e1',margin:'0 auto 8px',display:'block'}} />
                <p style={{fontSize:'13px',color:'#94a3b8',margin:0}}>Click to upload · Images, PDFs, docs · Max 20MB</p>
              </>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*,.pdf,.doc,.docx" style={{display:'none'}} onChange={e=>setFile(e.target.files?.[0]||null)} />
        </div>

        {saving && progress>0 && (
          <div style={{marginTop:'12px'}}>
            <div style={{height:'4px',background:'#f1f5f9',borderRadius:'4px',overflow:'hidden'}}>
              <div style={{height:'100%',background:'linear-gradient(90deg,#0ea5e9,#6366f1)',borderRadius:'4px',width:`${progress}%`,transition:'width 0.3s'}} />
            </div>
          </div>
        )}

        <ModalActions onClose={onClose} saving={saving} label="Save File" />
      </form>
    </Modal>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// APPOINTMENTS VIEW
// ═════════════════════════════════════════════════════════════════════════════
function AppointmentsView({ uid, appointments, setAppointments, doctors, userEmail }:any) {
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState<'all'|'upcoming'|'completed'|'cancelled'>('upcoming');

  const filtered = appointments.filter((a:Appointment) => filter==='all' ? true : a.status===filter);

  const updateStatus = async (id:string, status:string) => {
    await supabase.from('patient_appointments').update({status}).eq('id',id);
    setAppointments((p:Appointment[])=>p.map(a=>a.id===id?{...a,status}:a));
    toast.success('Status updated');
  };

  const deleteAppt = async (id:string) => {
    if (!confirm('Delete this appointment?')) return;
    await supabase.from('patient_appointments').delete().eq('id',id);
    setAppointments((p:Appointment[])=>p.filter(a=>a.id!==id));
    toast.success('Appointment deleted');
  };

  const sendReminder = async (appt:Appointment) => {
    try {
      await supabase.functions.invoke('send-reminder',{
        body:{ email:userEmail, type:'appointment', title:`${appt.doctor_name||appt.appointment_type}`, date:fmtDateTime(appt.appointment_date), hospital:appt.hospital||'', notes:appt.reason||'' }
      });
      toast.success('Reminder sent to your email!');
    } catch { toast.error('Could not send reminder'); }
  };

  const statusColors:Record<string,string> = {
    upcoming:'rgba(14,165,233,0.1)',completed:'rgba(16,185,129,0.1)',cancelled:'rgba(239,68,68,0.1)',missed:'rgba(245,158,11,0.1)'
  };
  const statusTextColors:Record<string,string> = {
    upcoming:'#0369a1',completed:'#065f46',cancelled:'#991b1b',missed:'#92400e'
  };

  const upcoming = appointments.filter((a:Appointment)=>a.status==='upcoming' && isUpcoming(a.appointment_date)).length;
  const completed = appointments.filter((a:Appointment)=>a.status==='completed').length;

  return (
    <div style={{maxWidth:'800px',margin:'0 auto'}}>
      {/* Header */}
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'20px',gap:'12px',flexWrap:'wrap'}}>
        <div>
          <h2 style={{fontWeight:800,fontSize:'20px',color:'#0f172a',margin:'0 0 2px',letterSpacing:'-0.3px'}}>Appointments</h2>
          <p style={{color:'#94a3b8',fontSize:'13px',margin:0}}>{upcoming} upcoming · {completed} completed</p>
        </div>
        <button onClick={()=>setShowModal(true)}
          style={{display:'flex',alignItems:'center',gap:'7px',padding:'10px 18px',borderRadius:'12px',border:'none',background:'linear-gradient(135deg,#0ea5e9,#6366f1)',color:'white',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit',boxShadow:'0 4px 12px rgba(14,165,233,0.3)'}}>
          <Plus size={14}/> Add Appointment
        </button>
      </div>

      {/* Filter tabs */}
      <div style={{display:'flex',gap:'4px',padding:'4px',background:'white',borderRadius:'12px',border:'1px solid #e2e8f0',marginBottom:'20px',width:'fit-content'}}>
        {(['all','upcoming','completed','cancelled'] as const).map(f=>(
          <button key={f} onClick={()=>setFilter(f)}
            style={{padding:'7px 16px',borderRadius:'8px',border:'none',cursor:'pointer',fontSize:'12px',fontWeight:600,fontFamily:'inherit',background:filter===f?'#0ea5e9':'transparent',color:filter===f?'white':'#64748b',textTransform:'capitalize',transition:'all 0.15s'}}>
            {f}
          </button>
        ))}
      </div>

      {/* List */}
      {filtered.length===0 ? (
        <EmptyState icon={Calendar} title="No appointments" desc="Schedule your first appointment to get started" onAdd={()=>setShowModal(true)} addLabel="Add Appointment" />
      ) : (
        <div style={{display:'flex',flexDirection:'column',gap:'10px'}}>
          {filtered.map((a:Appointment)=>{
            const doc = doctors.find((d:Doctor)=>d.id===a.doctor_id);
            const isPast = new Date(a.appointment_date)<new Date();
            return (
              <div key={a.id} style={{background:'white',borderRadius:'16px',border:'1px solid #f1f5f9',padding:'16px 18px',display:'flex',alignItems:'flex-start',gap:'14px',boxShadow:'0 1px 4px rgba(0,0,0,0.03)'}}>
                {/* Date badge */}
                <div style={{width:'48px',textAlign:'center',flexShrink:0}}>
                  <div style={{background:'linear-gradient(135deg,#0ea5e9,#6366f1)',borderRadius:'10px',padding:'6px 4px'}}>
                    <p style={{fontSize:'18px',fontWeight:800,color:'white',margin:0,lineHeight:1}}>{new Date(a.appointment_date).getDate()}</p>
                    <p style={{fontSize:'9px',color:'rgba(255,255,255,0.8)',margin:0,textTransform:'uppercase',letterSpacing:'0.05em'}}>{new Date(a.appointment_date).toLocaleDateString('en-US',{month:'short'})}</p>
                  </div>
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:'8px',marginBottom:'4px',flexWrap:'wrap'}}>
                    <div>
                      <p style={{fontWeight:700,fontSize:'15px',color:'#0f172a',margin:'0 0 2px'}}>{a.doctor_name||'Doctor TBD'}</p>
                      {a.hospital && <p style={{fontSize:'12px',color:'#64748b',margin:0,display:'flex',alignItems:'center',gap:'4px'}}><Building2 size={10}/>{a.hospital}</p>}
                    </div>
                    <div style={{display:'flex',alignItems:'center',gap:'6px',flexShrink:0}}>
                      <span style={{padding:'3px 10px',borderRadius:'20px',fontSize:'11px',fontWeight:600,background:statusColors[a.status]||'#f1f5f9',color:statusTextColors[a.status]||'#64748b'}}>{a.status}</span>
                    </div>
                  </div>
                  <div style={{display:'flex',alignItems:'center',gap:'12px',flexWrap:'wrap',marginBottom:'6px'}}>
                    <span style={{fontSize:'12px',color:'#94a3b8',display:'flex',alignItems:'center',gap:'4px'}}><Clock size={11}/>{fmtDateTime(a.appointment_date)}</span>
                    <span style={{fontSize:'12px',color:'#94a3b8',padding:'2px 8px',borderRadius:'20px',background:'#f8fafc'}}>{a.appointment_type}</span>
                    {doc && <span style={{fontSize:'12px',color:'#94a3b8',display:'flex',alignItems:'center',gap:'4px'}}><Stethoscope size={11}/>{doc.specialization||doc.name}</span>}
                  </div>
                  {a.reason && <p style={{fontSize:'12px',color:'#64748b',margin:0,marginBottom:'8px'}}>{a.reason}</p>}
                  <div style={{display:'flex',gap:'6px',flexWrap:'wrap'}}>
                    {a.status==='upcoming' && <>
                      <button onClick={()=>updateStatus(a.id,'completed')} style={{display:'flex',alignItems:'center',gap:'4px',padding:'5px 10px',borderRadius:'7px',border:'1px solid rgba(16,185,129,0.2)',background:'rgba(16,185,129,0.06)',color:'#059669',fontSize:'11px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                        <CheckCircle size={11}/> Mark Done
                      </button>
                      <button onClick={()=>sendReminder(a)} style={{display:'flex',alignItems:'center',gap:'4px',padding:'5px 10px',borderRadius:'7px',border:'1px solid rgba(14,165,233,0.2)',background:'rgba(14,165,233,0.06)',color:'#0369a1',fontSize:'11px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                        <Bell size={11}/> Email Reminder
                      </button>
                      <button onClick={()=>updateStatus(a.id,'cancelled')} style={{display:'flex',alignItems:'center',gap:'4px',padding:'5px 10px',borderRadius:'7px',border:'1px solid rgba(239,68,68,0.15)',background:'rgba(239,68,68,0.05)',color:'#dc2626',fontSize:'11px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                        <XCircle size={11}/> Cancel
                      </button>
                    </>}
                    <button onClick={()=>deleteAppt(a.id)} style={{display:'flex',alignItems:'center',gap:'4px',padding:'5px 10px',borderRadius:'7px',border:'1px solid #fee2e2',background:'#fff5f5',color:'#ef4444',fontSize:'11px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                      <Trash2 size={11}/> Delete
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && <AddAppointmentModal uid={uid} doctors={doctors} userEmail={userEmail} onClose={()=>setShowModal(false)} onSaved={(a:Appointment)=>{ setAppointments((p:Appointment[])=>[...p,a]); setShowModal(false); toast.success('Appointment added!'); }} />}
    </div>
  );
}

function AddAppointmentModal({ uid, doctors, userEmail, onClose, onSaved }:any) {
  const [form, setForm] = useState({ doctor_id:'', doctor_name:'', hospital:'', appointment_date:'', appointment_type:'consultation', reason:'', notes:'' });
  const [saving, setSaving] = useState(false);
  const [sendEmail, setSendEmail] = useState(true);
  const set = (k:string,v:string) => setForm(p=>({...p,[k]:v}));

  const handleDocChange = (id:string) => {
    const doc = doctors.find((d:Doctor)=>d.id===id);
    setForm(p=>({...p, doctor_id:id, doctor_name:doc?doc.name:'', hospital:doc?doc.hospital||'':''}));
  };

  const handleSubmit = async (e:React.FormEvent) => {
    e.preventDefault();
    if (!form.appointment_date) { toast.error('Date is required'); return; }
    setSaving(true);
    const { data, error } = await supabase.from('patient_appointments').insert([{
      patient_id:uid, ...form, doctor_id:form.doctor_id||null, status:'upcoming',
    }]).select().single();
    if (error) { toast.error(error.message); setSaving(false); return; }
    if (sendEmail && userEmail) {
      await supabase.functions.invoke('send-reminder',{
        body:{ email:userEmail, type:'appointment', title:`${form.doctor_name||form.appointment_type}`, date:fmtDateTime(form.appointment_date), hospital:form.hospital, notes:form.reason }
      }).catch(()=>{});
      toast.info('Reminder email sent!');
    }
    setSaving(false);
    onSaved(data);
  };

  return (
    <Modal title="Add Appointment" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <FormGrid>
          <FormField label="Doctor" colSpan={2}>
            <select value={form.doctor_id} onChange={e=>handleDocChange(e.target.value)} style={INP}>
              <option value="">— Select doctor or enter manually —</option>
              {doctors.map((d:Doctor)=><option key={d.id} value={d.id}>{d.name}{d.specialization?` (${d.specialization})`:''}</option>)}
            </select>
          </FormField>
          {!form.doctor_id && <FormField label="Doctor Name" colSpan={2}><input value={form.doctor_name} onChange={e=>set('doctor_name',e.target.value)} placeholder="Dr. Smith" style={INP} /></FormField>}
          <FormField label="Hospital / Clinic"><input value={form.hospital} onChange={e=>set('hospital',e.target.value)} placeholder="City Hospital" style={INP} /></FormField>
          <FormField label="Type"><select value={form.appointment_type} onChange={e=>set('appointment_type',e.target.value)} style={INP}>{APPT_TYPES.map(t=><option key={t}>{t}</option>)}</select></FormField>
          <FormField label="Date & Time *" colSpan={2}><input type="datetime-local" value={form.appointment_date} onChange={e=>set('appointment_date',e.target.value)} required style={INP} /></FormField>
          <FormField label="Reason / Purpose" colSpan={2}><input value={form.reason} onChange={e=>set('reason',e.target.value)} placeholder="Follow-up for blood pressure" style={INP} /></FormField>
          <FormField label="Notes" colSpan={2}><textarea value={form.notes} onChange={e=>set('notes',e.target.value)} rows={2} placeholder="Additional notes..." style={{...INP,resize:'none'}} /></FormField>
        </FormGrid>
        <label style={{display:'flex',alignItems:'center',gap:'8px',padding:'12px',borderRadius:'10px',background:'rgba(14,165,233,0.05)',border:'1px solid rgba(14,165,233,0.1)',cursor:'pointer',marginTop:'12px'}}>
          <input type="checkbox" checked={sendEmail} onChange={e=>setSendEmail(e.target.checked)} />
          <Bell size={13} style={{color:'#0ea5e9'}} />
          <span style={{fontSize:'13px',color:'#0369a1',fontWeight:500}}>Send me an email reminder</span>
        </label>
        <ModalActions onClose={onClose} saving={saving} label="Save Appointment" />
      </form>
    </Modal>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// MEDICATIONS VIEW
// ═════════════════════════════════════════════════════════════════════════════
function MedicationsView({ uid, medications, setMedications, doctors, userEmail }:any) {
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState<'active'|'all'|'inactive'>('active');

  const filtered = medications.filter((m:Medication)=>
    filter==='all' ? true : filter==='active' ? m.is_active : !m.is_active
  );

  const toggleActive = async (id:string, val:boolean) => {
    await supabase.from('medications').update({is_active:val}).eq('id',id);
    setMedications((p:Medication[])=>p.map(m=>m.id===id?{...m,is_active:val}:m));
  };

  const deleteMed = async (id:string) => {
    if (!confirm('Delete this medication?')) return;
    await supabase.from('medications').delete().eq('id',id);
    setMedications((p:Medication[])=>p.filter(m=>m.id!==id));
    toast.success('Medication removed');
  };

  const sendReminder = async (med:Medication) => {
    try {
      await supabase.functions.invoke('send-reminder',{
        body:{ email:userEmail, type:'medication', title:med.name, dosage:med.dosage, frequency:med.frequency, instructions:med.instructions }
      });
      toast.success('Medication reminder sent!');
    } catch { toast.error('Could not send reminder'); }
  };

  const active = medications.filter((m:Medication)=>m.is_active).length;

  return (
    <div style={{maxWidth:'800px',margin:'0 auto'}}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'20px',gap:'12px',flexWrap:'wrap'}}>
        <div>
          <h2 style={{fontWeight:800,fontSize:'20px',color:'#0f172a',margin:'0 0 2px',letterSpacing:'-0.3px'}}>Medications</h2>
          <p style={{color:'#94a3b8',fontSize:'13px',margin:0}}>{active} active · {medications.length-active} inactive</p>
        </div>
        <button onClick={()=>setShowModal(true)}
          style={{display:'flex',alignItems:'center',gap:'7px',padding:'10px 18px',borderRadius:'12px',border:'none',background:'linear-gradient(135deg,#10b981,#059669)',color:'white',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit',boxShadow:'0 4px 12px rgba(16,185,129,0.3)'}}>
          <Plus size={14}/> Add Medication
        </button>
      </div>

      {/* Filter */}
      <div style={{display:'flex',gap:'4px',padding:'4px',background:'white',borderRadius:'12px',border:'1px solid #e2e8f0',marginBottom:'20px',width:'fit-content'}}>
        {(['active','all','inactive'] as const).map(f=>(
          <button key={f} onClick={()=>setFilter(f)}
            style={{padding:'7px 16px',borderRadius:'8px',border:'none',cursor:'pointer',fontSize:'12px',fontWeight:600,fontFamily:'inherit',background:filter===f?'#10b981':'transparent',color:filter===f?'white':'#64748b',textTransform:'capitalize',transition:'all 0.15s'}}>
            {f}
          </button>
        ))}
      </div>

      {filtered.length===0 ? (
        <EmptyState icon={Pill} title="No medications" desc="Add your current medications and set reminders" onAdd={()=>setShowModal(true)} addLabel="Add Medication" />
      ) : (
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(300px,1fr))',gap:'12px'}}>
          {filtered.map((m:Medication)=>{
            const doc = doctors.find((d:Doctor)=>d.id===m.doctor_id);
            return (
              <div key={m.id} style={{background:'white',borderRadius:'16px',border:`1px solid ${m.is_active?'rgba(16,185,129,0.15)':'#f1f5f9'}`,padding:'16px',boxShadow:'0 1px 4px rgba(0,0,0,0.03)'}}>
                <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:'10px',gap:'8px'}}>
                  <div style={{display:'flex',alignItems:'center',gap:'10px'}}>
                    <div style={{width:'40px',height:'40px',borderRadius:'10px',background:m.is_active?'rgba(16,185,129,0.1)':'rgba(100,116,139,0.08)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                      <Pill size={18} style={{color:m.is_active?'#10b981':'#94a3b8'}} />
                    </div>
                    <div>
                      <p style={{fontWeight:700,fontSize:'15px',color:'#0f172a',margin:'0 0 2px'}}>{m.name}</p>
                      {m.dosage && <p style={{fontSize:'12px',color:'#64748b',margin:0}}>{m.dosage}</p>}
                    </div>
                  </div>
                  <button onClick={()=>toggleActive(m.id,!m.is_active)}
                    style={{flexShrink:0,padding:'4px 10px',borderRadius:'20px',border:'none',cursor:'pointer',fontSize:'11px',fontWeight:700,background:m.is_active?'rgba(16,185,129,0.12)':'rgba(100,116,139,0.08)',color:m.is_active?'#059669':'#94a3b8',fontFamily:'inherit'}}>
                    {m.is_active?'Active':'Inactive'}
                  </button>
                </div>

                <div style={{display:'flex',flexWrap:'wrap',gap:'6px',marginBottom:'10px'}}>
                  {m.frequency && <span style={{padding:'3px 8px',borderRadius:'20px',fontSize:'11px',background:'rgba(14,165,233,0.08)',color:'#0369a1',fontWeight:500}}>{m.frequency}</span>}
                  {m.start_date && <span style={{padding:'3px 8px',borderRadius:'20px',fontSize:'11px',background:'#f8fafc',color:'#64748b'}}>From {fmtDate(m.start_date)}</span>}
                  {m.end_date && <span style={{padding:'3px 8px',borderRadius:'20px',fontSize:'11px',background:'#f8fafc',color:'#64748b'}}>Until {fmtDate(m.end_date)}</span>}
                  {doc && <span style={{padding:'3px 8px',borderRadius:'20px',fontSize:'11px',background:'#f8fafc',color:'#64748b',display:'flex',alignItems:'center',gap:'3px'}}><Stethoscope size={9}/>{doc.name}</span>}
                </div>

                {m.instructions && <p style={{fontSize:'12px',color:'#64748b',margin:'0 0 10px',padding:'8px',borderRadius:'8px',background:'#f8fafc'}}>{m.instructions}</p>}

                <div style={{display:'flex',gap:'6px',borderTop:'1px solid #f8fafc',paddingTop:'10px'}}>
                  <button onClick={()=>sendReminder(m)} style={{flex:1,display:'flex',alignItems:'center',justifyContent:'center',gap:'4px',padding:'7px',borderRadius:'8px',border:'1px solid rgba(14,165,233,0.2)',background:'rgba(14,165,233,0.05)',color:'#0369a1',fontSize:'11px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                    <Bell size={11}/> Remind Me
                  </button>
                  <button onClick={()=>deleteMed(m.id)} style={{padding:'7px 10px',borderRadius:'8px',border:'1px solid #fee2e2',background:'#fff5f5',color:'#ef4444',cursor:'pointer'}}>
                    <Trash2 size={12}/>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && <AddMedicationModal uid={uid} doctors={doctors} userEmail={userEmail} onClose={()=>setShowModal(false)} onSaved={(m:Medication)=>{ setMedications((p:Medication[])=>[m,...p]); setShowModal(false); toast.success('Medication added!'); }} />}
    </div>
  );
}

function AddMedicationModal({ uid, doctors, userEmail, onClose, onSaved }:any) {
  const [form, setForm] = useState({ name:'', dosage:'', frequency:'', start_date:'', end_date:'', instructions:'', doctor_id:'' });
  const [saving, setSaving] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const set = (k:string,v:string) => setForm(p=>({...p,[k]:v}));

  const handleSubmit = async (e:React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Name required'); return; }
    setSaving(true);
    const { data, error } = await supabase.from('medications').insert([{
      patient_id:uid, ...form, doctor_id:form.doctor_id||null, is_active:true, reminder_times:[],
      start_date:form.start_date||null, end_date:form.end_date||null,
    }]).select().single();
    if (error) { toast.error(error.message); setSaving(false); return; }
    if (sendEmail && userEmail) {
      await supabase.functions.invoke('send-reminder',{
        body:{ email:userEmail, type:'medication', title:form.name, dosage:form.dosage, frequency:form.frequency, instructions:form.instructions }
      }).catch(()=>{});
    }
    setSaving(false);
    onSaved(data);
  };

  return (
    <Modal title="Add Medication" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <FormGrid>
          <FormField label="Medication Name *" colSpan={2}><input value={form.name} onChange={e=>set('name',e.target.value)} placeholder="e.g. Metformin 500mg" required style={INP} /></FormField>
          <FormField label="Dosage"><input value={form.dosage} onChange={e=>set('dosage',e.target.value)} placeholder="500mg" style={INP} /></FormField>
          <FormField label="Frequency"><select value={form.frequency} onChange={e=>set('frequency',e.target.value)} style={INP}><option value="">Select...</option>{FREQ_OPTIONS.map(f=><option key={f}>{f}</option>)}</select></FormField>
          <FormField label="Start Date"><input type="date" value={form.start_date} onChange={e=>set('start_date',e.target.value)} style={INP} /></FormField>
          <FormField label="End Date"><input type="date" value={form.end_date} onChange={e=>set('end_date',e.target.value)} style={INP} /></FormField>
          <FormField label="Prescribed By" colSpan={2}><select value={form.doctor_id} onChange={e=>set('doctor_id',e.target.value)} style={INP}><option value="">— Select doctor —</option>{doctors.map((d:Doctor)=><option key={d.id} value={d.id}>{d.name}</option>)}</select></FormField>
          <FormField label="Instructions / Notes" colSpan={2}><textarea value={form.instructions} onChange={e=>set('instructions',e.target.value)} rows={3} placeholder="Take after meals, avoid alcohol..." style={{...INP,resize:'none'}} /></FormField>
        </FormGrid>
        <label style={{display:'flex',alignItems:'center',gap:'8px',padding:'12px',borderRadius:'10px',background:'rgba(16,185,129,0.05)',border:'1px solid rgba(16,185,129,0.1)',cursor:'pointer',marginTop:'12px'}}>
          <input type="checkbox" checked={sendEmail} onChange={e=>setSendEmail(e.target.checked)} />
          <Bell size={13} style={{color:'#10b981'}} />
          <span style={{fontSize:'13px',color:'#065f46',fontWeight:500}}>Send me medication details by email</span>
        </label>
        <ModalActions onClose={onClose} saving={saving} label="Add Medication" color="#10b981" />
      </form>
    </Modal>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// DOCTORS VIEW
// ═════════════════════════════════════════════════════════════════════════════
function DoctorsView({ uid, doctors, setDoctors }:any) {
  const [showModal, setShowModal] = useState(false);

  const deleteDoctor = async (id:string) => {
    if (!confirm('Remove this doctor?')) return;
    await supabase.from('doctor_contacts').delete().eq('id',id);
    setDoctors((p:Doctor[])=>p.filter(d=>d.id!==id));
    toast.success('Doctor removed');
  };

  return (
    <div style={{maxWidth:'800px',margin:'0 auto'}}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:'20px',gap:'12px'}}>
        <div>
          <h2 style={{fontWeight:800,fontSize:'20px',color:'#0f172a',margin:'0 0 2px',letterSpacing:'-0.3px'}}>My Doctors</h2>
          <p style={{color:'#94a3b8',fontSize:'13px',margin:0}}>{doctors.length} doctors saved</p>
        </div>
        <button onClick={()=>setShowModal(true)}
          style={{display:'flex',alignItems:'center',gap:'7px',padding:'10px 18px',borderRadius:'12px',border:'none',background:'linear-gradient(135deg,#f59e0b,#d97706)',color:'white',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit',boxShadow:'0 4px 12px rgba(245,158,11,0.3)'}}>
          <Plus size={14}/> Add Doctor
        </button>
      </div>

      {doctors.length===0 ? (
        <EmptyState icon={Stethoscope} title="No doctors added" desc="Add your doctors to link appointments, files and medications" onAdd={()=>setShowModal(true)} addLabel="Add Doctor" />
      ) : (
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))',gap:'14px'}}>
          {doctors.map((doc:Doctor)=>(
            <div key={doc.id} style={{background:'white',borderRadius:'18px',border:'1px solid #f1f5f9',overflow:'hidden',boxShadow:'0 1px 4px rgba(0,0,0,0.03)'}}>
              <div style={{height:'5px',background:doc.color||'#0ea5e9'}} />
              <div style={{padding:'18px'}}>
                <div style={{display:'flex',alignItems:'flex-start',gap:'12px',marginBottom:'12px'}}>
                  <div style={{width:'46px',height:'46px',borderRadius:'14px',display:'flex',alignItems:'center',justifyContent:'center',fontSize:'18px',fontWeight:800,color:'white',flexShrink:0,background:doc.color||'#0ea5e9'}}>
                    {doc.name.charAt(0)}
                  </div>
                  <div style={{flex:1,minWidth:0}}>
                    <p style={{fontWeight:800,fontSize:'15px',color:'#0f172a',margin:'0 0 2px'}}>{doc.name}</p>
                    {doc.specialization && <p style={{fontSize:'12px',color:'#64748b',margin:'0 0 2px'}}>{doc.specialization}</p>}
                    {doc.hospital && <p style={{fontSize:'11px',color:'#94a3b8',margin:0,display:'flex',alignItems:'center',gap:'3px'}}><Building2 size={9}/>{doc.hospital}</p>}
                  </div>
                </div>
                <div style={{display:'flex',flexDirection:'column',gap:'5px',marginBottom:'12px'}}>
                  {doc.phone && <p style={{fontSize:'12px',color:'#64748b',margin:0,display:'flex',alignItems:'center',gap:'6px'}}><Phone size={11} style={{color:doc.color||'#0ea5e9',flexShrink:0}}/>{doc.phone}</p>}
                  {doc.email && <p style={{fontSize:'12px',color:'#64748b',margin:0,display:'flex',alignItems:'center',gap:'6px'}}><Mail size={11} style={{color:doc.color||'#0ea5e9',flexShrink:0}}/>{doc.email}</p>}
                  {doc.address && <p style={{fontSize:'12px',color:'#64748b',margin:0,display:'flex',alignItems:'center',gap:'6px'}}><MapPin size={11} style={{color:doc.color||'#0ea5e9',flexShrink:0}}/>{doc.address}</p>}
                </div>
                {doc.notes && <p style={{fontSize:'12px',color:'#94a3b8',margin:'0 0 12px',padding:'8px',background:'#f8fafc',borderRadius:'8px'}}>{doc.notes}</p>}
                <button onClick={()=>deleteDoctor(doc.id)} style={{width:'100%',display:'flex',alignItems:'center',justifyContent:'center',gap:'5px',padding:'8px',borderRadius:'8px',border:'1px solid #fee2e2',background:'#fff5f5',color:'#ef4444',fontSize:'12px',fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                  <Trash2 size={12}/> Remove Doctor
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && <AddDoctorModal uid={uid} onClose={()=>setShowModal(false)} onSaved={(d:Doctor)=>{ setDoctors((p:Doctor[])=>[...p,d]); setShowModal(false); toast.success('Doctor added!'); }} />}
    </div>
  );
}

function AddDoctorModal({ uid, onClose, onSaved }:any) {
  const [form, setForm] = useState({ name:'', specialization:'', hospital:'', phone:'', email:'', address:'', notes:'', color:DOC_COLORS[0] });
  const [saving, setSaving] = useState(false);
  const set = (k:string,v:string) => setForm(p=>({...p,[k]:v}));

  const handleSubmit = async (e:React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Name required'); return; }
    setSaving(true);
    const { data, error } = await supabase.from('doctor_contacts').insert([{ patient_id:uid, ...form }]).select().single();
    setSaving(false);
    if (error) toast.error(error.message);
    else onSaved(data);
  };

  return (
    <Modal title="Add Doctor" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        {/* Color picker */}
        <div style={{marginBottom:'16px'}}>
          <label style={{display:'block',fontSize:'11px',fontWeight:700,color:'#94a3b8',textTransform:'uppercase',letterSpacing:'0.07em',marginBottom:'8px'}}>Color</label>
          <div style={{display:'flex',gap:'8px'}}>
            {DOC_COLORS.map(c=>(
              <button key={c} type="button" onClick={()=>set('color',c)}
                style={{width:'28px',height:'28px',borderRadius:'8px',background:c,border:form.color===c?`3px solid ${c}`:'3px solid transparent',outline:form.color===c?`2px solid white`:'none',cursor:'pointer',transition:'all 0.15s',boxShadow:form.color===c?`0 0 0 2px ${c}`:'none'}} />
            ))}
          </div>
        </div>
        <FormGrid>
          <FormField label="Doctor Name *" colSpan={2}><input value={form.name} onChange={e=>set('name',e.target.value)} placeholder="Dr. Sarah Johnson" required style={INP} /></FormField>
          <FormField label="Specialization"><input value={form.specialization} onChange={e=>set('specialization',e.target.value)} placeholder="Cardiology" style={INP} /></FormField>
          <FormField label="Hospital / Clinic"><input value={form.hospital} onChange={e=>set('hospital',e.target.value)} placeholder="City Medical Center" style={INP} /></FormField>
          <FormField label="Phone"><input value={form.phone} onChange={e=>set('phone',e.target.value)} placeholder="+1 234 567 8900" style={INP} /></FormField>
          <FormField label="Email"><input type="email" value={form.email} onChange={e=>set('email',e.target.value)} placeholder="doctor@hospital.com" style={INP} /></FormField>
          <FormField label="Address" colSpan={2}><input value={form.address} onChange={e=>set('address',e.target.value)} placeholder="123 Medical Drive" style={INP} /></FormField>
          <FormField label="Notes" colSpan={2}><textarea value={form.notes} onChange={e=>set('notes',e.target.value)} rows={2} placeholder="Any notes about this doctor..." style={{...INP,resize:'none'}} /></FormField>
        </FormGrid>
        <ModalActions onClose={onClose} saving={saving} label="Add Doctor" color="#f59e0b" />
      </form>
    </Modal>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SHARED UI COMPONENTS
// ═════════════════════════════════════════════════════════════════════════════
function Modal({ title, onClose, children }:any) {
  return (
    <div style={{position:'fixed',inset:0,zIndex:50,background:'rgba(15,23,42,0.6)',backdropFilter:'blur(4px)',display:'flex',alignItems:'center',justifyContent:'center',padding:'16px'}} onClick={onClose}>
      <div style={{background:'white',borderRadius:'20px',width:'100%',maxWidth:'560px',maxHeight:'90vh',overflowY:'auto',boxShadow:'0 24px 48px rgba(0,0,0,0.2)'}} onClick={e=>e.stopPropagation()}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'20px 24px',borderBottom:'1px solid #f1f5f9',position:'sticky',top:0,background:'white',zIndex:1}}>
          <p style={{fontWeight:800,fontSize:'16px',color:'#0f172a',margin:0,letterSpacing:'-0.3px'}}>{title}</p>
          <button onClick={onClose} style={{background:'none',border:'none',cursor:'pointer',color:'#94a3b8',padding:'4px',borderRadius:'8px',display:'flex'}}>
            <X size={18}/>
          </button>
        </div>
        <div style={{padding:'20px 24px'}}>{children}</div>
      </div>
    </div>
  );
}

function FormGrid({ children }:any) {
  return <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:'12px'}}>{children}</div>;
}

function FormField({ label, children, colSpan=1 }:any) {
  return (
    <div style={{gridColumn:`span ${colSpan}`}}>
      <label style={{display:'block',fontSize:'11px',fontWeight:700,color:'#94a3b8',textTransform:'uppercase',letterSpacing:'0.07em',marginBottom:'7px'}}>{label}</label>
      {children}
    </div>
  );
}

function ModalActions({ onClose, saving, label, color='#0ea5e9' }:any) {
  return (
    <div style={{display:'flex',gap:'10px',marginTop:'20px'}}>
      <button type="button" onClick={onClose} style={{flex:1,padding:'11px',borderRadius:'10px',border:'1px solid #e2e8f0',background:'white',color:'#64748b',fontSize:'13px',fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>Cancel</button>
      <button type="submit" disabled={saving} style={{flex:1,padding:'11px',borderRadius:'10px',border:'none',background:`linear-gradient(135deg,${color},${color}cc)`,color:'white',fontSize:'13px',fontWeight:700,cursor:saving?'not-allowed':'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',justifyContent:'center',gap:'6px',opacity:saving?0.7:1}}>
        {saving ? <><Loader2 size={13} style={{animation:'spin 0.8s linear infinite'}}/>Saving...</> : label}
      </button>
    </div>
  );
}

function EmptyState({ icon:Icon, title, desc, onAdd, addLabel }:any) {
  return (
    <div style={{background:'white',borderRadius:'20px',border:'1px solid #f1f5f9',padding:'60px 24px',textAlign:'center'}}>
      <Icon size={40} style={{color:'#e2e8f0',margin:'0 auto 12px',display:'block'}} />
      <p style={{fontWeight:700,color:'#94a3b8',fontSize:'15px',margin:'0 0 4px'}}>{title}</p>
      <p style={{color:'#cbd5e1',fontSize:'13px',margin:'0 0 16px'}}>{desc}</p>
      <button onClick={onAdd} style={{padding:'10px 20px',borderRadius:'10px',border:'none',background:'#0ea5e9',color:'white',fontWeight:700,cursor:'pointer',fontFamily:'inherit',fontSize:'13px'}}>{addLabel}</button>
    </div>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// MY MEDICAL RECORD — shows doctor-managed data linked via user_id
// ═════════════════════════════════════════════════════════════════════════════
function MyMedicalRecord({ linkedPatient, doctorAppts, doctorVitals, doctorRecords, doctorFiles, loading, patientUID }:any) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [tab, setTab] = useState<'appointments'|'vitals'|'records'|'files'>('appointments');

  const card:React.CSSProperties = {
    background: isDark ? '#1c2333' : '#ffffff',
    border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : '#e5e7eb'}`,
    borderRadius: 18, padding: 24,
    boxShadow: isDark ? 'none' : '0 1px 4px rgba(0,0,0,0.04)',
  };

  const tabs = [
    { id:'appointments', label:'Appointments', icon:Calendar },
    { id:'vitals',       label:'Vitals',       icon:Activity },
    { id:'records',      label:'Records',      icon:FileText },
    { id:'files',        label:'Files',        icon:FolderOpen },
  ];

  const statusColor = (s:string) =>
    s==='completed'?'#10b981':s==='cancelled'?'#ef4444':'#f59e0b';

  const ecColor = (t:string) => ({
    consultation:'#3b82f6',lab_report:'#14b8a6',xray:'#a78bfa',
    prescription:'#4ade80',surgery:'#f87171',vitals:'#fbbf24',other:'#64748b',
  }[t]||'#64748b');

  const ftColor = (t:string) => ({
    lab_report:'#0ea5e9',xray:'#8b5cf6',prescription:'#10b981',
    discharge:'#f59e0b',scan:'#ec4899',other:'#64748b',
  }[t]||'#64748b');

  const ftEmoji = (t:string) => ({
    lab_report:'🧪',xray:'🩻',prescription:'💊',discharge:'📋',scan:'🔬',other:'📄',
  }[t]||'📄');

  if (loading) return (
    <div style={{display:'flex',alignItems:'center',justifyContent:'center',padding:'80px 0'}}>
      <Loader2 size={28} style={{animation:'spin 0.8s linear infinite',color:'#0ea5e9'}}/>
    </div>
  );

  if (!linkedPatient) return (
    <div style={{maxWidth:640,margin:'0 auto'}}>
      <div style={{...card,textAlign:'center',padding:'52px 32px'}}>
        <div style={{width:68,height:68,borderRadius:'50%',background:'rgba(14,165,233,0.1)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 18px'}}>
          <User size={28} style={{color:'#0ea5e9'}}/>
        </div>
        <h2 style={{fontWeight:800,fontSize:18,color:isDark?'#f1f5f9':'#0f172a',margin:'0 0 8px'}}>Not Linked to a Doctor Yet</h2>
        <p style={{color:isDark?'#64748b':'#94a3b8',fontSize:14,lineHeight:1.6,margin:'0 0 24px',maxWidth:400,marginLeft:'auto',marginRight:'auto'}}>
          Your medical record will appear here once your doctor links your account in their system.
          <br/><strong style={{color:isDark?'#e2e8f0':'#374151'}}>Share your Linking ID with your doctor:</strong>
        </p>
        <div style={{display:'inline-flex',alignItems:'center',gap:12,padding:'14px 24px',borderRadius:14,background:isDark?'rgba(14,165,233,0.1)':'rgba(14,165,233,0.06)',border:'1px solid rgba(14,165,233,0.2)'}}>
          <span style={{fontSize:13,color:isDark?'#64748b':'#94a3b8',fontWeight:600}}>Your ID:</span>
          <span style={{fontFamily:'monospace',fontWeight:800,fontSize:20,color:'#0ea5e9',letterSpacing:3,userSelect:'all'}}>{patientUID||'Loading…'}</span>
        </div>
        <p style={{fontSize:11,color:isDark?'#475569':'#94a3b8',marginTop:14}}>
          The doctor enters this ID in their portal under "Link Patient Account" when registering you.
        </p>
      </div>
    </div>
  );

  return (
    <div style={{maxWidth:960,margin:'0 auto',paddingBottom:40}}>

      {/* Header */}
      <div style={{background:'linear-gradient(135deg,#0c1220 0%,#0f2744 60%,#0a3d2e 100%)',borderRadius:22,padding:'24px 28px',marginBottom:20,position:'relative',overflow:'hidden'}}>
        <div style={{position:'absolute',top:-30,right:-30,width:180,height:180,borderRadius:'50%',background:'rgba(14,165,233,0.07)'}}/>
        <div style={{position:'absolute',bottom:-20,right:100,width:120,height:120,borderRadius:'50%',background:'rgba(99,102,241,0.07)'}}/>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:16,flexWrap:'wrap',position:'relative'}}>
          <div>
            <p style={{color:'rgba(255,255,255,0.4)',fontSize:11,fontWeight:600,textTransform:'uppercase',letterSpacing:'0.1em',margin:'0 0 4px'}}>Your Medical Record</p>
            <h2 style={{fontFamily:"'Instrument Serif',serif",fontSize:24,color:'white',margin:'0 0 6px',fontStyle:'italic'}}>{linkedPatient.full_name}</h2>
            <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'center'}}>
              <span style={{fontFamily:'monospace',fontSize:12,color:'#14b8a6',fontWeight:700}}>📋 {linkedPatient.patient_code}</span>
              {linkedPatient.linking_id&&<span style={{fontFamily:'monospace',fontSize:12,color:'#fbbf24',fontWeight:700}}>🔗 {linkedPatient.linking_id}</span>}
              <span style={{padding:'2px 10px',borderRadius:20,fontSize:11,fontWeight:600,
                background:linkedPatient.status==='active'?'rgba(74,222,128,0.15)':linkedPatient.status==='critical'?'rgba(248,113,113,0.15)':'rgba(100,116,139,0.15)',
                color:linkedPatient.status==='active'?'#4ade80':linkedPatient.status==='critical'?'#f87171':'#94a3b8'}}>
                {linkedPatient.status}
              </span>
            </div>
          </div>
          <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:8,textAlign:'center'}}>
            {[
              {val:doctorAppts.length,lbl:'Appts',c:'#60a5fa'},
              {val:doctorVitals.length,lbl:'Vitals',c:'#4ade80'},
              {val:doctorRecords.length,lbl:'Records',c:'#a78bfa'},
              {val:doctorFiles.length,lbl:'Files',c:'#14b8a6'},
            ].map(s=>(
              <div key={s.lbl} style={{background:'rgba(255,255,255,0.07)',borderRadius:10,padding:'10px 8px',border:'1px solid rgba(255,255,255,0.09)'}}>
                <div style={{fontSize:20,fontWeight:800,color:s.c,lineHeight:1}}>{s.val}</div>
                <div style={{fontSize:9,color:'rgba(255,255,255,0.4)',textTransform:'uppercase',letterSpacing:'0.05em',marginTop:3}}>{s.lbl}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{display:'flex',gap:2,padding:4,background:isDark?'rgba(255,255,255,0.04)':'#f1f5f9',borderRadius:14,marginBottom:20,border:`1px solid ${isDark?'rgba(255,255,255,0.06)':'#e2e8f0'}`,width:'fit-content'}}>
        {tabs.map(t=>(
          <button key={t.id} onClick={()=>setTab(t.id as any)}
            style={{display:'flex',alignItems:'center',gap:7,padding:'9px 18px',borderRadius:10,border:'none',cursor:'pointer',fontSize:13,fontWeight:600,fontFamily:'inherit',transition:'all 0.15s',
              background:tab===t.id?isDark?'#1c2333':'#ffffff':'transparent',
              color:tab===t.id?'#0ea5e9':isDark?'#64748b':'#94a3b8',
              boxShadow:tab===t.id?isDark?'0 1px 4px rgba(0,0,0,0.3)':'0 1px 4px rgba(0,0,0,0.08)':'none'}}>
            <t.icon size={13}/>{t.label}
          </button>
        ))}
      </div>

      {/* ── Appointments ── */}
      {tab==='appointments'&&(
        doctorAppts.length===0
          ? <div style={{...card,textAlign:'center',padding:'48px 24px'}}><Calendar size={36} style={{color:isDark?'#334155':'#e2e8f0',margin:'0 auto 12px',display:'block'}}/><p style={{fontWeight:700,color:isDark?'#64748b':'#94a3b8',margin:'0 0 4px'}}>No appointments yet</p><p style={{color:isDark?'#475569':'#cbd5e1',fontSize:13}}>Doctor-scheduled appointments appear here</p></div>
          : <div style={{display:'flex',flexDirection:'column',gap:10}}>
              {doctorAppts.map((a:DoctorAppt)=>(
                <div key={a.id} style={{...card,display:'flex',alignItems:'flex-start',gap:16,padding:'16px 20px'}}>
                  <div style={{width:52,textAlign:'center',flexShrink:0}}>
                    <div style={{background:'linear-gradient(135deg,#0ea5e9,#6366f1)',borderRadius:10,padding:'6px 4px'}}>
                      <p style={{fontSize:18,fontWeight:800,color:'white',margin:0,lineHeight:1}}>{new Date(a.appointment_date).getDate()}</p>
                      <p style={{fontSize:9,color:'rgba(255,255,255,0.8)',margin:0,textTransform:'uppercase'}}>{new Date(a.appointment_date).toLocaleDateString('en-US',{month:'short'})}</p>
                    </div>
                    {a.appointment_time&&<p style={{fontSize:10,color:isDark?'#475569':'#94a3b8',margin:'4px 0 0'}}>{a.appointment_time}</p>}
                  </div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap',marginBottom:4}}>
                      <p style={{fontWeight:700,fontSize:15,color:isDark?'#f1f5f9':'#0f172a',margin:0,textTransform:'capitalize'}}>{a.appointment_type}</p>
                      <span style={{padding:'3px 10px',borderRadius:20,fontSize:11,fontWeight:600,background:`${statusColor(a.status)}18`,color:statusColor(a.status)}}>{a.status}</span>
                    </div>
                    {a.doctor_name&&<p style={{fontSize:12,color:isDark?'#64748b':'#64748b',margin:'0 0 4px'}}>👨‍⚕️ {a.doctor_name}</p>}
                    {a.reason&&<p style={{fontSize:12,color:isDark?'#94a3b8':'#94a3b8',margin:0}}>Reason: {a.reason}</p>}
                    {a.notes&&<p style={{fontSize:11,color:isDark?'#94a3b8':'#94a3b8',margin:'6px 0 0',padding:'6px 10px',background:isDark?'rgba(255,255,255,0.04)':'#f8fafc',borderRadius:8,lineHeight:1.5}}>{a.notes}</p>}
                  </div>
                </div>
              ))}
            </div>
      )}

      {/* ── Vitals ── */}
      {tab==='vitals'&&(
        doctorVitals.length===0
          ? <div style={{...card,textAlign:'center',padding:'48px 24px'}}><Activity size={36} style={{color:isDark?'#334155':'#e2e8f0',margin:'0 auto 12px',display:'block'}}/><p style={{fontWeight:700,color:isDark?'#64748b':'#94a3b8',margin:'0 0 4px'}}>No vitals recorded</p><p style={{color:isDark?'#475569':'#cbd5e1',fontSize:13}}>Vitals recorded by your doctor will appear here</p></div>
          : <div>
              {/* Latest */}
              <div style={{...card,marginBottom:16}}>
                <p style={{fontWeight:700,fontSize:14,color:isDark?'#e2e8f0':'#0f172a',margin:'0 0 16px'}}>
                  Latest — {new Date(doctorVitals[0].recorded_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}
                </p>
                <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:10}}>
                  {[
                    {lbl:'Blood Pressure',val:doctorVitals[0].blood_pressure_sys?`${doctorVitals[0].blood_pressure_sys}/${doctorVitals[0].blood_pressure_dia} mmHg`:'—',warn:doctorVitals[0].blood_pressure_sys>140,c:'#0ea5e9'},
                    {lbl:'Heart Rate',val:doctorVitals[0].heart_rate?`${doctorVitals[0].heart_rate} bpm`:'—',warn:doctorVitals[0].heart_rate>100||doctorVitals[0].heart_rate<55,c:'#f43f5e'},
                    {lbl:'Temperature',val:doctorVitals[0].temperature?`${doctorVitals[0].temperature}°C`:'—',warn:doctorVitals[0].temperature>37.8,c:'#f59e0b'},
                    {lbl:'Oxygen Sat',val:doctorVitals[0].oxygen_sat?`${doctorVitals[0].oxygen_sat}%`:'—',warn:doctorVitals[0].oxygen_sat<95,c:'#10b981'},
                    {lbl:'Glucose',val:doctorVitals[0].glucose?`${doctorVitals[0].glucose} mmol/L`:'—',warn:doctorVitals[0].glucose>7,c:'#8b5cf6'},
                  ].map(v=>(
                    <div key={v.lbl} style={{background:v.warn?isDark?'rgba(239,68,68,0.08)':'rgba(239,68,68,0.04)':isDark?'rgba(255,255,255,0.04)':'#f8fafc',border:`1px solid ${v.warn?'rgba(239,68,68,0.2)':isDark?'rgba(255,255,255,0.07)':'#f1f5f9'}`,borderRadius:12,padding:'12px 14px'}}>
                      <p style={{fontSize:10,color:isDark?'#94a3b8':'#94a3b8',fontWeight:600,textTransform:'uppercase',letterSpacing:'0.05em',margin:'0 0 4px'}}>{v.lbl}</p>
                      <p style={{fontSize:16,fontWeight:800,color:v.warn?'#ef4444':v.c,margin:0}}>{String(v.val)}</p>
                      {v.warn&&<p style={{fontSize:10,color:'#ef4444',margin:'4px 0 0'}}>⚠ Check with doctor</p>}
                    </div>
                  ))}
                </div>
              </div>
              {/* History table */}
              <div style={{...card,overflowX:'auto'}}>
                <p style={{fontWeight:700,fontSize:13,color:isDark?'#e2e8f0':'#0f172a',margin:'0 0 14px'}}>History</p>
                <table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}>
                  <thead><tr style={{background:isDark?'rgba(255,255,255,0.04)':'#f8fafc'}}>
                    {['Date','BP','HR','Temp','O₂%','Glucose'].map(h=><th key={h} style={{padding:'8px 14px',textAlign:'left',fontSize:11,fontWeight:700,color:isDark?'#64748b':'#94a3b8',textTransform:'uppercase',letterSpacing:'0.05em'}}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {doctorVitals.map((v:DoctorVital)=>(
                      <tr key={v.id} style={{borderTop:`1px solid ${isDark?'rgba(255,255,255,0.05)':'#f1f5f9'}`}}>
                        <td style={{padding:'10px 14px',color:isDark?'#94a3b8':'#64748b',fontSize:12}}>{new Date(v.recorded_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</td>
                        <td style={{padding:'10px 14px',fontWeight:600,color:v.blood_pressure_sys&&v.blood_pressure_sys>140?'#ef4444':isDark?'#e2e8f0':'#0f172a'}}>{v.blood_pressure_sys?`${v.blood_pressure_sys}/${v.blood_pressure_dia}`:'—'}</td>
                        <td style={{padding:'10px 14px',fontWeight:600,color:v.heart_rate&&(v.heart_rate>100||v.heart_rate<55)?'#f59e0b':isDark?'#e2e8f0':'#0f172a'}}>{v.heart_rate||'—'}</td>
                        <td style={{padding:'10px 14px',fontWeight:600,color:v.temperature&&v.temperature>37.8?'#f59e0b':isDark?'#e2e8f0':'#0f172a'}}>{v.temperature?`${v.temperature}°`:'—'}</td>
                        <td style={{padding:'10px 14px',fontWeight:600,color:v.oxygen_sat&&v.oxygen_sat<95?'#ef4444':isDark?'#e2e8f0':'#0f172a'}}>{v.oxygen_sat?`${v.oxygen_sat}%`:'—'}</td>
                        <td style={{padding:'10px 14px',fontWeight:600,color:v.glucose&&v.glucose>7?'#8b5cf6':isDark?'#e2e8f0':'#0f172a'}}>{v.glucose||'—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
      )}

      {/* ── Records ── */}
      {tab==='records'&&(
        doctorRecords.length===0
          ? <div style={{...card,textAlign:'center',padding:'48px 24px'}}><FileText size={36} style={{color:isDark?'#334155':'#e2e8f0',margin:'0 auto 12px',display:'block'}}/><p style={{fontWeight:700,color:isDark?'#64748b':'#94a3b8',margin:'0 0 4px'}}>No medical records yet</p><p style={{color:isDark?'#475569':'#cbd5e1',fontSize:13}}>Doctor notes and entries appear here</p></div>
          : <div style={{display:'flex',flexDirection:'column',gap:10}}>
              {doctorRecords.map((r:DoctorRecord)=>(
                <div key={r.id} style={{...card,padding:'14px 18px'}}>
                  <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap',marginBottom:r.content?8:0}}>
                    <div style={{width:8,height:8,borderRadius:'50%',background:ecColor(r.entry_type),flexShrink:0}}/>
                    <p style={{fontWeight:700,fontSize:14,color:isDark?'#f1f5f9':'#0f172a',margin:0,flex:1}}>{r.title}</p>
                    <span style={{padding:'2px 8px',borderRadius:20,fontSize:10,fontWeight:600,background:`${ecColor(r.entry_type)}18`,color:ecColor(r.entry_type)}}>{r.entry_type.replace('_',' ')}</span>
                    <span style={{fontSize:11,color:isDark?'#475569':'#94a3b8'}}>{new Date(r.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</span>
                  </div>
                  {r.hospital_name&&<p style={{fontSize:11,color:isDark?'#64748b':'#94a3b8',margin:'0 0 6px',paddingLeft:16}}>🏥 {r.hospital_name}</p>}
                  {r.creator_name&&<p style={{fontSize:11,color:isDark?'#64748b':'#94a3b8',margin:'0 0 6px',paddingLeft:16}}>👨‍⚕️ {r.creator_name}</p>}
                  {r.content&&<p style={{fontSize:13,color:isDark?'#94a3b8':'#475569',margin:0,padding:'10px 12px',background:isDark?'rgba(255,255,255,0.04)':'#f8fafc',borderRadius:10,lineHeight:1.6,borderLeft:`3px solid ${ecColor(r.entry_type)}`}}>{r.content}</p>}
                </div>
              ))}
            </div>
      )}

      {/* ── Files ── */}
      {tab==='files'&&(
        doctorFiles.length===0
          ? <div style={{...card,textAlign:'center',padding:'48px 24px'}}><FolderOpen size={36} style={{color:isDark?'#334155':'#e2e8f0',margin:'0 auto 12px',display:'block'}}/><p style={{fontWeight:700,color:isDark?'#64748b':'#94a3b8',margin:'0 0 4px'}}>No files uploaded</p><p style={{color:isDark?'#475569':'#cbd5e1',fontSize:13}}>Files your doctor uploads appear here</p></div>
          : <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(260px,1fr))',gap:12}}>
              {doctorFiles.map((f:any)=>(
                <div key={f.id} style={{...card,overflow:'hidden',padding:0}}>
                  <div style={{height:3,background:ftColor(f.file_type)}}/>
                  <div style={{padding:14}}>
                    <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:8}}>
                      <div style={{width:36,height:36,borderRadius:9,background:`${ftColor(f.file_type)}15`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:18,flexShrink:0}}>
                        {ftEmoji(f.file_type)}
                      </div>
                      <div style={{flex:1,minWidth:0}}>
                        <p style={{fontWeight:700,fontSize:13,color:isDark?'#f1f5f9':'#0f172a',margin:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{f.title}</p>
                        <span style={{display:'inline-block',padding:'1px 7px',borderRadius:20,fontSize:10,fontWeight:600,background:`${ftColor(f.file_type)}18`,color:ftColor(f.file_type)}}>{f.file_type.replace('_',' ')}</span>
                      </div>
                    </div>
                    {f.description&&<p style={{fontSize:12,color:isDark?'#64748b':'#64748b',margin:'0 0 8px',lineHeight:1.5}}>{f.description}</p>}
                    <div style={{display:'flex',gap:8,fontSize:11,color:isDark?'#475569':'#94a3b8',flexWrap:'wrap',marginBottom:f.storage_path?10:0}}>
                      {f.file_date&&<span>📅 {new Date(f.file_date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</span>}
                      {f.file_name&&<span>📎 {f.file_name}</span>}
                    </div>
                    {f.storage_path&&(
                      <button style={{width:'100%',padding:'8px',borderRadius:9,border:`1px solid ${isDark?'rgba(255,255,255,0.1)':'#e2e8f0'}`,background:isDark?'rgba(255,255,255,0.05)':'white',color:'#0ea5e9',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}
                        onClick={async()=>{
                          const {data}=await supabase.storage.from('patient-records').download(f.storage_path);
                          if(!data)return;
                          const url=URL.createObjectURL(data);
                          const a=document.createElement('a');a.href=url;a.download=f.file_name||f.title;a.click();URL.revokeObjectURL(url);
                        }}>⬇ Download</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
      )}

    </div>
  );
}
