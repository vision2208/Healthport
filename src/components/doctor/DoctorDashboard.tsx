/**
 * HealthPort — Doctor Platform
 * Full Supabase integration. Dark clinical UI.
 * Drop-in replacement — matches dark dashboard UI exactly.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import {
  LayoutDashboard, Users, FolderOpen, Calendar, BarChart3,
  AlertTriangle, User, LogOut, ChevronRight, Plus, Search,
  RefreshCw, Edit3, Trash2, Loader2, HeartPulse, Activity,
  Building2, TrendingUp, Save, CheckCircle, X,
} from 'lucide-react';

// ─── Types ─────────────────────────────────────────────────────────────────────
interface DoctorProfile { id:string;email:string;full_name:string;specialization?:string;hospital_affiliation?:string;license_number?:string;phone?:string; }
interface Patient { id:string;patient_code:string;full_name:string;date_of_birth?:string;gender?:string;blood_group?:string;weight_kg?:number;height_cm?:number;phone?:string;city?:string;status:string;allergies:string[];conditions:string[];medications:string[];emergency_name?:string;emergency_phone?:string;emergency_relation?:string;insurance_provider?:string;notes?:string;created_at:string;linking_id?:string;user_id?:string; }
interface Hospital { id:string;name:string;address?:string;phone?:string;cover_color:string;notes?:string;created_by_role:string;entries?:Entry[]; }
interface Entry { id:string;title:string;content?:string;entry_type:string;creator_name?:string;created_by_role:string;created_at:string; }
interface PatientFile { id:string;patient_id:string;title:string;description?:string;file_type:string;file_name?:string;file_size?:number;storage_path?:string;file_date?:string;tags:string[];created_at:string; }
interface Appointment { id:string;patient_id:string;patient_name?:string;hospital?:string;appointment_date:string;appointment_time?:string;appointment_type:string;reason?:string;notes?:string;status:string; }
interface Vital { id:string;patient_id:string;blood_pressure_sys?:number;blood_pressure_dia?:number;heart_rate?:number;temperature?:number;oxygen_sat?:number;glucose?:number;recorded_at:string;notes?:string; }

type View = 'overview'|'patients'|'folders'|'appointments'|'critical'|'analytics'|'profile'|'patient';
type PTab = 'info'|'records'|'vitals'|'timeline'|'appts'|'files';

// ─── Helpers ───────────────────────────────────────────────────────────────────
const ini = (n:string) => n?.split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase()||'?';
const ageFrom = (d?:string) => { if(!d)return null; const b=new Date(d),n=new Date(); let a=n.getFullYear()-b.getFullYear(); if(n<new Date(n.getFullYear(),b.getMonth(),b.getDate()))a--; return a; };
const fDate = (d?:string) => d?new Date(d).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'}):'—';
const fDateShort = (d?:string) => d?new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'—';
const todayStr = () => new Date().toISOString().split('T')[0];
const avC = ['#14b8a6','#3b82f6','#a78bfa','#fb923c','#fbbf24'];
const avColor = (s:string) => avC[s.charCodeAt(0)%avC.length];
const ec = (t:string) => ({consultation:'#3b82f6',lab_report:'#14b8a6',xray:'#a78bfa',prescription:'#4ade80',surgery:'#f87171',vitals:'#fbbf24',other:'#64748b'}[t]||'#64748b');
const ETYPES = ['consultation','lab_report','xray','prescription','surgery','vitals','other'];
const ATYPES = ['checkup','followup','consultation','procedure','emergency','lab','other'];
const SBG = (s:string) => ({active:{bg:'rgba(74,222,128,.1)',c:'#4ade80',b:'rgba(74,222,128,.2)'},inactive:{bg:'rgba(100,116,139,.1)',c:'#94a3b8',b:'rgba(100,116,139,.2)'},critical:{bg:'rgba(248,113,113,.1)',c:'#f87171',b:'rgba(248,113,113,.2)'}}[s]||{bg:'rgba(100,116,139,.1)',c:'#94a3b8',b:'rgba(100,116,139,.2)'});

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');
.dr-app *{box-sizing:border-box}
.dr-app ::-webkit-scrollbar{width:4px;height:4px}
.dr-app ::-webkit-scrollbar-track{background:transparent}
.dr-app ::-webkit-scrollbar-thumb{background:#334155;border-radius:2px}
.di{width:100%;padding:8px 11px;border-radius:9px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.05);font-size:12px;font-family:inherit;color:#e2e8f0;outline:none;box-sizing:border-box;transition:border-color .15s}
.di:focus{border-color:#14b8a6;box-shadow:0 0 0 2px rgba(20,184,166,.12)}
.di::placeholder{color:#475569}
.ds{width:100%;padding:8px 11px;border-radius:9px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.05);font-size:12px;font-family:inherit;color:#e2e8f0;outline:none;cursor:pointer}
.ds:focus{border-color:#14b8a6}
.ds option{background:#1c2333;color:#e2e8f0}
.dt{width:100%;padding:8px 11px;border-radius:9px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.05);font-size:12px;font-family:inherit;color:#e2e8f0;outline:none;resize:vertical;min-height:74px;box-sizing:border-box}
.dt:focus{border-color:#14b8a6}
.dt::placeholder{color:#475569}
.nl{display:flex;align-items:center;gap:9px;width:100%;padding:8px 10px;border-radius:9px;border:none;cursor:pointer;background:none;color:#64748b;font-size:12px;font-weight:500;font-family:inherit;transition:all .15s;text-align:left;position:relative}
.nl:hover{background:rgba(255,255,255,.05);color:#94a3b8}
.nl.ac{background:rgba(20,184,166,.12);color:#14b8a6}
.nl.ac::before{content:'';position:absolute;left:0;top:20%;bottom:20%;width:2px;background:#14b8a6;border-radius:2px}
.db{display:inline-flex;align-items:center;gap:6px;padding:7px 13px;border-radius:9px;border:none;cursor:pointer;font-size:12px;font-weight:600;font-family:inherit;transition:all .15s}
.dbp{background:#14b8a6;color:#000}.dbp:hover{background:#0d9488}
.dbg{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08);color:#94a3b8}.dbg:hover{background:rgba(255,255,255,.1);color:#e2e8f0}
.dbd{background:rgba(248,113,113,.1);border:1px solid rgba(248,113,113,.2);color:#f87171}.dbd:hover{background:rgba(248,113,113,.2)}
.db:disabled{opacity:.4;cursor:not-allowed}
.dc{background:#1c2333;border:1px solid rgba(255,255,255,.07);border-radius:12px}
.dr2{display:flex;align-items:center;gap:10px;padding:9px 14px;border-top:1px solid rgba(255,255,255,.05);cursor:pointer;transition:background .1s}
.dr2:hover{background:rgba(255,255,255,.03)}
.dt2 th{padding:8px 12px;text-align:left;font-size:10px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:.07em;white-space:nowrap;background:rgba(255,255,255,.03)}
.dt2 td{padding:9px 12px;border-top:1px solid rgba(255,255,255,.05);vertical-align:middle}
.dt2 tr.hv{cursor:pointer;transition:background .1s}
.dt2 tr.hv:hover td{background:rgba(255,255,255,.03)}
.dbg2{display:inline-flex;align-items:center;padding:2px 7px;border-radius:20px;font-size:10px;font-weight:600;border:1px solid transparent}
.sc2{background:#1c2333;border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:16px;cursor:pointer;transition:border-color .2s,transform .15s}
.sc2:hover{border-color:rgba(255,255,255,.12);transform:translateY(-1px)}
.il2{font-size:9px;font-weight:700;color:#475569;text-transform:uppercase;letter-spacing:.07em;margin-bottom:3px}
.iv2{font-size:12px;font-weight:600;color:#e2e8f0}
.ec2{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:9px;padding:10px;transition:border-color .15s}
.ec2:hover{border-color:rgba(255,255,255,.12)}
.mo2{position:fixed;inset:0;z-index:100;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px;backdrop-filter:blur(4px)}
.mb2{background:#1c2333;border:1px solid rgba(255,255,255,.1);border-radius:16px;width:100%;max-width:500px;max-height:88vh;overflow-y:auto;box-shadow:0 24px 64px rgba(0,0,0,.5)}
@keyframes spin2{to{transform:rotate(360deg)}}
@keyframes fadeIn2{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
.fi2{animation:fadeIn2 .2s ease-out}
`;

// ═══════════════════════════════════════════════════════════════════════════════
export function DoctorDashboard() {
  const { user, profile, signOut } = useAuth();
  const [view, setView] = useState<View>('overview');
  const [drP, setDrP] = useState<DoctorProfile|null>(null);
  const [loadDr, setLoadDr] = useState(true);
  const [setup, setSetup] = useState(false);

  const [pts, setPts] = useState<Patient[]>([]);
  const [total, setTotal] = useState(0);
  const [loadPts, setLoadPts] = useState(false);
  const [q, setQ] = useState('');
  const [fb, setFb] = useState('');
  const [fs, setFs] = useState('');
  const [fg, setFg] = useState('');
  const [pg, setPg] = useState(0);
  const [pageSize, setPageSize] = useState(15);
  const [sortBy, setSortBy] = useState<'created_at'|'full_name'|'patient_code'>('created_at');
  const [sortDir, setSortDir] = useState<'asc'|'desc'>('desc');

  const [stats, setStats] = useState({total:0,active:0,critical:0,today:0,upAppts:0});
  const [appts, setAppts] = useState<Appointment[]>([]);

  const [selPt, setSelPt] = useState<Patient|null>(null);
  const [ptTab, setPtTab] = useState<PTab>('info');
  const [ptH, setPtH] = useState<Hospital[]>([]);
  const [ptV, setPtV] = useState<Vital[]>([]);
  const [ptA, setPtA] = useState<Appointment[]>([]);
  const [ptFiles, setPtFiles] = useState<PatientFile[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [loadPD, setLoadPD] = useState(false);
  const [openF, setOpenF] = useState<Set<string>>(new Set());
  const [fSearch, setFSearch] = useState('');

  const [showAddPt, setShowAddPt] = useState(false);
  const [editPt, setEditPt] = useState<Patient|null>(null);
  const [addEntry, setAddEntry] = useState<{hospId:string;ptId:string}|null>(null);
  const [addHospId, setAddHospId] = useState<string|null>(null);
  const [showAppt, setShowAppt] = useState(false);
  const [showVitals, setShowVitals] = useState(false);
  const [delPt, setDelPt] = useState<{id:string;name:string}|null>(null);

  useEffect(()=>{
    if(!user)return;
    supabase.from('doctor_profiles').select('*').eq('id',user.id).single()
      .then(({data})=>{ if(data)setDrP(data as DoctorProfile); else setSetup(true); setLoadDr(false); });
  },[user]);

  const fetchStats = useCallback(async()=>{
    const [a,b,c,d,e]=await Promise.all([
      supabase.from('patients').select('*',{count:'exact',head:true}),
      supabase.from('patients').select('*',{count:'exact',head:true}).eq('status','active'),
      supabase.from('patients').select('*',{count:'exact',head:true}).eq('status','critical'),
      supabase.from('patients').select('*',{count:'exact',head:true}).gte('created_at',todayStr()),
      supabase.from('appointments').select('*',{count:'exact',head:true}).in('status',['upcoming','scheduled']),
    ]);
    setStats({total:a.count||0,active:b.count||0,critical:c.count||0,today:d.count||0,upAppts:e.count||0});
  },[]);

  const fetchPts = useCallback(async()=>{
    setLoadPts(true);
    let query=supabase.from('patients').select('*',{count:'exact'});
    if(q)query=query.or(`full_name.ilike.%${q}%,patient_code.ilike.%${q}%,phone.ilike.%${q}%`);
    if(fb)query=query.eq('blood_group',fb);
    if(fs)query=query.eq('status',fs);
    if(fg)query=query.eq('gender',fg);
    query=query.order(sortBy,{ascending:sortDir==='asc'}).range(pg*pageSize,(pg+1)*pageSize-1);
    const {data,count}=await query;
    setPts((data as Patient[])||[]);setTotal(count||0);setLoadPts(false);
  },[q,fb,fs,fg,pg,pageSize,sortBy,sortDir]);

  const fetchAppts = useCallback(async()=>{
    const {data, error}=await supabase.from('appointments').select('*').order('appointment_date',{ascending:true});
    if(error){ console.error('fetchAppts error:',error); return; }
    setAppts((data||[]) as Appointment[]);
  },[]);

  const fetchPD = useCallback(async(id:string)=>{
    setLoadPD(true);
    const [h,v,a,f]=await Promise.all([
      supabase.from('patient_hospitals').select('*,patient_hospital_entries(*)').eq('patient_id',id).order('created_at',{ascending:false}),
      supabase.from('vitals').select('*').eq('patient_id',id).order('recorded_at',{ascending:false}).limit(20),
      supabase.from('appointments').select('*').eq('patient_id',id).order('appointment_date',{ascending:false}),
      supabase.from('patient_record_files').select('*').eq('patient_id',id).order('created_at',{ascending:false}),
    ]);
    setPtH((h.data||[]).map((x:any)=>({...x,entries:x.patient_hospital_entries||[]})));
    setPtV((v.data as Vital[])||[]);
    setPtA((a.data as Appointment[])||[]);
    setPtFiles((f.data as PatientFile[])||[]);
    setLoadPD(false);
  },[]);

  useEffect(()=>{ fetchStats(); },[fetchStats]);
  useEffect(()=>{ if(['overview','patients','critical','folders'].includes(view))fetchPts(); if(view==='appointments'||view==='overview')fetchAppts(); },[view,fetchPts,fetchAppts]);
  useEffect(()=>{ if(selPt)fetchPD(selPt.id); },[selPt,fetchPD]);

  const openPt=(p:Patient)=>{ setSelPt(p);setPtTab('info');setOpenF(new Set());setView('patient'); };
  const goTo=(v:View)=>setView(v);
  const dn=drP?.full_name||profile?.full_name||user?.email?.split('@')[0]||'Doctor';

  if(loadDr)return(
    <div style={{minHeight:'100vh',background:'#0f1117',display:'flex',alignItems:'center',justifyContent:'center'}}>
      <div style={{textAlign:'center'}}>
        <div style={{width:38,height:38,border:'3px solid rgba(20,184,166,.2)',borderTop:'3px solid #14b8a6',borderRadius:'50%',animation:'spin2 .8s linear infinite',margin:'0 auto 12px'}}/>
        <p style={{color:'rgba(255,255,255,.3)',fontSize:12,fontFamily:'sans-serif'}}>Loading…</p>
      </div>
      <style>{CSS}</style>
    </div>
  );
  if(setup)return<DrSetup user={user} onComplete={(p:DoctorProfile)=>{setDrP(p);setSetup(false);}}/>;

  const NAV=[
    {id:'overview',lbl:'Overview',I:LayoutDashboard},
    {id:'patients',lbl:'All Patients',I:Users},
    {id:'folders',lbl:'Patient Folders',I:FolderOpen},
    {id:'appointments',lbl:'Appointments',I:Calendar},
    {id:'critical',lbl:'Critical Alerts',I:AlertTriangle},
    {id:'analytics',lbl:'Analytics',I:BarChart3},
    {id:'profile',lbl:'My Profile',I:User},
  ] as const;

  const TITLES:Record<View,string>={overview:'Overview',patients:'All Patients',folders:'Patient Folders',appointments:'Appointments',critical:'Critical Alerts',analytics:'Analytics',profile:'My Profile',patient:selPt?.full_name||'Patient'};

  return(
    <div className="dr-app" style={{display:'flex',height:'100vh',overflow:'hidden',background:'#0f1117',fontFamily:'"Inter",-apple-system,sans-serif',fontSize:13,color:'#e2e8f0'}}>
      <style>{CSS}</style>

      {/* SIDEBAR */}
      <aside style={{width:248,flexShrink:0,background:'#161b27',borderRight:'1px solid rgba(255,255,255,.06)',display:'flex',flexDirection:'column',height:'100vh',overflowY:'auto'}}>
        <div style={{display:'flex',alignItems:'center',gap:10,padding:'18px 16px 14px',borderBottom:'1px solid rgba(255,255,255,.06)'}}>
          <div style={{width:34,height:34,borderRadius:9,background:'linear-gradient(135deg,#14b8a6,#0284c7)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}><Activity size={16} color="#fff"/></div>
          <div><div style={{fontSize:15,fontWeight:800,color:'#f1f5f9',letterSpacing:'-.3px'}}>HealthPort</div><div style={{fontSize:10,color:'#475569',textTransform:'uppercase',letterSpacing:'.07em',marginTop:1}}>Doctor Platform</div></div>
        </div>

        <div style={{margin:'10px',padding:'10px 12px',borderRadius:12,background:'#1c2333',border:'1px solid rgba(255,255,255,.06)',display:'flex',alignItems:'center',gap:10}}>
          <div style={{width:36,height:36,borderRadius:9,background:'linear-gradient(135deg,#14b8a6,#0ea5e9)',display:'flex',alignItems:'center',justifyContent:'center',color:'#fff',fontWeight:700,fontSize:13,flexShrink:0}}>{ini(dn)}</div>
          <div style={{minWidth:0}}>
            <div style={{fontSize:12,fontWeight:600,color:'#f1f5f9',whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'}}>Dr. {dn}</div>
            <div style={{fontSize:10,color:'#14b8a6',marginTop:1}}>{drP?.specialization||'Doctor'}</div>
          </div>
        </div>

        <div style={{padding:'6px 8px 2px'}}>
          <div style={{fontSize:9,fontWeight:700,color:'#334155',textTransform:'uppercase',letterSpacing:'.1em',padding:'0 6px 6px'}}>Workspace</div>
          {NAV.map(({id,lbl,I})=>(
            <button key={id} className={`nl ${view===id?'ac':''}`} onClick={()=>goTo(id as View)}>
              <I size={14}/>{lbl}
              {id==='critical'&&stats.critical>0&&<span style={{marginLeft:'auto',background:'#dc2626',color:'#fff',fontSize:9,fontWeight:700,padding:'1px 5px',borderRadius:10}}>{stats.critical}</span>}
              {id==='patients'&&<span style={{marginLeft:'auto',background:'#14b8a6',color:'#000',fontSize:9,fontWeight:700,padding:'1px 5px',borderRadius:10}}>{stats.total}</span>}
            </button>
          ))}
        </div>

        <div style={{margin:'8px 10px',padding:'10px 12px',borderRadius:12,background:'#1c2333',border:'1px solid rgba(255,255,255,.06)'}}>
          {[{lbl:'Total Patients',val:stats.total,c:'#60a5fa'},{lbl:'Active',val:stats.active,c:'#4ade80'},{lbl:'Critical',val:stats.critical,c:'#f87171'},{lbl:'New Today',val:stats.today,c:'#14b8a6'}].map((s,i)=>(
            <div key={s.lbl} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'3px 0',borderTop:i?'1px solid rgba(255,255,255,.05)':'none'}}>
              <span style={{fontSize:10,color:'#475569'}}>{s.lbl}</span>
              <span style={{fontSize:12,fontWeight:700,color:s.c}}>{s.val}</span>
            </div>
          ))}
        </div>

        <button onClick={signOut} style={{margin:'auto 10px 10px',padding:'8px 12px',borderRadius:9,border:'none',cursor:'pointer',background:'none',color:'#475569',fontSize:11,fontFamily:'inherit',fontWeight:500,display:'flex',alignItems:'center',gap:7,transition:'all .15s',width:'calc(100% - 20px)'}}
          onMouseEnter={e=>{(e.currentTarget as HTMLElement).style.background='rgba(248,113,113,.1)';(e.currentTarget as HTMLElement).style.color='#f87171';}}
          onMouseLeave={e=>{(e.currentTarget as HTMLElement).style.background='none';(e.currentTarget as HTMLElement).style.color='#475569';}}>
          <LogOut size={13}/>Sign Out
        </button>
      </aside>

      {/* MAIN */}
      <div style={{flex:1,display:'flex',flexDirection:'column',minWidth:0,overflow:'hidden'}}>
        <div style={{height:56,flexShrink:0,background:'#161b27',borderBottom:'1px solid rgba(255,255,255,.06)',display:'flex',alignItems:'center',gap:12,padding:'0 20px'}}>
          <div style={{display:'flex',alignItems:'center',gap:6,flex:1,minWidth:0}}>
            <span style={{fontSize:11,color:'#475569'}}>HealthPort</span>
            <ChevronRight size={12} color="#334155"/>
            <span style={{fontSize:13,fontWeight:600,color:'#e2e8f0',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{TITLES[view]}</span>
          </div>
          <div style={{display:'flex',alignItems:'center',gap:8,flexShrink:0}}>
            <div style={{position:'relative'}}>
              <Search size={13} color="#475569" style={{position:'absolute',left:9,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}}/>
              <input className="di" style={{paddingLeft:28,width:200}} placeholder="Search any patient…" onChange={e=>{setQ(e.target.value);setPg(0);if(e.target.value.trim())goTo('patients');}}/>
            </div>
            <button className="db dbp" onClick={()=>setShowAddPt(true)}><Plus size={13}/>Add Patient</button>
            <button style={{width:32,height:32,borderRadius:9,border:'1px solid rgba(255,255,255,.08)',background:'#1c2333',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',color:'#64748b'}} onClick={()=>{fetchStats();fetchPts();toast.success('Refreshed');}}>
              <RefreshCw size={14}/>
            </button>
          </div>
        </div>

        <div style={{flex:1,overflowY:'auto',padding:24}} className="fi2" key={view}>
          {view==='overview'&&<Overview stats={stats} pts={pts} appts={appts} onOpen={openPt} onGo={goTo}/>}
          {view==='patients'&&<PtsTable pts={pts} total={total} loading={loadPts} pg={pg} pageSize={pageSize} q={q} fb={fb} fs={fs} fg={fg} sortBy={sortBy} sortDir={sortDir} setSortBy={v=>{setSortBy(v);setPg(0);}} setPageSize={v=>{setPageSize(v);setPg(0);}} toggleSortDir={()=>setSortDir(p=>p==='asc'?'desc':'asc')} setQ={v=>{setQ(v);setPg(0);}} setFb={v=>{setFb(v);setPg(0);}} setFs={v=>{setFs(v);setPg(0);}} setFg={v=>{setFg(v);setPg(0);}} setPg={setPg} onOpen={openPt} onEdit={setEditPt} onDel={p=>setDelPt({id:p.id,name:p.full_name})} critOnly={false}/>}
          {view==='critical'&&<PtsTable pts={pts.filter(p=>p.status==='critical')} total={pts.filter(p=>p.status==='critical').length} loading={loadPts} pg={0} pageSize={pageSize} q="" fb="" fs="critical" fg="" sortBy={sortBy} sortDir={sortDir} setSortBy={()=>{}} setPageSize={()=>{}} toggleSortDir={()=>{}} setQ={()=>{}} setFb={()=>{}} setFs={()=>{}} setFg={()=>{}} setPg={()=>{}} onOpen={openPt} onEdit={setEditPt} onDel={p=>setDelPt({id:p.id,name:p.full_name})} critOnly/>}
          {view==='folders'&&<Folders pts={pts} fSearch={fSearch} setFSearch={setFSearch} openF={openF} toggle={id=>{const s=new Set(openF);s.has(id)?s.delete(id):s.add(id);setOpenF(s);}} onOpen={openPt}/>}
          {view==='appointments'&&<Appts appts={appts} pts={pts} onSchedule={()=>setShowAppt(true)} onMark={async(id,st)=>{await supabase.from('appointments').update({status:st}).eq('id',id);fetchAppts();toast.success(`Marked ${st}`);}}/>}
          {view==='analytics'&&<Analytics pts={pts}/>}
          {view==='profile'&&<Profile drP={drP} stats={stats} userId={user!.id} onRefresh={()=>supabase.from('doctor_profiles').select('*').eq('id',user!.id).single().then(({data})=>{if(data)setDrP(data as DoctorProfile);})}/>}
          {view==='patient'&&selPt&&<PtDetail pt={selPt} tab={ptTab} onTab={setPtTab} hosps={ptH} vitals={ptV} appts={ptA} files={ptFiles} loading={loadPD} openF={openF} toggleF={id=>{const s=new Set(openF);s.has(id)?s.delete(id):s.add(id);setOpenF(s);}} onBack={()=>setView('patients')} onEdit={()=>setEditPt(selPt)} onEntry={hid=>setAddEntry({hospId:hid,ptId:selPt.id})} onHosp={()=>setAddHospId(selPt.id)} onVitals={()=>setShowVitals(true)} onAppt={()=>setShowAppt(true)} onUpload={()=>setShowUpload(true)} dn={dn}/>}
        </div>
      </div>

      {showAddPt&&<PtModal onClose={()=>setShowAddPt(false)} onSaved={async()=>{await fetchPts();await fetchStats();setShowAddPt(false);toast.success('Patient registered');}} dId={user!.id}/>}
      {editPt&&<PtModal pt={editPt} onClose={()=>setEditPt(null)} onSaved={async()=>{await fetchPts();if(selPt?.id===editPt.id){const{data}=await supabase.from('patients').select('*').eq('id',selPt.id).single();if(data)setSelPt(data as Patient);}setEditPt(null);toast.success('Updated');}} dId={user!.id}/>}
      {addEntry&&<EntryModal hospId={addEntry.hospId} ptId={addEntry.ptId} dn={`Dr. ${dn}`} onClose={()=>setAddEntry(null)} onSaved={()=>{if(selPt)fetchPD(selPt.id);setAddEntry(null);toast.success('Entry added');}}/>}
      {addHospId&&<HospModal ptId={addHospId} dId={user!.id} onClose={()=>setAddHospId(null)} onSaved={()=>{if(selPt)fetchPD(selPt.id);setAddHospId(null);toast.success('Hospital added');}}/>}
      {showAppt&&<ApptModal pts={pts} ptId={selPt?.id} dn={`Dr. ${dn}`} onClose={()=>setShowAppt(false)} onSaved={()=>{fetchAppts();if(selPt)fetchPD(selPt.id);setShowAppt(false);toast.success('Scheduled');}}/>}
      {showVitals&&selPt&&<VitalsModal ptId={selPt.id} dId={user!.id} dn={`Dr. ${dn}`} onClose={()=>setShowVitals(false)} onSaved={()=>{fetchPD(selPt.id);setShowVitals(false);toast.success('Vitals saved');}}/>}
      {showUpload&&selPt&&<FileUploadModal ptId={selPt.id} dId={user!.id} onClose={()=>setShowUpload(false)} onSaved={()=>{fetchPD(selPt.id);setShowUpload(false);toast.success('File uploaded!');}}/>}
      {delPt&&<ConfirmModal title="Delete Patient?" body={`Permanently delete ${delPt.name} and all records?`} onCancel={()=>setDelPt(null)} onOk={async()=>{await supabase.from('patients').delete().eq('id',delPt.id);setDelPt(null);if(selPt?.id===delPt.id)setView('patients');await fetchPts();await fetchStats();toast.success('Deleted');}}/>}
    </div>
  );
}

function Overview({stats,pts,appts,onOpen,onGo}:any){
  const hr=new Date().getHours();
  const recent=[...pts as Patient[]].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime()).slice(0,6);
  const upcoming=(appts as Appointment[]).filter(a=>!['completed','cancelled','no-show'].includes(a.status)).slice(0,6);
  return(
    <div>
      <div style={{marginBottom:20}}>
        <h1 style={{fontSize:22,fontWeight:800,color:'#f1f5f9',letterSpacing:'-.4px'}}>
          {hr<12?'Good morning':hr<17?'Good afternoon':'Good evening'} 👋
        </h1>
        <p style={{fontSize:12,color:'#475569',marginTop:4}}>{new Date().toLocaleDateString('en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}</p>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:20}}>
        {[{lbl:'Total Patients',val:stats.total,sub:'All registered',c:'#3b82f6',v:'patients',I:Users},{lbl:'Active',val:stats.active,sub:'Currently enrolled',c:'#4ade80',v:'patients',I:CheckCircle},{lbl:'Critical',val:stats.critical,sub:'Needs attention',c:'#f87171',v:'critical',I:AlertTriangle},{lbl:'Upcoming Appts',val:stats.upAppts,sub:'Scheduled',c:'#fbbf24',v:'appointments',I:Calendar}].map(s=>(
          <div key={s.lbl} className="sc2" onClick={()=>onGo(s.v)} style={{position:'relative',overflow:'hidden'}}>
            <div style={{position:'absolute',top:-20,right:-20,width:80,height:80,borderRadius:'50%',background:s.c,opacity:.06}}/>
            <div style={{width:30,height:30,borderRadius:8,background:`${s.c}18`,display:'flex',alignItems:'center',justifyContent:'center',marginBottom:10}}><s.I size={13} color={s.c}/></div>
            <div style={{fontSize:26,fontWeight:800,color:s.c,lineHeight:1}}>{s.val}</div>
            <div style={{fontSize:10,color:'#475569',marginTop:5,fontWeight:600,textTransform:'uppercase',letterSpacing:'.06em'}}>{s.lbl}</div>
            <div style={{fontSize:10,color:'#334155',marginTop:2}}>{s.sub}</div>
          </div>
        ))}
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:20}}>
        {[{lbl:'Browse All Patients',sub:'Search, filter and manage records',c:'#14b8a6',v:'patients'},{lbl:'Patient Folders',sub:'Records organised by hospital',c:'#3b82f6',v:'folders'},{lbl:'Schedule Appointment',sub:'Book a new patient visit',c:'#fbbf24',v:'appointments'},{lbl:'Critical Alerts',sub:`${stats.critical} patients require attention`,c:'#f87171',v:'critical'}].map(q=>(
          <div key={q.lbl} onClick={()=>onGo(q.v)} style={{borderRadius:12,padding:'15px 16px',cursor:'pointer',background:`${q.c}10`,border:`1px solid ${q.c}20`,transition:'transform .15s'}} onMouseEnter={e=>(e.currentTarget as HTMLElement).style.transform='translateY(-2px)'} onMouseLeave={e=>(e.currentTarget as HTMLElement).style.transform='translateY(0)'}>
            <div style={{fontSize:13,fontWeight:700,color:'#f1f5f9'}}>{q.lbl}</div>
            <div style={{fontSize:11,color:'#64748b',marginTop:3}}>{q.sub}</div>
          </div>
        ))}
      </div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
        <div className="dc">
          <div style={{padding:'11px 14px',borderBottom:'1px solid rgba(255,255,255,.06)',display:'flex',alignItems:'center',justifyContent:'space-between'}}><span style={{fontSize:12,fontWeight:600,color:'#e2e8f0'}}>Recently Registered</span><button className="db dbg" style={{padding:'3px 9px',fontSize:11}} onClick={()=>onGo('patients')}>All →</button></div>
          {recent.map((p:Patient)=>{const sb=SBG(p.status);return(
            <div key={p.id} className="dr2" onClick={()=>onOpen(p)}>
              <div style={{width:28,height:28,borderRadius:7,background:`${avColor(p.full_name)}20`,color:avColor(p.full_name),display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:10,flexShrink:0}}>{ini(p.full_name)}</div>
              <div style={{flex:1,minWidth:0}}><div style={{fontSize:12,fontWeight:600,color:'#e2e8f0',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{p.full_name}</div><div style={{fontSize:10,color:'#475569',fontFamily:'JetBrains Mono,monospace'}}>{p.patient_code}</div></div>
              {p.blood_group&&<span className="dbg2" style={{background:'rgba(248,113,113,.1)',color:'#f87171',borderColor:'rgba(248,113,113,.2)'}}>{p.blood_group}</span>}
              <span className="dbg2" style={{background:sb.bg,color:sb.c,borderColor:sb.b}}>{p.status}</span>
            </div>
          );})}
          {recent.length===0&&<div style={{padding:'32px 20px',textAlign:'center',color:'#475569',fontSize:12}}>No patients yet</div>}
        </div>
        <div className="dc">
          <div style={{padding:'11px 14px',borderBottom:'1px solid rgba(255,255,255,.06)',display:'flex',alignItems:'center',justifyContent:'space-between'}}><span style={{fontSize:12,fontWeight:600,color:'#e2e8f0'}}>Upcoming Appointments</span><button className="db dbg" style={{padding:'3px 9px',fontSize:11}} onClick={()=>onGo('appointments')}>All →</button></div>
          {upcoming.length?upcoming.map((a:Appointment)=>(
            <div key={a.id} className="dr2" style={{cursor:'default'}}>
              <div style={{width:7,height:7,borderRadius:'50%',background:'#14b8a6',flexShrink:0}}/>
              <div style={{minWidth:85}}><div style={{fontSize:11,fontWeight:600,color:'#e2e8f0'}}>{fDateShort(a.appointment_date)}</div><div style={{fontSize:10,color:'#475569'}}>{a.appointment_time||'—'}</div></div>
              <div style={{flex:1,minWidth:0}}><div style={{fontSize:12,fontWeight:600,color:'#e2e8f0',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{a.patient_name}</div><div style={{fontSize:10,color:'#475569',textTransform:'capitalize'}}>{a.appointment_type}</div></div>
              <span className="dbg2" style={{background:'rgba(59,130,246,.1)',color:'#60a5fa',borderColor:'rgba(59,130,246,.2)'}}>{a.status}</span>
            </div>
          )):<div style={{padding:'32px 20px',textAlign:'center',color:'#475569',fontSize:12}}>No upcoming appointments</div>}
        </div>
      </div>
    </div>
  );
}

function PtsTable({pts,total,loading,pg,pageSize,q,fb,fs,fg,sortBy,sortDir,setSortBy,setPageSize,toggleSortDir,setQ,setFb,setFs,setFg,setPg,onOpen,onEdit,onDel,critOnly}:any){
  return(
    <div>
      <div style={{display:'flex',alignItems:'center',marginBottom:14}}><span style={{fontSize:14,fontWeight:700,color:'#e2e8f0'}}>{critOnly?'Critical Patients':'All Patients'} <span style={{fontSize:12,fontWeight:400,color:'#475569'}}>({total})</span></span></div>
      <div className="dc">
        <div style={{display:'flex',gap:8,alignItems:'center',padding:'12px 16px',borderBottom:'1px solid rgba(255,255,255,.06)',flexWrap:'wrap'}}>
          <div style={{position:'relative',flex:1,minWidth:160}}>
            <Search size={13} color="#475569" style={{position:'absolute',left:9,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}}/>
            <input className="di" style={{paddingLeft:28}} placeholder="Name, code, phone…" value={q} onChange={e=>setQ(e.target.value)}/>
          </div>
          {[{val:fb,set:setFb,opts:['A+','A-','B+','B-','AB+','AB-','O+','O-'],ph:'Blood'},{val:fs,set:setFs,opts:['active','inactive','critical'],ph:'Status'},{val:fg,set:setFg,opts:['Male','Female','Non-binary'],ph:'Gender'}].map((f,i)=>(
            <select key={i} className="ds" style={{minWidth:110,width:'auto'}} value={f.val} onChange={e=>f.set(e.target.value)}><option value="">{f.ph}</option>{f.opts.map((o:string)=><option key={o} value={o}>{o}</option>)}</select>
          ))}
          {!critOnly&&<><select className="ds" style={{minWidth:130,width:'auto'}} value={sortBy} onChange={e=>setSortBy(e.target.value)}><option value="created_at">Sort: Created</option><option value="full_name">Sort: Name</option><option value="patient_code">Sort: Code</option></select><button className="db dbg" style={{padding:'5px 10px',fontSize:11}} onClick={toggleSortDir}>{sortDir==='asc'?'↑ Asc':'↓ Desc'}</button><select className="ds" style={{minWidth:92,width:'auto'}} value={String(pageSize)} onChange={e=>setPageSize(Number(e.target.value))}>{[10,15,25,50].map(n=><option key={n} value={String(n)}>{n}/page</option>)}</select></>}
          {(q||fb||fs||fg)&&<button className="db dbg" style={{padding:'5px 10px',fontSize:11}} onClick={()=>{setQ('');setFb('');setFs('');setFg('');}}>Clear</button>}
        </div>
        <div style={{overflowX:'auto'}}>
          <table className="dt2" style={{width:'100%',borderCollapse:'collapse'}}>
            <thead><tr><th>#</th><th>Patient</th><th>Code</th><th>Blood</th><th>Age</th><th>City</th><th>Status</th><th>Flags</th><th>Registered</th><th/></tr></thead>
            <tbody>
              {loading?<tr><td colSpan={10} style={{padding:40,textAlign:'center'}}><Loader2 size={22} color="#14b8a6" style={{animation:'spin2 .7s linear infinite'}}/></td></tr>
              :pts.length===0?<tr><td colSpan={10}><div style={{padding:'48px 20px',textAlign:'center',color:'#64748b'}}>No patients found</div></td></tr>
              :pts.map((p:Patient,i:number)=>{const sb=SBG(p.status);const seq=pg*pageSize+i+1;return(
                <tr key={p.id} className="hv" onClick={()=>onOpen(p)}>
                  <td style={{color:'#64748b',fontSize:10,fontFamily:'JetBrains Mono,monospace'}}>#{seq}</td>
                  <td><div style={{display:'flex',alignItems:'center',gap:10}}><div style={{width:28,height:28,borderRadius:7,background:`${avColor(p.full_name)}20`,color:avColor(p.full_name),display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:10,flexShrink:0}}>{ini(p.full_name)}</div><div><div style={{fontSize:12,fontWeight:600,color:'#e2e8f0'}}>{p.full_name}</div><div style={{fontSize:10,color:'#475569'}}>{p.phone||'—'}</div>{p.linking_id&&<div style={{fontSize:9,fontFamily:'JetBrains Mono,monospace',color:'#fbbf24'}}>🔗 {p.linking_id}</div>}</div></div></td>
                  <td><span style={{fontFamily:'JetBrains Mono,monospace',fontSize:10,color:'#475569'}}>{p.patient_code}</span></td>
                  <td>{p.blood_group?<span className="dbg2" style={{background:'rgba(248,113,113,.1)',color:'#f87171',borderColor:'rgba(248,113,113,.2)'}}>{p.blood_group}</span>:<span style={{color:'#334155'}}>—</span>}</td>
                  <td style={{color:'#94a3b8',fontSize:12}}>{ageFrom(p.date_of_birth)??'—'}{ageFrom(p.date_of_birth)?'y':''}</td>
                  <td style={{color:'#94a3b8',fontSize:12}}>{p.city||'—'}</td>
                  <td><span className="dbg2" style={{background:sb.bg,color:sb.c,borderColor:sb.b}}>{p.status}</span></td>
                  <td><div style={{display:'flex',gap:4}}>{(p.allergies?.length>0)&&<span className="dbg2" style={{background:'rgba(251,146,60,.1)',color:'#fb923c',borderColor:'rgba(251,146,60,.2)'}}>⚠ {p.allergies.length}</span>}{(p.conditions?.length>0)&&<span className="dbg2" style={{background:'rgba(59,130,246,.1)',color:'#60a5fa',borderColor:'rgba(59,130,246,.2)'}}>♥ {p.conditions.length}</span>}{!p.allergies?.length&&!p.conditions?.length&&<span style={{color:'#334155',fontSize:10}}>—</span>}</div></td>
                  <td style={{color:'#475569',fontSize:10}}>{fDate(p.created_at)}</td>
                  <td><div style={{display:'flex',gap:5}} onClick={e=>e.stopPropagation()}><button className="db dbg" style={{padding:'3px 8px',fontSize:11}} onClick={()=>onEdit(p)}>Edit</button><button className="db dbd" style={{padding:'3px 7px',fontSize:11}} onClick={()=>onDel(p)}><Trash2 size={10}/></button></div></td>
                </tr>
              );})}
            </tbody>
          </table>
        </div>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'10px 14px',borderTop:'1px solid rgba(255,255,255,.05)'}}>
          <span style={{fontSize:11,color:'#475569'}}>Showing {Math.min(pg*pageSize+1,total)}–{Math.min((pg+1)*pageSize,total)} of <strong style={{color:'#94a3b8'}}>{total}</strong></span>
          <div style={{display:'flex',gap:6}}>
            <button className="db dbg" style={{padding:'4px 9px',fontSize:11}} disabled={pg===0} onClick={()=>setPg((p:number)=>p-1)}>← Prev</button>
            <button className="db dbg" style={{padding:'4px 9px',fontSize:11}} disabled={(pg+1)*pageSize>=total} onClick={()=>setPg((p:number)=>p+1)}>Next →</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Folders({pts,fSearch,setFSearch,openF,toggle,onOpen}:any){
  const filtered=(pts as Patient[]).filter((p:Patient)=>!fSearch||p.full_name.toLowerCase().includes(fSearch.toLowerCase())||p.patient_code.toLowerCase().includes(fSearch.toLowerCase()));
  return(
    <div>
      <div style={{marginBottom:14}}><span style={{fontSize:14,fontWeight:700,color:'#e2e8f0'}}>Patient Folders <span style={{fontSize:12,fontWeight:400,color:'#475569'}}>({filtered.length})</span></span></div>
      <div className="dc">
        <div style={{padding:'12px 16px',borderBottom:'1px solid rgba(255,255,255,.06)'}}><div style={{position:'relative'}}><Search size={13} color="#475569" style={{position:'absolute',left:9,top:'50%',transform:'translateY(-50%)',pointerEvents:'none'}}/><input className="di" style={{paddingLeft:28}} placeholder="Search folders…" value={fSearch} onChange={e=>setFSearch(e.target.value)}/></div></div>
        <div style={{padding:14,display:'flex',flexDirection:'column',gap:5}}>
          {filtered.map((p:Patient)=>{const isO=openF.has(p.id);const sb=SBG(p.status);return(
            <div key={p.id} style={{background:isO?'rgba(20,184,166,.04)':'rgba(255,255,255,.02)',border:`1px solid ${isO?'rgba(20,184,166,.2)':'rgba(255,255,255,.07)'}`,borderRadius:10,overflow:'hidden'}}>
              <div style={{display:'flex',alignItems:'center',gap:9,padding:'9px 13px',cursor:'pointer'}} onClick={()=>toggle(p.id)}>
                <div style={{width:24,height:24,borderRadius:6,background:isO?'rgba(20,184,166,.15)':'rgba(255,255,255,.05)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}><FolderOpen size={11} color={isO?'#14b8a6':'#64748b'}/></div>
                <div style={{width:22,height:22,borderRadius:6,background:`${avColor(p.full_name)}20`,color:avColor(p.full_name),display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:9,flexShrink:0}}>{ini(p.full_name)}</div>
                <span style={{flex:1,fontSize:12,fontWeight:600,color:'#e2e8f0',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{p.full_name}</span>
                <span style={{fontFamily:'JetBrains Mono,monospace',fontSize:10,color:'#475569'}}>{p.patient_code}</span>
                <span className="dbg2" style={{background:sb.bg,color:sb.c,borderColor:sb.b}}>{p.status}</span>
                <ChevronRight size={12} color="#475569" style={{transform:isO?'rotate(90deg)':'none',transition:'transform .2s',flexShrink:0}}/>
              </div>
              {isO&&<div style={{borderTop:'1px solid rgba(255,255,255,.06)',padding:'10px 13px',display:'flex',alignItems:'center',justifyContent:'space-between'}}>
                <span style={{fontSize:11,color:'#475569'}}>Open full record to browse hospital entries</span>
                <button className="db dbp" style={{padding:'4px 10px',fontSize:11}} onClick={()=>onOpen(p)}>Open Full Record →</button>
              </div>}
            </div>
          );})}
        </div>
      </div>
    </div>
  );
}

function Appts({appts,pts,onSchedule,onMark}:any){
  const all=appts as Appointment[];
  const upcoming=all.filter((a:Appointment)=>!['completed','cancelled','no-show'].includes(a.status));
  const past=[...all].filter((a:Appointment)=>['completed','cancelled','no-show'].includes(a.status)).sort((a,b)=>new Date(b.appointment_date).getTime()-new Date(a.appointment_date).getTime()).slice(0,20);
  return(
    <div>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:14}}><span style={{fontSize:14,fontWeight:700,color:'#e2e8f0'}}>Appointments</span><button className="db dbp" onClick={onSchedule}><Plus size={13}/>Schedule</button></div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
        <div className="dc"><div style={{padding:'11px 14px',borderBottom:'1px solid rgba(255,255,255,.06)',display:'flex',alignItems:'center',justifyContent:'space-between'}}><span style={{fontSize:12,fontWeight:600,color:'#e2e8f0'}}>Upcoming</span><span className="dbg2" style={{background:'rgba(20,184,166,.1)',color:'#14b8a6',borderColor:'rgba(20,184,166,.2)'}}>{upcoming.length}</span></div>
          {upcoming.length?upcoming.map((a:Appointment)=>(
            <div key={a.id} className="dr2" style={{cursor:'default'}}><div style={{width:7,height:7,borderRadius:'50%',background:'#14b8a6',flexShrink:0}}/><div style={{minWidth:85}}><div style={{fontSize:11,fontWeight:600,color:'#e2e8f0'}}>{fDate(a.appointment_date)}</div><div style={{fontSize:10,color:'#475569'}}>{a.appointment_time||'—'}</div></div><div style={{flex:1,minWidth:0}}><div style={{fontSize:12,fontWeight:600,color:'#e2e8f0',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{a.patient_name}</div><div style={{fontSize:10,color:'#475569',textTransform:'capitalize'}}>{a.appointment_type}</div></div><button className="db dbg" style={{padding:'3px 7px',fontSize:10}} onClick={()=>onMark(a.id,'completed')}>Done</button></div>
          )):<div style={{padding:'32px 20px',textAlign:'center',color:'#475569',fontSize:12}}>All clear!</div>}
        </div>
        <div className="dc"><div style={{padding:'11px 14px',borderBottom:'1px solid rgba(255,255,255,.06)'}}><span style={{fontSize:12,fontWeight:600,color:'#e2e8f0'}}>Recent History</span></div>
          {past.length?past.map((a:Appointment)=>(
            <div key={a.id} className="dr2" style={{cursor:'default'}}><div style={{width:7,height:7,borderRadius:'50%',background:a.status==='completed'?'#4ade80':'#64748b',flexShrink:0}}/><div style={{minWidth:85}}><div style={{fontSize:11,fontWeight:600,color:'#e2e8f0'}}>{fDate(a.appointment_date)}</div><div style={{fontSize:10,color:'#475569'}}>{a.appointment_time||'—'}</div></div><div style={{flex:1,minWidth:0}}><div style={{fontSize:12,fontWeight:600,color:'#e2e8f0',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{a.patient_name}</div><div style={{fontSize:10,color:'#475569',textTransform:'capitalize'}}>{a.appointment_type}</div></div><span className="dbg2" style={{background:a.status==='completed'?'rgba(74,222,128,.1)':'rgba(100,116,139,.1)',color:a.status==='completed'?'#4ade80':'#94a3b8',borderColor:a.status==='completed'?'rgba(74,222,128,.2)':'rgba(100,116,139,.2)'}}>{a.status}</span></div>
          )):<div style={{padding:'32px 20px',textAlign:'center',color:'#475569',fontSize:12}}>No history</div>}
        </div>
      </div>
    </div>
  );
}

function Analytics({pts}:{pts:Patient[]}){
  const cc:Record<string,number>={};pts.forEach(p=>p.conditions?.forEach(c=>{cc[c]=(cc[c]||0)+1;}));
  const top=Object.entries(cc).sort((a,b)=>b[1]-a[1]).slice(0,8);const mx=top[0]?.[1]||1;
  const bc:Record<string,number>={};pts.forEach(p=>{if(p.blood_group)bc[p.blood_group]=(bc[p.blood_group]||0)+1;});
  const ag:{[k:string]:number}={'0–17':0,'18–34':0,'35–49':0,'50–64':0,'65+':0};
  pts.forEach(p=>{const a=ageFrom(p.date_of_birth);if(a===null)return;if(a<18)ag['0–17']++;else if(a<35)ag['18–34']++;else if(a<50)ag['35–49']++;else if(a<65)ag['50–64']++;else ag['65+']++;});
  const mxA=Math.max(...Object.values(ag),1);
  return(
    <div>
      <div style={{fontSize:14,fontWeight:700,color:'#e2e8f0',marginBottom:16,display:'flex',alignItems:'center',gap:7}}><BarChart3 size={14} color="#475569"/>Analytics</div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
        <div className="dc"><div style={{padding:'11px 14px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:12,fontWeight:600,color:'#e2e8f0'}}>Top Conditions</div><div style={{padding:16}}>{top.map(([c,n])=>(<div key={c} style={{marginBottom:9}}><div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}><span style={{fontSize:11,color:'#e2e8f0'}}>{c}</span><span style={{fontSize:10,color:'#475569'}}>{n}</span></div><div style={{height:4,background:'rgba(255,255,255,.05)',borderRadius:2}}><div style={{height:'100%',width:`${(n/mx*100).toFixed(1)}%`,background:'#3b82f6',borderRadius:2}}/></div></div>))}</div></div>
        <div className="dc"><div style={{padding:'11px 14px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:12,fontWeight:600,color:'#e2e8f0'}}>Blood Groups</div><div style={{padding:16,display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:8}}>{Object.entries(bc).map(([b,n])=>(<div key={b} style={{textAlign:'center',background:'rgba(248,113,113,.08)',border:'1px solid rgba(248,113,113,.15)',borderRadius:10,padding:'9px 5px'}}><div style={{fontSize:15,fontWeight:800,color:'#f87171'}}>{b}</div><div style={{fontSize:10,color:'#475569',marginTop:2}}>{n}</div></div>))}</div></div>
        <div className="dc"><div style={{padding:'11px 14px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:12,fontWeight:600,color:'#e2e8f0'}}>Age Distribution</div><div style={{padding:16,display:'flex',alignItems:'flex-end',gap:10,height:110}}>{Object.entries(ag).map(([g,n])=>(<div key={g} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:4}}><span style={{fontSize:10,color:'#475569'}}>{n}</span><div style={{width:'100%',background:'#14b8a6',borderRadius:'4px 4px 0 0',height:`${(n/mxA*72).toFixed(1)}px`,minHeight:3}}/><span style={{fontSize:9,color:'#475569',whiteSpace:'nowrap'}}>{g}</span></div>))}</div></div>
        <div className="dc"><div style={{padding:'11px 14px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:12,fontWeight:600,color:'#e2e8f0'}}>Patient Status</div><div style={{padding:16,display:'flex',flexDirection:'column',gap:10}}>{[{lbl:'Active',val:pts.filter(p=>p.status==='active').length,c:'#4ade80'},{lbl:'Inactive',val:pts.filter(p=>p.status==='inactive').length,c:'#94a3b8'},{lbl:'Critical',val:pts.filter(p=>p.status==='critical').length,c:'#f87171'}].map(s=>(<div key={s.lbl}><div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}><span style={{fontSize:11,color:'#e2e8f0'}}>{s.lbl}</span><span style={{fontSize:10,color:'#475569'}}>{s.val}</span></div><div style={{height:5,background:'rgba(255,255,255,.05)',borderRadius:3}}><div style={{height:'100%',width:`${pts.length?(s.val/pts.length*100).toFixed(1):0}%`,background:s.c,borderRadius:3}}/></div></div>))}</div></div>
      </div>
    </div>
  );
}

function Profile({drP,stats,userId,onRefresh}:any){
  const[ed,setEd]=useState(false);const[form,setForm]=useState<Partial<DoctorProfile>>(drP||{});const[saving,setSaving]=useState(false);
  const save=async()=>{setSaving(true);const{error}=await supabase.from('doctor_profiles').upsert(form);setSaving(false);if(error)toast.error(error.message);else{toast.success('Saved');setEd(false);onRefresh();}};
  return(
    <div style={{maxWidth:560}}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:18}}><span style={{fontSize:14,fontWeight:700,color:'#e2e8f0'}}>My Profile</span>{!ed?<button className="db dbg" onClick={()=>setEd(true)}><Edit3 size={12}/>Edit</button>:<div style={{display:'flex',gap:7}}><button className="db dbg" onClick={()=>{setEd(false);setForm(drP);}}>Cancel</button><button className="db dbp" disabled={saving} onClick={save}>{saving?<Loader2 size={12} style={{animation:'spin2 .7s linear infinite'}}/>:<Save size={12}/>}Save</button></div>}</div>
      <div style={{background:'linear-gradient(135deg,rgba(20,184,166,.15),rgba(14,165,233,.08))',border:'1px solid rgba(20,184,166,.2)',borderRadius:16,padding:20,marginBottom:16}}>
        <div style={{width:50,height:50,borderRadius:13,background:'linear-gradient(135deg,#14b8a6,#0ea5e9)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:18,fontWeight:800,color:'#fff',marginBottom:12}}>{ini(drP?.full_name||'DR')}</div>
        <div style={{fontSize:18,fontWeight:800,color:'#f1f5f9'}}>Dr. {drP?.full_name}</div>
        <div style={{fontSize:10,fontFamily:'JetBrains Mono,monospace',color:'#14b8a6',marginTop:2}}>{drP?.license_number}</div>
        <div style={{display:'flex',gap:12,marginTop:9,flexWrap:'wrap'}}>{drP?.specialization&&<span style={{fontSize:11,color:'#94a3b8'}}>✦ {drP.specialization}</span>}{drP?.hospital_affiliation&&<span style={{fontSize:11,color:'#94a3b8'}}>🏥 {drP.hospital_affiliation}</span>}</div>
      </div>
      <div className="dc"><div style={{padding:'11px 14px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:12,fontWeight:600,color:'#e2e8f0'}}>Professional Details</div>
        <div style={{padding:16,display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
          {(['full_name','specialization','hospital_affiliation','license_number','phone'] as (keyof DoctorProfile)[]).map(k=>(
            <div key={k}><div className="il2">{k.replace(/_/g,' ')}</div>{ed?<input className="di" value={(form as any)[k]||''} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}/>:<div className="iv2">{(drP as any)?.[k]||'—'}</div>}</div>
          ))}
          <div><div className="il2">Total Patients</div><div className="iv2">{stats.total}</div></div>
        </div>
      </div>
    </div>
  );
}

function PtDetail({pt,tab,onTab,hosps,vitals,appts,files,loading,openF,toggleF,onBack,onEdit,onEntry,onHosp,onVitals,onAppt,onUpload,dn}:any){
  const p:Patient=pt;const a=ageFrom(p.date_of_birth);
  const allE=(hosps as Hospital[]).flatMap(h=>(h.entries||[]).map(e=>({...e,hospital:h.name})));
  const sorted=[...allE].sort((a:any,b:any)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
  const sb=SBG(p.status);
  const tabs=[{id:'info',lbl:'Overview'},{id:'records',lbl:'Records'},{id:'vitals',lbl:'Vitals'},{id:'timeline',lbl:'Timeline'},{id:'appts',lbl:'Appointments'},{id:'files',lbl:'Files'}];
  return(
    <div>
      <button className="db dbg" style={{marginBottom:16}} onClick={onBack}>← Back</button>
      <div style={{display:'grid',gridTemplateColumns:'288px 1fr',gap:18,alignItems:'start'}}>
        <div style={{display:'flex',flexDirection:'column',gap:14}}>
          <div style={{background:'linear-gradient(135deg,rgba(20,184,166,.1),rgba(14,165,233,.06))',border:'1px solid rgba(20,184,166,.14)',borderRadius:16,padding:18,position:'relative'}}>
            {p.blood_group&&<div style={{position:'absolute',right:13,top:13,background:'rgba(248,113,113,.1)',border:'1px solid rgba(248,113,113,.2)',borderRadius:10,padding:'5px 10px',textAlign:'center'}}><div style={{fontSize:9,textTransform:'uppercase',letterSpacing:'.07em',color:'#64748b'}}>Blood</div><div style={{fontSize:19,fontWeight:800,color:'#f87171',lineHeight:1.2}}>{p.blood_group}</div></div>}
            <div style={{width:48,height:48,borderRadius:13,background:'linear-gradient(135deg,#14b8a6,#0ea5e9)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:17,fontWeight:800,color:'#fff',marginBottom:11}}>{ini(p.full_name)}</div>
            <div style={{fontSize:17,fontWeight:800,color:'#f1f5f9',letterSpacing:'-.3px'}}>{p.full_name}</div>
            <div style={{fontSize:10,fontFamily:'JetBrains Mono,monospace',color:'#14b8a6',marginTop:2}}>{p.patient_code}</div>
            {p.linking_id&&<div style={{fontSize:10,fontFamily:'JetBrains Mono,monospace',color:'#fbbf24',marginTop:2}}>🔗 {p.linking_id}</div>}
            {!p.linking_id&&!p.user_id&&<div style={{fontSize:10,color:'#475569',marginTop:2}}>Not linked to patient account</div>}
            {p.user_id&&!p.linking_id&&<div style={{fontSize:10,color:'#4ade80',marginTop:2}}>✓ Account linked</div>}
            <div style={{display:'flex',gap:9,marginTop:8,flexWrap:'wrap'}}>{p.gender&&<span style={{fontSize:10,color:'#94a3b8'}}>{p.gender}</span>}{a!==null&&<span style={{fontSize:10,color:'#94a3b8'}}>{a} yrs</span>}{p.city&&<span style={{fontSize:10,color:'#94a3b8'}}>{p.city}</span>}</div>
            <div style={{marginTop:9,display:'flex',gap:5,flexWrap:'wrap'}}><span className="dbg2" style={{background:sb.bg,color:sb.c,borderColor:sb.b}}>{p.status}</span>{p.insurance_provider&&<span className="dbg2" style={{background:'rgba(255,255,255,.05)',color:'#94a3b8',borderColor:'rgba(255,255,255,.08)'}}>{p.insurance_provider}</span>}</div>
            <div style={{marginTop:12,display:'flex',gap:5,flexWrap:'wrap'}}>
              <button className="db dbp" style={{padding:'4px 9px',fontSize:11}} onClick={()=>onEntry(hosps[0]?.id||'')}>+ Entry</button>
              <button className="db dbg" style={{padding:'4px 9px',fontSize:11}} onClick={onVitals}>+ Vitals</button>
              <button className="db dbg" style={{padding:'4px 9px',fontSize:11}} onClick={onEdit}>Edit</button>
              <button className="db dbg" style={{padding:'4px 9px',fontSize:11}} onClick={onHosp}>+ Hospital</button>
              <button className="db dbg" style={{padding:'4px 9px',fontSize:11}} onClick={onUpload}>+ File</button>
            </div>
          </div>
          <div className="dc"><div style={{padding:'10px 13px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:11,fontWeight:600,color:'#94a3b8'}}>Patient Details</div><div style={{padding:13,display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>{[['DOB',fDate(p.date_of_birth)],['Phone',p.phone||'—'],['Weight',p.weight_kg?p.weight_kg+'kg':'—'],['Height',p.height_cm?p.height_cm+'cm':'—'],['Insurance',p.insurance_provider||'—'],['Emergency',p.emergency_name||'—']].map(([l,v])=>(<div key={l}><div className="il2">{l}</div><div className="iv2">{v}</div></div>))}</div></div>
          {p.allergies?.length>0&&<div className="dc" style={{borderColor:'rgba(248,113,113,.2)'}}><div style={{padding:'10px 13px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:11,fontWeight:600,color:'#fb923c',display:'flex',alignItems:'center',gap:5}}><AlertTriangle size={11}/>Allergies</div><div style={{padding:'9px 13px',display:'flex',flexWrap:'wrap',gap:5}}>{p.allergies.map((a:string)=><span key={a} className="dbg2" style={{background:'rgba(251,146,60,.1)',color:'#fb923c',borderColor:'rgba(251,146,60,.2)'}}>{a}</span>)}</div></div>}
          {p.conditions?.length>0&&<div className="dc" style={{borderColor:'rgba(59,130,246,.2)'}}><div style={{padding:'10px 13px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:11,fontWeight:600,color:'#60a5fa',display:'flex',alignItems:'center',gap:5}}><HeartPulse size={11}/>Conditions</div><div style={{padding:'9px 13px',display:'flex',flexWrap:'wrap',gap:5}}>{p.conditions.map((c:string)=><span key={c} className="dbg2" style={{background:'rgba(59,130,246,.1)',color:'#60a5fa',borderColor:'rgba(59,130,246,.2)'}}>{c}</span>)}</div></div>}
          {p.medications?.length>0&&<div className="dc"><div style={{padding:'10px 13px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:11,fontWeight:600,color:'#94a3b8'}}>Medications</div><div style={{padding:'9px 13px',display:'flex',flexWrap:'wrap',gap:5}}>{p.medications.map((m:string)=><span key={m} className="dbg2" style={{background:'rgba(20,184,166,.1)',color:'#14b8a6',borderColor:'rgba(20,184,166,.2)'}}>{m}</span>)}</div></div>}
        </div>
        <div>
          <div style={{display:'flex',gap:1,padding:3,background:'rgba(255,255,255,.04)',borderRadius:11,marginBottom:16,border:'1px solid rgba(255,255,255,.06)'}}>
            {tabs.map(t=><button key={t.id} onClick={()=>onTab(t.id)} style={{flex:1,padding:'7px 7px',borderRadius:8,border:'none',cursor:'pointer',fontSize:11,fontWeight:600,fontFamily:'inherit',transition:'all .15s',background:tab===t.id?'#1c2333':'none',color:tab===t.id?'#14b8a6':'#64748b',boxShadow:tab===t.id?'0 1px 4px rgba(0,0,0,.3)':'none'}}>{t.lbl}</button>)}
          </div>
          {loading&&<div style={{padding:40,display:'flex',justifyContent:'center'}}><Loader2 size={22} color="#14b8a6" style={{animation:'spin2 .7s linear infinite'}}/></div>}
          {!loading&&tab==='info'&&<>
            <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:8,marginBottom:16}}>{[['Weight',p.weight_kg?`${p.weight_kg}kg`:'—'],['Height',p.height_cm?`${p.height_cm}cm`:'—'],['Age',a?`${a}y`:'—'],['BMI',p.weight_kg&&p.height_cm?(p.weight_kg/((p.height_cm/100)**2)).toFixed(1):'—'],['Blood',p.blood_group||'—'],['Status',p.status]].map(([l,v])=>(<div key={l} style={{background:'rgba(255,255,255,.03)',border:'1px solid rgba(255,255,255,.07)',borderRadius:9,padding:10}}><div className="il2">{l}</div><div style={{fontSize:16,fontWeight:800,color:'#f1f5f9',lineHeight:1,textTransform:'capitalize'}}>{v}</div></div>))}</div>
            {p.emergency_name&&<div className="dc"><div style={{padding:'10px 13px',borderBottom:'1px solid rgba(255,255,255,.06)',fontSize:11,fontWeight:600,color:'#94a3b8'}}>Emergency Contact</div><div style={{padding:13,display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:10}}><div><div className="il2">Name</div><div className="iv2">{p.emergency_name}</div></div><div><div className="il2">Relation</div><div className="iv2">{p.emergency_relation||'—'}</div></div><div><div className="il2">Phone</div><div className="iv2">{p.emergency_phone||'—'}</div></div></div></div>}
            {p.notes&&<div className="dc" style={{marginTop:14,padding:13,fontSize:11,color:'#94a3b8',lineHeight:1.6}}>{p.notes}</div>}
          </>}
          {!loading&&tab==='records'&&<div>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:13}}><span style={{fontSize:12,fontWeight:700,color:'#e2e8f0'}}>Hospital Records</span><div style={{display:'flex',gap:6}}><button className="db dbg" style={{padding:'4px 9px',fontSize:11}} onClick={onHosp}>+ Hospital</button><button className="db dbp" style={{padding:'4px 9px',fontSize:11}} onClick={()=>onEntry(hosps[0]?.id||'')}>+ Entry</button></div></div>
            {hosps.length?(hosps as Hospital[]).map((h:Hospital)=>{const isO=openF.has(h.id);return(
              <div key={h.id} className="dc" style={{marginBottom:10,borderColor:isO?'rgba(20,184,166,.2)':'rgba(255,255,255,.07)'}}>
                <div style={{display:'flex',alignItems:'center',gap:9,padding:'9px 13px',cursor:'pointer'}} onClick={()=>toggleF(h.id)}>
                  <Building2 size={12} color="#64748b"/><span style={{flex:1,fontSize:12,fontWeight:600,color:'#e2e8f0'}}>{h.name}</span>
                  <span className="dbg2" style={{background:'rgba(255,255,255,.05)',color:'#94a3b8',borderColor:'rgba(255,255,255,.08)'}}>{h.entries?.length||0}</span>
                  <button className="db dbp" style={{padding:'2px 7px',fontSize:11}} onClick={e=>{e.stopPropagation();onEntry(h.id);}}>+ Entry</button>
                  <ChevronRight size={12} color="#475569" style={{transform:isO?'rotate(90deg)':'none',transition:'transform .2s'}}/>
                </div>
                {isO&&<div style={{borderTop:'1px solid rgba(255,255,255,.06)',padding:'9px 13px',display:'flex',flexDirection:'column',gap:6}}>
                  {h.entries?.length?(h.entries||[]).map((e:Entry)=>(
                    <div key={e.id} className="ec2"><div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}}><div style={{width:6,height:6,borderRadius:'50%',background:ec(e.entry_type),flexShrink:0}}/><span style={{fontSize:12,fontWeight:600,color:'#e2e8f0'}}>{e.title}</span><span className="dbg2" style={{background:`${ec(e.entry_type)}15`,color:ec(e.entry_type),borderColor:`${ec(e.entry_type)}25`}}>{e.entry_type.replace('_',' ')}</span><span style={{fontSize:10,color:'#475569'}}>{fDate(e.created_at)}</span></div>{e.content&&<div style={{marginTop:6,padding:'6px 8px',background:'rgba(255,255,255,.03)',border:'1px solid rgba(255,255,255,.06)',borderRadius:7,fontSize:11,color:'#94a3b8',lineHeight:1.6}}>{e.content}</div>}</div>
                  )):<div style={{color:'#475569',fontSize:11,padding:'4px 0'}}>No entries yet</div>}
                </div>}
              </div>
            );}): <div style={{padding:'40px 20px',textAlign:'center',color:'#475569',fontSize:12}}>No hospital records yet<br/><button className="db dbp" style={{marginTop:10}} onClick={onHosp}>+ Add Hospital</button></div>}
          </div>}
          {!loading&&tab==='vitals'&&<div>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:13}}><span style={{fontSize:12,fontWeight:700,color:'#e2e8f0'}}>Vitals History</span><button className="db dbp" style={{padding:'4px 9px',fontSize:11}} onClick={onVitals}>+ Record</button></div>
            {vitals.length?<div className="dc" style={{overflowX:'auto'}}><table className="dt2" style={{width:'100%',borderCollapse:'collapse'}}><thead><tr><th>Date</th><th>BP</th><th>HR</th><th>Temp</th><th>O₂</th><th>Glucose</th></tr></thead><tbody>{vitals.map((v:Vital)=>(<tr key={v.id}><td style={{fontSize:11,color:'#94a3b8'}}>{fDate(v.recorded_at)}</td><td><span style={{fontSize:11,fontWeight:600,color:v.blood_pressure_sys&&v.blood_pressure_sys>140?'#f87171':'#e2e8f0'}}>{v.blood_pressure_sys}/{v.blood_pressure_dia}</span></td><td><span style={{fontSize:11,fontWeight:600,color:v.heart_rate&&(v.heart_rate>100||v.heart_rate<55)?'#fb923c':'#e2e8f0'}}>{v.heart_rate}</span></td><td><span style={{fontSize:11,fontWeight:600,color:v.temperature&&v.temperature>37.8?'#fb923c':'#e2e8f0'}}>{v.temperature}°</span></td><td><span style={{fontSize:11,fontWeight:600,color:v.oxygen_sat&&v.oxygen_sat<95?'#f87171':'#e2e8f0'}}>{v.oxygen_sat}%</span></td><td><span style={{fontSize:11,fontWeight:600,color:v.glucose&&v.glucose>7?'#fbbf24':'#e2e8f0'}}>{v.glucose}</span></td></tr>))}</tbody></table></div>:<div style={{padding:'40px 20px',textAlign:'center',color:'#475569',fontSize:12}}>No vitals<br/><button className="db dbp" style={{marginTop:10}} onClick={onVitals}>+ Record Vitals</button></div>}
          </div>}
          {!loading&&tab==='timeline'&&<div>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:13}}><span style={{fontSize:12,fontWeight:700,color:'#e2e8f0'}}>Sequential Timeline</span><span className="dbg2" style={{background:'rgba(255,255,255,.05)',color:'#94a3b8',borderColor:'rgba(255,255,255,.08)'}}>{sorted.length} events</span></div>
            {sorted.length?<div style={{paddingLeft:20,position:'relative'}}><div style={{position:'absolute',left:5,top:8,bottom:8,width:1,background:'rgba(255,255,255,.08)'}}/>{sorted.map((e:any)=>(<div key={e.id} style={{position:'relative',marginBottom:10}}><div style={{position:'absolute',left:-19,top:12,width:8,height:8,borderRadius:'50%',background:ec(e.entry_type),border:'1.5px solid #161b27'}}/><div className="ec2"><div style={{display:'flex',alignItems:'center',gap:7,flexWrap:'wrap'}}><span style={{fontSize:12,fontWeight:600,color:'#e2e8f0'}}>{e.title}</span><span className="dbg2" style={{background:`${ec(e.entry_type)}15`,color:ec(e.entry_type),borderColor:`${ec(e.entry_type)}25`}}>{e.entry_type.replace('_',' ')}</span></div><div style={{fontSize:10,color:'#475569',marginTop:3,display:'flex',alignItems:'center',gap:7}}><Building2 size={10} color="#475569"/>{e.hospital} · {fDate(e.created_at)}</div>{e.content&&<div style={{marginTop:6,padding:'6px 8px',background:'rgba(255,255,255,.03)',border:'1px solid rgba(255,255,255,.06)',borderRadius:7,fontSize:11,color:'#94a3b8',lineHeight:1.6}}>{e.content}</div>}</div></div>))}</div>:<div style={{padding:'40px 20px',textAlign:'center',color:'#475569',fontSize:12}}>No entries yet</div>}
          </div>}
          {!loading&&tab==='files'&&<FilesTab files={files||[]} onUpload={onUpload} ptId={pt.id}/>}
          {!loading&&tab==='appts'&&<div>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:13}}><span style={{fontSize:12,fontWeight:700,color:'#e2e8f0'}}>Appointments</span><button className="db dbp" style={{padding:'4px 9px',fontSize:11}} onClick={onAppt}>+ Schedule</button></div>
            {appts.length?<div className="dc">{(appts as Appointment[]).map((a:Appointment)=>(<div key={a.id} className="dr2" style={{cursor:'default'}}><div style={{width:7,height:7,borderRadius:'50%',background:['upcoming','scheduled'].includes(a.status)?'#14b8a6':a.status==='completed'?'#4ade80':'#64748b',flexShrink:0}}/><div style={{minWidth:85}}><div style={{fontSize:11,fontWeight:600,color:'#e2e8f0'}}>{fDate(a.appointment_date)}</div><div style={{fontSize:10,color:'#475569'}}>{a.appointment_time||'—'}</div></div><div style={{flex:1}}><div style={{fontSize:12,fontWeight:500,color:'#e2e8f0',textTransform:'capitalize'}}>{a.appointment_type}</div>{a.reason&&<div style={{fontSize:10,color:'#475569'}}>{a.reason}</div>}</div><span className="dbg2" style={{background:'rgba(100,116,139,.1)',color:'#94a3b8',borderColor:'rgba(100,116,139,.2)'}}>{a.status}</span></div>))}</div>:<div style={{padding:'40px 20px',textAlign:'center',color:'#475569',fontSize:12}}>No appointments</div>}
          </div>}
        </div>
      </div>
    </div>
  );
}

function MW({title,onClose,children,footer}:{title:string;onClose:()=>void;children:React.ReactNode;footer:React.ReactNode}){
  return(<div className="mo2" onClick={onClose}><div className="mb2" onClick={e=>e.stopPropagation()}><div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'13px 17px',borderBottom:'1px solid rgba(255,255,255,.08)'}}><span style={{fontSize:14,fontWeight:700,color:'#f1f5f9'}}>{title}</span><button style={{width:27,height:27,borderRadius:7,border:'1px solid rgba(255,255,255,.08)',background:'rgba(255,255,255,.05)',cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',color:'#64748b'}} onClick={onClose}><X size={13}/></button></div><div style={{padding:17,display:'flex',flexDirection:'column',gap:12}}>{children}</div><div style={{padding:'11px 17px',borderTop:'1px solid rgba(255,255,255,.08)',display:'flex',gap:7,justifyContent:'flex-end'}}>{footer}</div></div></div>);
}
const FG=({label,children}:{label:string;children:React.ReactNode})=><div style={{display:'flex',flexDirection:'column',gap:4}}><label style={{fontSize:10,fontWeight:700,color:'#64748b',textTransform:'uppercase',letterSpacing:'.06em'}}>{label}</label>{children}</div>;
const FR=({children}:{children:React.ReactNode})=><div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:11}}>{children}</div>;

function PtModal({pt,onClose,onSaved,dId}:{pt?:Patient;onClose:()=>void;onSaved:()=>void;dId:string}){
  const isE=!!pt;
  const[f,setF]=useState({full_name:pt?.full_name||'',date_of_birth:pt?.date_of_birth||'',gender:pt?.gender||'',blood_group:pt?.blood_group||'',status:pt?.status||'active',phone:pt?.phone||'',city:pt?.city||'',weight_kg:pt?.weight_kg?.toString()||'',height_cm:pt?.height_cm?.toString()||'',allergies:pt?.allergies?.join(', ')||'',conditions:pt?.conditions?.join(', ')||'',medications:pt?.medications?.join(', ')||'',emergency_name:pt?.emergency_name||'',emergency_relation:pt?.emergency_relation||'',emergency_phone:pt?.emergency_phone||'',insurance_provider:pt?.insurance_provider||'',notes:pt?.notes||'',patient_uid:''});
  const[saving,setSaving]=useState(false);
  const set=(k:string,v:string)=>setF(p=>({...p,[k]:v}));
  const parse=(s:string)=>s.split(',').map(x=>x.trim()).filter(Boolean);
  const save=async()=>{if(!f.full_name.trim()){toast.error('Full name required');return;}setSaving(true);
    // Generate linking_id: first+last initial + phone e.g. "Manthan Nalavade" 9158294146 → "MN-9158294146"
    const nameParts = f.full_name.trim().split(/\s+/);
    const initials = nameParts.length>=2
      ? (nameParts[0][0]+nameParts[nameParts.length-1][0]).toUpperCase()
      : nameParts[0].substring(0,2).toUpperCase();
    const phoneClean = (f.phone||'').replace(/[^0-9]/g,'');
    const linking_id = phoneClean ? `${initials}-${phoneClean}` : null;

    // Resolve patient_uid input → auth user_id
    // The patient enters their linking_id (e.g. MN-9158294146) in the patient portal
    // Doctor enters that same ID here to link the accounts
    let user_id:string|null = null;
    const uidInput = (f.patient_uid||'').trim();
    if (uidInput) {
      // Try matching by linking_id first (same format: XX-phone)
      const { data: byLink } = await supabase
        .from('patient_profiles')
        .select('id,phone,full_name')
        .eq('login_id', uidInput)
        .single();
      if (byLink) {
        user_id = byLink.id;
      } else {
        // Try matching by the computed linking_id format against patient_profiles
        // Patient's linking_id = initials(full_name) + phone from patient_profiles
        // Search all patient_profiles and find the one whose computed id matches
        const { data: allProfiles } = await supabase
          .from('patient_profiles')
          .select('id,full_name,phone');
        if (allProfiles) {
          const match = allProfiles.find((p:any) => {
            if (!p.full_name || !p.phone) return false;
            const pts = p.full_name.trim().split(/\s+/);
            const ini = pts.length>=2 ? (pts[0][0]+pts[pts.length-1][0]).toUpperCase() : pts[0].substring(0,2).toUpperCase();
            const ph = (p.phone||'').replace(/[^0-9]/g,'');
            return ph && `${ini}-${ph}` === uidInput;
          });
          if (match) user_id = match.id;
        }
        // Also try email match as fallback
        if (!user_id) {
          const { data: byEmail } = await supabase
            .from('patient_profiles')
            .select('id')
            .eq('email', uidInput)
            .single();
          if (byEmail) user_id = byEmail.id;
        }
      }
      if (!user_id) { toast.error('No patient account found with that ID. Ask the patient to check their Linking ID in My Profile.'); setSaving(false); return; }
    }

    const payload:any={full_name:f.full_name,date_of_birth:f.date_of_birth||null,gender:f.gender||null,blood_group:f.blood_group||null,status:f.status,phone:f.phone||null,city:f.city||null,weight_kg:f.weight_kg?+f.weight_kg:null,height_cm:f.height_cm?+f.height_cm:null,allergies:parse(f.allergies),conditions:parse(f.conditions),medications:parse(f.medications),emergency_name:f.emergency_name||null,emergency_relation:f.emergency_relation||null,emergency_phone:f.emergency_phone||null,insurance_provider:f.insurance_provider||null,notes:f.notes||null,linking_id};
    if(user_id) payload.user_id = user_id;
    const{error}=isE?await supabase.from('patients').update(payload).eq('id',pt!.id):(payload.created_by_doctor=dId,await supabase.from('patients').insert([payload]));
    setSaving(false);if(error)toast.error(error.message);else onSaved();};
  return(<MW title={isE?'Edit Patient':'Register New Patient'} onClose={onClose} footer={<><button className="db dbg" onClick={onClose}>Cancel</button><button className="db dbp" disabled={saving} onClick={save}>{saving?<Loader2 size={12} style={{animation:'spin2 .7s linear infinite'}}/>:<Save size={12}/>}{isE?'Save':'Register'}</button></>}>
    <FR><FG label="Full Name *"><input className="di" value={f.full_name} onChange={e=>set('full_name',e.target.value)} placeholder="John Smith"/></FG><FG label="Status"><select className="ds" value={f.status} onChange={e=>set('status',e.target.value)}><option value="active">Active</option><option value="inactive">Inactive</option><option value="critical">Critical</option></select></FG></FR>
    <FR><FG label="Date of Birth"><input className="di" type="date" value={f.date_of_birth} onChange={e=>set('date_of_birth',e.target.value)}/></FG><FG label="Gender"><select className="ds" value={f.gender} onChange={e=>set('gender',e.target.value)}><option value="">—</option><option>Male</option><option>Female</option><option>Non-binary</option></select></FG></FR>
    <FR><FG label="Blood Group"><select className="ds" value={f.blood_group} onChange={e=>set('blood_group',e.target.value)}><option value="">—</option>{['A+','A-','B+','B-','AB+','AB-','O+','O-'].map(b=><option key={b}>{b}</option>)}</select></FG><FG label="Phone"><input className="di" value={f.phone} onChange={e=>set('phone',e.target.value)} placeholder="+1 555-0000"/></FG></FR>
    <FR><FG label="City"><input className="di" value={f.city} onChange={e=>set('city',e.target.value)} placeholder="New York"/></FG><FG label="Insurance"><input className="di" value={f.insurance_provider} onChange={e=>set('insurance_provider',e.target.value)} placeholder="Blue Cross"/></FG></FR>
    <FR><FG label="Weight (kg)"><input className="di" type="number" value={f.weight_kg} onChange={e=>set('weight_kg',e.target.value)} placeholder="70"/></FG><FG label="Height (cm)"><input className="di" type="number" value={f.height_cm} onChange={e=>set('height_cm',e.target.value)} placeholder="175"/></FG></FR>
    <FG label="Allergies (comma-sep)"><input className="di" value={f.allergies} onChange={e=>set('allergies',e.target.value)} placeholder="Penicillin, Peanuts"/></FG>
    <FG label="Conditions (comma-sep)"><input className="di" value={f.conditions} onChange={e=>set('conditions',e.target.value)} placeholder="Hypertension, Diabetes"/></FG>
    <FG label="Medications"><input className="di" value={f.medications} onChange={e=>set('medications',e.target.value)} placeholder="Metformin, Lisinopril"/></FG>
    <FR><FG label="Emergency Contact"><input className="di" value={f.emergency_name} onChange={e=>set('emergency_name',e.target.value)} placeholder="Jane Smith"/></FG><FG label="Relation"><input className="di" value={f.emergency_relation} onChange={e=>set('emergency_relation',e.target.value)} placeholder="Spouse"/></FG></FR>
    <FG label="Emergency Phone"><input className="di" value={f.emergency_phone} onChange={e=>set('emergency_phone',e.target.value)} placeholder="+1 555-0001"/></FG>
    <FG label="Notes"><textarea className="dt" value={f.notes} onChange={e=>set('notes',e.target.value)} placeholder="Clinical notes…"/></FG>
    <div style={{padding:'11px 13px',borderRadius:10,background:'rgba(20,184,166,.06)',border:'1px solid rgba(20,184,166,.15)'}}>
      <FG label="🔗 Link Patient Account (optional)">
        <input className="di" value={f.patient_uid} onChange={e=>set('patient_uid',e.target.value)} placeholder="e.g. MN-9158294146 (initials + phone)"/>
      </FG>
      <p style={{fontSize:10,color:'#475569',margin:'6px 0 0',lineHeight:1.5}}>Ask the patient for their <strong>Linking ID</strong> shown in their portal under <em>My Profile</em> or <em>Medical Record</em>. Format: <strong>Initials-Phone</strong> e.g. <code>MN-9158294146</code>. Once linked, the patient can view all their records from your system.</p>
    </div>
  </MW>);
}

function EntryModal({hospId,ptId,dn,onClose,onSaved}:{hospId:string;ptId:string;dn:string;onClose:()=>void;onSaved:()=>void}){
  const{user}=useAuth();const[f,setF]=useState({title:'',entry_type:'consultation',content:''});const[saving,setSaving]=useState(false);
  const save=async()=>{if(!f.title.trim()){toast.error('Title required');return;}setSaving(true);const{error}=await supabase.from('patient_hospital_entries').insert([{hospital_id:hospId,patient_id:ptId,created_by:user?.id,creator_name:dn,created_by_role:'doctor',entry_type:f.entry_type,title:f.title,content:f.content||null}]);setSaving(false);if(error)toast.error(error.message);else onSaved();};
  return(<MW title="Add Medical Entry" onClose={onClose} footer={<><button className="db dbg" onClick={onClose}>Cancel</button><button className="db dbp" disabled={saving} onClick={save}>{saving?<Loader2 size={12} style={{animation:'spin2 .7s linear infinite'}}/>:<Plus size={12}/>}Add</button></>}>
    <FR><FG label="Type"><select className="ds" value={f.entry_type} onChange={e=>setF(p=>({...p,entry_type:e.target.value}))}>{ETYPES.map(t=><option key={t} value={t}>{t.replace('_',' ')}</option>)}</select></FG><FG label="Date"><input className="di" type="date" defaultValue={todayStr()}/></FG></FR>
    <FG label="Title *"><input className="di" value={f.title} onChange={e=>setF(p=>({...p,title:e.target.value}))} placeholder="e.g. Annual Cardiac Checkup"/></FG>
    <FG label="Clinical Notes"><textarea className="dt" value={f.content} onChange={e=>setF(p=>({...p,content:e.target.value}))} placeholder="Findings, diagnosis, treatment plan…"/></FG>
  </MW>);
}

function HospModal({ptId,dId,onClose,onSaved}:{ptId:string;dId:string;onClose:()=>void;onSaved:()=>void}){
  const[f,setF]=useState({name:'',address:'',phone:'',notes:''});const[saving,setSaving]=useState(false);
  const save=async()=>{if(!f.name.trim()){toast.error('Name required');return;}setSaving(true);const{error}=await supabase.from('patient_hospitals').insert([{...f,patient_id:ptId,created_by:dId,created_by_role:'doctor',cover_color:'teal'}]);setSaving(false);if(error)toast.error(error.message);else onSaved();};
  return(<MW title="Add Hospital / Clinic" onClose={onClose} footer={<><button className="db dbg" onClick={onClose}>Cancel</button><button className="db dbp" disabled={saving} onClick={save}>{saving?<Loader2 size={12} style={{animation:'spin2 .7s linear infinite'}}/>:<Plus size={12}/>}Add</button></>}>
    <FG label="Hospital Name *"><input className="di" value={f.name} onChange={e=>setF(p=>({...p,name:e.target.value}))} placeholder="City General Hospital"/></FG>
    <FR><FG label="Address"><input className="di" value={f.address} onChange={e=>setF(p=>({...p,address:e.target.value}))} placeholder="123 Main St"/></FG><FG label="Phone"><input className="di" value={f.phone} onChange={e=>setF(p=>({...p,phone:e.target.value}))} placeholder="+1 555-0000"/></FG></FR>
    <FG label="Notes"><textarea className="dt" value={f.notes} onChange={e=>setF(p=>({...p,notes:e.target.value}))} placeholder="Notes…"/></FG>
  </MW>);
}

function ApptModal({pts,ptId,dn,onClose,onSaved}:{pts:Patient[];ptId?:string;dn:string;onClose:()=>void;onSaved:()=>void}){
  const[f,setF]=useState({patient_id:ptId||'',appointment_date:todayStr(),appointment_time:'09:00',appointment_type:'checkup',reason:'',notes:'',status:'upcoming'});const[saving,setSaving]=useState(false);
  const save=async()=>{if(!f.patient_id||!f.appointment_date){toast.error('Patient and date required');return;}setSaving(true);const pt=pts.find(p=>p.id===f.patient_id);const{error}=await supabase.from('appointments').insert([{...f,doctor_name:dn,patient_name:pt?.full_name||''}]);setSaving(false);if(error)toast.error(error.message);else onSaved();};
  return(<MW title="Schedule Appointment" onClose={onClose} footer={<><button className="db dbg" onClick={onClose}>Cancel</button><button className="db dbp" disabled={saving} onClick={save}>{saving?<Loader2 size={12} style={{animation:'spin2 .7s linear infinite'}}/>:<Calendar size={12}/>}Schedule</button></>}>
    <FG label="Patient *"><select className="ds" value={f.patient_id} onChange={e=>setF(p=>({...p,patient_id:e.target.value}))}><option value="">— Select patient —</option>{pts.map(p=><option key={p.id} value={p.id}>{p.full_name} ({p.patient_code})</option>)}</select></FG>
    <FR><FG label="Date *"><input className="di" type="date" value={f.appointment_date} onChange={e=>setF(p=>({...p,appointment_date:e.target.value}))}/></FG><FG label="Time *"><input className="di" type="time" value={f.appointment_time} onChange={e=>setF(p=>({...p,appointment_time:e.target.value}))}/></FG></FR>
    <FR><FG label="Type"><select className="ds" value={f.appointment_type} onChange={e=>setF(p=>({...p,appointment_type:e.target.value}))}>{ATYPES.map(t=><option key={t}>{t}</option>)}</select></FG><FG label="Status"><select className="ds" value={f.status} onChange={e=>setF(p=>({...p,status:e.target.value}))}><option value="upcoming">Upcoming</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></FG></FR>
    <FG label="Reason"><input className="di" value={f.reason} onChange={e=>setF(p=>({...p,reason:e.target.value}))} placeholder="Reason for visit"/></FG>
    <FG label="Notes"><textarea className="dt" value={f.notes} onChange={e=>setF(p=>({...p,notes:e.target.value}))} placeholder="Preparation instructions…"/></FG>
  </MW>);
}

function VitalsModal({ptId,dId,dn,onClose,onSaved}:{ptId:string;dId:string;dn:string;onClose:()=>void;onSaved:()=>void}){
  const[f,setF]=useState({sys:'',dia:'',hr:'',temp:'',o2:'',glucose:'',notes:''});const[saving,setSaving]=useState(false);
  const save=async()=>{setSaving(true);const{error}=await supabase.from('vitals').insert([{patient_id:ptId,recorded_by:dId,recorder_name:dn,blood_pressure_sys:f.sys?+f.sys:null,blood_pressure_dia:f.dia?+f.dia:null,heart_rate:f.hr?+f.hr:null,temperature:f.temp?+f.temp:null,oxygen_sat:f.o2?+f.o2:null,glucose:f.glucose?+f.glucose:null,notes:f.notes||null}]);setSaving(false);if(error)toast.error(error.message);else onSaved();};
  return(<MW title="Record Vitals" onClose={onClose} footer={<><button className="db dbg" onClick={onClose}>Cancel</button><button className="db dbp" disabled={saving} onClick={save}>{saving?<Loader2 size={12} style={{animation:'spin2 .7s linear infinite'}}/>:<Activity size={12}/>}Save</button></>}>
    <FR><FG label="Systolic (mmHg)"><input className="di" type="number" value={f.sys} onChange={e=>setF(p=>({...p,sys:e.target.value}))} placeholder="120"/></FG><FG label="Diastolic (mmHg)"><input className="di" type="number" value={f.dia} onChange={e=>setF(p=>({...p,dia:e.target.value}))} placeholder="80"/></FG></FR>
    <FR><FG label="Heart Rate (bpm)"><input className="di" type="number" value={f.hr} onChange={e=>setF(p=>({...p,hr:e.target.value}))} placeholder="72"/></FG><FG label="Temperature (°C)"><input className="di" type="number" step="0.1" value={f.temp} onChange={e=>setF(p=>({...p,temp:e.target.value}))} placeholder="37.0"/></FG></FR>
    <FR><FG label="O₂ Saturation (%)"><input className="di" type="number" value={f.o2} onChange={e=>setF(p=>({...p,o2:e.target.value}))} placeholder="98"/></FG><FG label="Glucose (mmol/L)"><input className="di" type="number" step="0.1" value={f.glucose} onChange={e=>setF(p=>({...p,glucose:e.target.value}))} placeholder="5.5"/></FG></FR>
    <FG label="Notes"><textarea className="dt" value={f.notes} onChange={e=>setF(p=>({...p,notes:e.target.value}))} placeholder="Observations…"/></FG>
  </MW>);
}


// ── File type colours & labels ────────────────────────────────────────────────
const FILE_TYPES=[
  {value:'lab_report', label:'Lab Report',   color:'#0ea5e9'},
  {value:'xray',       label:'X-Ray / Scan', color:'#a78bfa'},
  {value:'prescription',label:'Prescription',color:'#4ade80'},
  {value:'discharge',  label:'Discharge',    color:'#fbbf24'},
  {value:'scan',       label:'Scan / MRI',   color:'#ec4899'},
  {value:'other',      label:'Other',        color:'#64748b'},
];
const ftColor=(t:string)=>FILE_TYPES.find(f=>f.value===t)?.color||'#64748b';
const ftLabel=(t:string)=>FILE_TYPES.find(f=>f.value===t)?.label||t;
const fmtBytes=(b:number)=>{if(!b)return'—';const k=1024,s=['B','KB','MB','GB'];const i=Math.floor(Math.log(b)/Math.log(k));return`${(b/Math.pow(k,i)).toFixed(1)} ${s[i]}`;};

// ── Files Tab ─────────────────────────────────────────────────────────────────
function FilesTab({files,onUpload,ptId}:{files:PatientFile[];onUpload:()=>void;ptId:string}){
  const [deleting,setDeleting]=useState<string|null>(null);
  const [previewing,setPreviewing]=useState<{url:string;type:string;name:string}|null>(null);

  const handleDownload=async(f:PatientFile)=>{
    if(!f.storage_path){toast.error('No file attached');return;}
    const{data}=await supabase.storage.from('patient-records').download(f.storage_path);
    if(!data){toast.error('Download failed');return;}
    const url=URL.createObjectURL(data);
    const a=document.createElement('a');a.href=url;a.download=f.file_name||f.title;a.click();URL.revokeObjectURL(url);
  };

  const handlePreview=async(f:PatientFile)=>{
    if(!f.storage_path){toast.error('No file attached');return;}
    const{data}=await supabase.storage.from('patient-records').download(f.storage_path);
    if(!data){toast.error('Preview failed');return;}
    const url=URL.createObjectURL(data);
    const type=data.type||'application/octet-stream';
    setPreviewing({url,type,name:f.file_name||f.title});
  };

  const handleDelete=async(f:PatientFile)=>{
    if(!confirm('Delete this file?'))return;
    setDeleting(f.id);
    if(f.storage_path)await supabase.storage.from('patient-records').remove([f.storage_path]);
    await supabase.from('patient_record_files').delete().eq('id',f.id);
    setDeleting(null);
    toast.success('File deleted');
    // refresh is handled by parent re-fetching
    window.dispatchEvent(new CustomEvent('refreshPD',{detail:ptId}));
  };

  return(
    <div>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:13}}>
        <span style={{fontSize:12,fontWeight:700,color:'#e2e8f0'}}>Patient Files <span style={{fontSize:10,color:'#475569',fontWeight:400}}>({files.length})</span></span>
        <button className="db dbp" style={{padding:'4px 9px',fontSize:11}} onClick={onUpload}>+ Upload File</button>
      </div>
      {files.length===0?(
        <div style={{padding:'48px 20px',textAlign:'center',color:'#475569',fontSize:12,background:'rgba(255,255,255,.02)',border:'1px solid rgba(255,255,255,.06)',borderRadius:12}}>
          <div style={{fontSize:28,marginBottom:8}}>📁</div>
          <div style={{fontWeight:600,color:'#64748b',marginBottom:4}}>No files uploaded yet</div>
          <div style={{marginBottom:14}}>Upload lab reports, X-rays, prescriptions and more</div>
          <button className="db dbp" style={{margin:'0 auto'}} onClick={onUpload}>+ Upload First File</button>
        </div>
      ):(
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(260px,1fr))',gap:10}}>
          {files.map((f:PatientFile)=>(
            <div key={f.id} style={{background:'#1c2333',border:`1px solid ${ftColor(f.file_type)}30`,borderRadius:12,overflow:'hidden'}}>
              <div style={{height:3,background:ftColor(f.file_type)}}/>
              <div style={{padding:12}}>
                <div style={{display:'flex',alignItems:'flex-start',gap:9,marginBottom:8}}>
                  <div style={{width:36,height:36,borderRadius:8,background:`${ftColor(f.file_type)}18`,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,fontSize:16}}>
                    {f.file_type==='lab_report'?'🧪':f.file_type==='xray'?'🩻':f.file_type==='prescription'?'💊':f.file_type==='discharge'?'📋':f.file_type==='scan'?'🔬':'📄'}
                  </div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:12,fontWeight:600,color:'#e2e8f0',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{f.title}</div>
                    <span style={{display:'inline-block',padding:'1px 6px',borderRadius:20,fontSize:9,fontWeight:600,background:`${ftColor(f.file_type)}20`,color:ftColor(f.file_type),marginTop:2}}>{ftLabel(f.file_type)}</span>
                  </div>
                </div>
                {f.description&&<div style={{fontSize:11,color:'#64748b',marginBottom:8,lineHeight:1.5}}>{f.description}</div>}
                <div style={{display:'flex',gap:8,fontSize:10,color:'#475569',marginBottom:10,flexWrap:'wrap'}}>
                  {f.file_date&&<span>📅 {fDate(f.file_date)}</span>}
                  {f.file_name&&<span>📎 {f.file_name}</span>}
                  {f.file_size&&<span>{fmtBytes(f.file_size)}</span>}
                </div>
                {f.tags?.length>0&&(
                  <div style={{display:'flex',gap:4,flexWrap:'wrap',marginBottom:10}}>
                    {f.tags.map((t:string)=><span key={t} style={{padding:'1px 7px',borderRadius:20,fontSize:9,background:'rgba(255,255,255,.06)',color:'#94a3b8'}}>{t}</span>)}
                  </div>
                )}
                <div style={{display:'flex',gap:5,borderTop:'1px solid rgba(255,255,255,.06)',paddingTop:9}}>
                  {f.storage_path&&<>
                    <button className="db dbg" style={{flex:1,padding:'5px',fontSize:10,justifyContent:'center'}} onClick={()=>handlePreview(f)}>👁 Preview</button>
                    <button className="db dbg" style={{flex:1,padding:'5px',fontSize:10,justifyContent:'center'}} onClick={()=>handleDownload(f)}>⬇ Download</button>
                  </>}
                  <button className="db dbd" style={{padding:'5px 8px',fontSize:10}} disabled={deleting===f.id} onClick={()=>handleDelete(f)}>{deleting===f.id?<Loader2 size={10} style={{animation:'spin2 .7s linear infinite'}}/>:'🗑'}</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Preview modal */}
      {previewing&&(
        <div style={{position:'fixed',inset:0,zIndex:200,background:'rgba(0,0,0,.9)',display:'flex',alignItems:'center',justifyContent:'center',padding:16}} onClick={()=>setPreviewing(null)}>
          <div style={{background:'#1c2333',borderRadius:16,overflow:'hidden',maxWidth:900,width:'100%',maxHeight:'90vh',display:'flex',flexDirection:'column'}} onClick={e=>e.stopPropagation()}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'12px 16px',borderBottom:'1px solid rgba(255,255,255,.08)'}}>
              <span style={{fontSize:13,fontWeight:600,color:'#e2e8f0'}}>{previewing.name}</span>
              <button style={{background:'none',border:'none',cursor:'pointer',color:'#94a3b8',padding:4}} onClick={()=>setPreviewing(null)}><X size={16}/></button>
            </div>
            <div style={{flex:1,overflow:'auto'}}>
              {previewing.type.startsWith('image/')?
                <img src={previewing.url} alt="preview" style={{width:'100%',height:'auto'}}/>:
                previewing.type==='application/pdf'?
                <iframe src={previewing.url} style={{width:'100%',height:'75vh',border:'none'}}/>:
                <div style={{padding:40,textAlign:'center',color:'#475569'}}>Preview not available. <button className="db dbg" onClick={()=>{const a=document.createElement('a');a.href=previewing.url;a.download=previewing.name;a.click();}}>Download instead</button></div>
              }
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── File Upload Modal ─────────────────────────────────────────────────────────
function FileUploadModal({ptId,dId,onClose,onSaved}:{ptId:string;dId:string;onClose:()=>void;onSaved:()=>void}){
  const fileRef=useRef<HTMLInputElement>(null);
  const[form,setForm]=useState({title:'',description:'',file_type:'lab_report',file_date:'',tags:''});
  const[file,setFile]=useState<File|null>(null);
  const[saving,setSaving]=useState(false);
  const[progress,setProgress]=useState(0);
  const[drag,setDrag]=useState(false);
  const set=(k:string,v:string)=>setForm(p=>({...p,[k]:v}));

  const handleFile=(f:File)=>{
    setFile(f);
    if(!form.title)set('title',f.name.replace(/\.[^.]+$/,''));
  };

  const save=async()=>{
    if(!form.title.trim()){toast.error('Title is required');return;}
    if(!file){toast.error('Please select a file');return;}
    setSaving(true);setProgress(10);
    const ext=file.name.split('.').pop();
    const path=`${ptId}/${dId}/${Date.now()}.${ext}`;
    setProgress(30);
    const{error:upErr}=await supabase.storage.from('patient-records').upload(path,file);
    if(upErr){toast.error('Upload failed: '+upErr.message);setSaving(false);setProgress(0);return;}
    setProgress(80);
    const tags=form.tags.split(',').map(t=>t.trim()).filter(Boolean);
    const{error:dbErr}=await supabase.from('patient_record_files').insert([{
      patient_id:ptId,uploaded_by:dId,
      title:form.title,description:form.description||null,
      file_type:form.file_type,file_name:file.name,
      file_size:file.size,storage_path:path,
      file_date:form.file_date||null,tags,
    }]);
    setSaving(false);setProgress(0);
    if(dbErr){toast.error(dbErr.message);return;}
    onSaved();
  };

  return(
    <MW title="Upload Patient File" onClose={onClose} footer={<><button className="db dbg" onClick={onClose}>Cancel</button><button className="db dbp" disabled={saving} onClick={save}>{saving?<><Loader2 size={12} style={{animation:'spin2 .7s linear infinite'}}/>Uploading…</>:<><Plus size={12}/>Upload</>}</button></>}>
      {/* Drop zone */}
      <div
        onClick={()=>fileRef.current?.click()}
        onDragOver={e=>{e.preventDefault();setDrag(true);}}
        onDragLeave={()=>setDrag(false)}
        onDrop={e=>{e.preventDefault();setDrag(false);const f=e.dataTransfer.files[0];if(f)handleFile(f);}}
        style={{border:`2px dashed ${drag?'#14b8a6':'rgba(255,255,255,.12)'}`,borderRadius:10,padding:'20px 16px',textAlign:'center',cursor:'pointer',transition:'border-color .2s',background:drag?'rgba(20,184,166,.05)':'transparent'}}
      >
        {file?(
          <div style={{color:'#14b8a6'}}>
            <div style={{fontSize:22,marginBottom:4}}>📎</div>
            <div style={{fontSize:12,fontWeight:600}}>{file.name}</div>
            <div style={{fontSize:10,color:'#475569',marginTop:2}}>{fmtBytes(file.size)}</div>
          </div>
        ):(
          <div style={{color:'#475569'}}>
            <div style={{fontSize:28,marginBottom:6}}>📁</div>
            <div style={{fontSize:12,fontWeight:600,color:'#94a3b8'}}>Drop file here or click to browse</div>
            <div style={{fontSize:10,marginTop:3}}>PDF, JPG, PNG, DOCX — max 20MB</div>
          </div>
        )}
        <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx" style={{display:'none'}} onChange={e=>e.target.files?.[0]&&handleFile(e.target.files[0])}/>
      </div>

      <FR><FG label="Title *"><input className="di" value={form.title} onChange={e=>set('title',e.target.value)} placeholder="e.g. Blood Test Results March 2026"/></FG>
      <FG label="File Type"><select className="ds" value={form.file_type} onChange={e=>set('file_type',e.target.value)}>{FILE_TYPES.map(t=><option key={t.value} value={t.value}>{t.label}</option>)}</select></FG></FR>
      <FR><FG label="File Date"><input className="di" type="date" value={form.file_date} onChange={e=>set('file_date',e.target.value)}/></FG>
      <FG label="Tags (comma separated)"><input className="di" value={form.tags} onChange={e=>set('tags',e.target.value)} placeholder="blood, CBC, routine"/></FG></FR>
      <FG label="Description"><textarea className="dt" value={form.description} onChange={e=>set('description',e.target.value)} placeholder="Optional notes about this file…"/></FG>

      {saving&&progress>0&&(
        <div style={{marginTop:4}}>
          <div style={{display:'flex',justifyContent:'space-between',fontSize:10,color:'#475569',marginBottom:4}}><span>Uploading…</span><span>{progress}%</span></div>
          <div style={{height:4,background:'rgba(255,255,255,.06)',borderRadius:4,overflow:'hidden'}}>
            <div style={{height:'100%',width:`${progress}%`,background:'linear-gradient(90deg,#14b8a6,#0ea5e9)',borderRadius:4,transition:'width .3s'}}/>
          </div>
        </div>
      )}
    </MW>
  );
}

function ConfirmModal({title,body,onCancel,onOk}:any){
  return(<div style={{position:'fixed',inset:0,zIndex:110,background:'rgba(0,0,0,.7)',display:'flex',alignItems:'center',justifyContent:'center',backdropFilter:'blur(2px)'}}><div style={{background:'#1c2333',border:'1px solid rgba(255,255,255,.1)',borderRadius:14,padding:22,maxWidth:340,width:'100%'}}><div style={{fontSize:14,fontWeight:700,color:'#f1f5f9',marginBottom:8}}>{title}</div><div style={{fontSize:12,color:'#94a3b8',lineHeight:1.6,marginBottom:18}}>{body}</div><div style={{display:'flex',gap:8,justifyContent:'flex-end'}}><button className="db dbg" style={{padding:'5px 12px',fontSize:11}} onClick={onCancel}>Cancel</button><button className="db dbd" style={{padding:'5px 12px',fontSize:11}} onClick={onOk}>Delete</button></div></div></div>);
}

function DrSetup({user,onComplete}:{user:any;onComplete:(p:DoctorProfile)=>void}){
  const[f,setF]=useState({full_name:'',specialization:'',hospital_affiliation:'',license_number:'',phone:''});const[saving,setSaving]=useState(false);
  const set=(k:string,v:string)=>setF(p=>({...p,[k]:v}));
  const save=async(e:React.FormEvent)=>{e.preventDefault();if(!f.full_name.trim()){toast.error('Full name required');return;}setSaving(true);const{data,error}=await supabase.from('doctor_profiles').upsert([{id:user.id,email:user.email,...f}]).select().single();setSaving(false);if(error)toast.error(error.message);else{toast.success('Profile created!');onComplete(data as DoctorProfile);}};
  return(
    <div style={{minHeight:'100vh',background:'linear-gradient(135deg,#0f1117,#0d1f38)',display:'flex',alignItems:'center',justifyContent:'center',padding:16,fontFamily:'Inter,sans-serif'}}>
      <style>{CSS}</style>
      <div style={{width:'100%',maxWidth:420}}>
        <div style={{textAlign:'center',marginBottom:24}}>
          <div style={{width:52,height:52,borderRadius:14,background:'linear-gradient(135deg,#14b8a6,#0ea5e9)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 12px'}}><Activity size={24} color="#fff"/></div>
          <h1 style={{fontSize:22,fontWeight:800,color:'#f1f5f9',letterSpacing:'-.3px'}}>Set Up Doctor Profile</h1>
          <p style={{fontSize:12,color:'#64748b',marginTop:5}}>Your info will appear on all records you add</p>
        </div>
        <div style={{background:'rgba(255,255,255,.04)',border:'1px solid rgba(255,255,255,.08)',borderRadius:20,padding:28}}>
          <form onSubmit={save} style={{display:'flex',flexDirection:'column',gap:13}}>
            {[['full_name','Full Name *','Dr. Smith'],['specialization','Specialization','Cardiology'],['hospital_affiliation','Hospital','City General'],['license_number','License Number','MD-12345'],['phone','Phone','']].map(([k,lbl,ph])=>(
              <div key={k} style={{display:'flex',flexDirection:'column',gap:4}}><label style={{fontSize:10,fontWeight:700,color:'#64748b',textTransform:'uppercase',letterSpacing:'.06em'}}>{lbl}</label><input className="di" value={(f as any)[k]} onChange={e=>set(k,e.target.value)} placeholder={ph}/></div>
            ))}
            <button type="submit" disabled={saving||!f.full_name.trim()} className="db dbp" style={{width:'100%',justifyContent:'center',padding:11,marginTop:4}}>
              {saving?<><Loader2 size={14} style={{animation:'spin2 .7s linear infinite'}}/>Saving…</>:<><CheckCircle size={14}/>Complete Setup</>}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
