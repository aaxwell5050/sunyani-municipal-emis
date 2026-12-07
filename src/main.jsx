import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { isConfigured, supabase } from './supabase';
import './styles.css';

const modules = [
  { id: 'overview', label: 'Overview', icon: '▦' },
  { id: 'schools', label: 'Schools', icon: '🏫' },
  { id: 'school_profile', label: 'School profile', icon: '🪪' },
  { id: 'students', label: 'Students', icon: '🎓' },
  { id: 'teachers', label: 'Teachers', icon: '👩🏽‍🏫' },
  { id: 'infrastructure', label: 'Infrastructure', icon: '🏗️' },
  { id: 'enrolment', label: 'Enrolment', icon: '📊' },
  { id: 'submissions', label: 'Submissions', icon: '📥' },
  { id: 'users', label: 'User accounts', icon: '👥', adminOnly: true },
];
const titles = { schools: 'School directory', school_profile: 'School profile records', students: 'Student records', teachers: 'Teacher records', infrastructure: 'Infrastructure returns', enrolment: 'Enrolment returns', submissions: 'Data submissions', users: 'User accounts' };
const roleLabels = { system_admin: 'System Administrator', director: 'Municipal Education Director', planning_officer: 'Planning Officer', circuit_supervisor: 'Circuit Supervisor', headteacher: 'Headteacher', data_entry_officer: 'Data Entry Officer' };
const fields = {
  school_profile: [ ['headteacher_name','Headteacher name','text'], ['headteacher_phone','Headteacher phone','text'], ['school_email','School email','email'], ['school_level','School level','text'], ['year_established','Year established','number'], ['school_motto','School motto','text'], ['school_address','School address','text'], ['gps_address','GPS address','text'], ['pta_active','Active PTA','boolean'], ['smc_active','Active SMC','boolean'], ['profile_notes','Additional notes','textarea'] ],
  schools: [ ['name','School name','text',true], ['school_code','School code','text'], ['emis_code','EMIS code','text'], ['school_type','School type','select',['Basic','KG','Primary','JHS','KG & Primary','Primary & JHS']], ['ownership','Ownership','select',['Public','Private']], ['circuit_id','Circuit','circuit'], ['town','Town','text'], ['community','Community','text'], ['phone','Phone','text'], ['email','Email','email'] ],
  students: [ ['student_code','Student ID','text'], ['first_name','First name','text',true], ['middle_name','Middle name','text'], ['last_name','Last name','text',true], ['gender','Gender','select',['Male','Female','Other']], ['date_of_birth','Date of birth','date'], ['class_level','Class','text',true], ['academic_year','Academic year','text',true], ['enrolment_date','Enrolment date','date'], ['status','Status','select',['active','inactive','transferred','graduated','deceased']] ],
  teachers: [ ['staff_id','Staff ID','text'], ['first_name','First name','text',true], ['middle_name','Middle name','text'], ['last_name','Last name','text',true], ['gender','Gender','select',['Male','Female','Other']], ['rank','Rank','text'], ['qualification','Qualification','text'], ['specialization','Specialization','text'], ['employment_status','Employment status','select',['Active','Study leave','Secondment','Retired']], ['phone','Phone','text'], ['email','Email','email'], ['date_posted','Date posted','date'] ],
  infrastructure: [ ['academic_year','Academic year','text',true], ['classrooms_good','Classrooms in good condition','number'], ['classrooms_needing_repair','Classrooms needing repair','number'], ['offices','Offices','number'], ['staff_toilets','Staff toilets','number'], ['pupil_toilets','Pupil toilets','number'], ['furniture_sets','Furniture sets','number'], ['computers','Computers','number'], ['has_electricity','Electricity','boolean'], ['has_water','Water','boolean'], ['has_library','Library','boolean'], ['has_ict_lab','ICT laboratory','boolean'], ['has_science_lab','Science laboratory','boolean'], ['has_playground','Playground','boolean'], ['has_internet','Internet','boolean'], ['condition_notes','Condition notes','textarea'] ],
  enrolment: [ ['academic_year','Academic year','text',true], ['class_level','Class','text',true], ['boys','Boys','number'], ['girls','Girls','number'], ['data_source','Data source / remarks','text'] ],
  submissions: [ ['module_name','Module','select',['school_profile','students','teachers','infrastructure','enrolment']], ['academic_year','Academic year','text',true], ['status','Status','select',['draft','submitted','returned','approved']], ['review_comment','Review comment','textarea'] ]
};
const tables = ['schools','school_profile','students','teachers','infrastructure','enrolment','submissions'];
const tableFor = (module) => module === 'school_profile' ? 'school_profiles' : module;

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [active, setActive] = useState('overview');
  const [rows, setRows] = useState([]);
  const [schools, setSchools] = useState([]);
  const [circuits, setCircuits] = useState([]);
  const [counts, setCounts] = useState({});
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [account, setAccount] = useState({ email:'', temporary_password:'', full_name:'', username:'', role:'headteacher', school_id:'', circuit_id:'' });

  useEffect(() => {
    if (!isConfigured) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); if (data.session) loadProfile(data.session.user.id); else setLoading(false); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) { setProfile(null); setLoading(false); }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadProfile(userId) {
    setLoading(true);
    const { data, error } = await supabase.from('profiles').select('*, schools(name,school_code), circuits(name)').eq('user_id', userId).maybeSingle();
    if (error || !data || !data.is_active) { setLoginError(error?.message || 'Your account is not active or has not been assigned a system role. Contact the System Administrator.'); await supabase.auth.signOut(); setLoading(false); return; }
    setProfile(data); setLoading(false); loadReferenceData();
  }

  async function loadReferenceData() {
    const [{ data: s }, { data: c }] = await Promise.all([
      supabase.from('schools').select('id,name,school_code,circuit_id').order('name'),
      supabase.from('circuits').select('id,name').order('name')
    ]);
    setSchools(s || []); setCircuits(c || []);
  }

  async function login(e) {
    e.preventDefault(); setBusy(true); setLoginError('');
    const { data, error } = await supabase.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPassword });
    if (error) setLoginError(error.message); else { setSession(data.session); await loadProfile(data.user.id); }
    setBusy(false);
  }

  async function logout() { await supabase.auth.signOut(); setSession(null); setProfile(null); setActive('overview'); }

  async function loadModule(module = active) {
    if (!profile || !tables.includes(module)) return;
    setBusy(true); setNotice('');
    let query = supabase.from(tableFor(module)).select('*').order('created_at', { ascending: false }).limit(500);
    if (module === 'schools') query = supabase.from('schools').select('*, circuits(name)').order('name').limit(500);
    const { data, error } = await query;
    if (error) setNotice(error.message); else setRows(data || []);
    setBusy(false);
  }

  async function loadOverview() {
    const pairs = await Promise.all(tables.slice(0,6).map(async (t) => {
      const { count, error } = await supabase.from(t).select('*', { count:'exact', head:true });
      return [t, error ? 0 : count || 0];
    }));
    setCounts(Object.fromEntries(pairs));
    const { data } = await supabase.from('submissions').select('id,status,module_name,academic_year,school_id,created_at').order('created_at', {ascending:false}).limit(8);
    setRows(data || []);
  }

  useEffect(() => { if (profile) { if (active === 'overview') loadOverview(); else loadModule(active); } }, [active, profile]);

  const visibleModules = modules.filter(m => !m.adminOnly || profile?.role === 'system_admin');
  const filteredRows = useMemo(() => rows.filter(row => JSON.stringify(row).toLowerCase().includes(search.toLowerCase())), [rows, search]);
  const canEdit = active === 'schools' ? isAdmin : active === 'submissions' ? ['system_admin','director','planning_officer','circuit_supervisor','headteacher','data_entry_officer'].includes(profile?.role) : ['system_admin','headteacher','data_entry_officer'].includes(profile?.role);
  const isAdmin = profile?.role === 'system_admin';

  function openNew() { setEditing(null); setForm({}); setModal(true); }
  function openEdit(row) { setEditing(row); setForm({ ...row }); setModal(true); }
  function setField(k,v) { setForm(old => ({...old,[k]:v})); }

  async function saveRecord(e) {
    e.preventDefault(); setBusy(true); setNotice('');
    const payload = {...form}; delete payload.id; delete payload.created_at; delete payload.updated_at; delete payload.created_by; delete payload.updated_by;
    if (active !== 'schools') payload.school_id = profile.school_id || payload.school_id;
    if (active === 'submissions' && !editing) { payload.submitted_by = session.user.id; if (payload.status === 'submitted') payload.submitted_at = new Date().toISOString(); }
    if (active === 'schools') { if (payload.circuit_id === '') payload.circuit_id = null; }
    else if (active !== 'submissions' && !payload.school_id) { setNotice('Choose a school for this record.'); setBusy(false); return; }
    if (active === 'infrastructure') ['classrooms_good','classrooms_needing_repair','offices','staff_toilets','pupil_toilets','furniture_sets','computers'].forEach(k => payload[k] = Number(payload[k] || 0));
    if (active === 'enrolment') { payload.boys = Number(payload.boys || 0); payload.girls = Number(payload.girls || 0); }
    const result = editing ? await supabase.from(tableFor(active)).update(payload).eq('id',editing.id) : await supabase.from(tableFor(active)).insert(payload);
    if (result.error) setNotice(result.error.message); else { setNotice('Record saved successfully.'); setModal(false); await loadModule(active); }
    setBusy(false);
  }

  async function deleteRecord(row) {
    if (!confirm('Delete this record? This action may be restricted by your role and is recorded in the audit log.')) return;
    setBusy(true); const { error } = await supabase.from(tableFor(active)).delete().eq('id',row.id);
    setNotice(error ? error.message : 'Record deleted.'); await loadModule(active); setBusy(false);
  }

  function exportCsv() {
    if (!filteredRows.length) return;
    const keys = Object.keys(filteredRows[0]).filter(k => typeof filteredRows[0][k] !== 'object');
    const csv = [keys.join(','), ...filteredRows.map(r => keys.map(k => `"${String(r[k] ?? '').replaceAll('"','""')}"`).join(','))].join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download = `${active}-${new Date().toISOString().slice(0,10)}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  async function createAccount(e) {
    e.preventDefault(); setBusy(true); setNotice('');
    const { data: { session: current } } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke('admin-create-user', { body: account, headers: { Authorization: `Bearer ${current.access_token}` } });
    if (error || data?.error) setNotice(data?.error || error.message); else { setNotice(`Account created for ${data.email}. Give the temporary password to the user securely.`); setAccount({email:'',temporary_password:'',full_name:'',username:'',role:'headteacher',school_id:'',circuit_id:''}); }
    setBusy(false);
  }

  if (!isConfigured) return <SetupScreen/>;
  if (loading) return <div className="loading"><div className="spinner"/>Loading Sunyani Municipal EMIS…</div>;
  if (!session || !profile) return <Login email={loginEmail} setEmail={setLoginEmail} password={loginPassword} setPassword={setLoginPassword} onSubmit={login} error={loginError} busy={busy}/>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">SM</div><div><b>Sunyani Municipal</b><span>Education Management System</span></div></div>
      <div className="nav-label">WORKSPACE</div>
      {visibleModules.map(m => <button key={m.id} className={`nav-item ${active===m.id?'active':''}`} onClick={()=>{setActive(m.id);setSearch('');setNotice('')}}><span>{m.icon}</span>{m.label}</button>)}
      <div className="sidebar-bottom"><div className="user-mini"><div className="avatar">{profile.full_name?.slice(0,1)?.toUpperCase()}</div><div><b>{profile.full_name}</b><span>{roleLabels[profile.role]}</span></div></div><button className="logout" onClick={logout}>↪ Sign out</button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><div className="eyebrow">SUNYANI MUNICIPAL EDUCATION DIRECTORATE</div><h1>{active==='overview'?'District overview':titles[active]}</h1></div><div className="top-actions"><span className="role-chip">{roleLabels[profile.role]}</span><button className="avatar top-avatar" onClick={logout} title="Sign out">{profile.full_name?.slice(0,1)?.toUpperCase()}</button></div></header>
      <div className="content">
        {notice && <div className="notice">{notice}<button onClick={()=>setNotice('')}>×</button></div>}
        {active==='overview' ? <>
          <div className="welcome"><div><h2>Welcome, {profile.full_name?.split(' ')[0]}</h2><p>Here is the current reporting picture across the municipality.</p></div><div className="date-pill">{new Date().toLocaleDateString('en-GH',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div></div>
          <div className="stat-grid">{[{k:'schools',label:'Schools',icon:'🏫'},{k:'students',label:'Student records',icon:'🎓'},{k:'teachers',label:'Teacher records',icon:'👩🏽‍🏫'},{k:'infrastructure',label:'Infrastructure returns',icon:'🏗️'},{k:'enrolment',label:'Enrolment returns',icon:'📊'}].map(x=><div className="stat-card" key={x.k}><div className="stat-top"><span>{x.label}</span><span>{x.icon}</span></div><strong>{counts[x.k] ?? '—'}</strong><small>Visible to your account</small></div>)}</div>
          <div className="panel"><div className="panel-head"><div><h3>Recent data submissions</h3><p>Latest submission activity available to your role</p></div><button className="text-btn" onClick={()=>setActive('submissions')}>View all →</button></div><DataTable rows={rows} module="submissions" compact/></div>
          <div className="info-strip"><span>🔐</span><div><b>Protected district workspace</b><p>Access is controlled by your assigned role, school and circuit. All permitted changes are recorded.</p></div></div>
        </> : active==='users' ? <>
          <div className="panel"><div className="panel-head"><div><h3>Create a user account</h3><p>Only the System Administrator can provision accounts. Users must change their temporary password.</p></div></div>
            <form className="form-grid" onSubmit={createAccount}>
              <Field label="Full name" value={account.full_name} onChange={v=>setAccount({...account,full_name:v})} required/>
              <Field label="Email address" type="email" value={account.email} onChange={v=>setAccount({...account,email:v})} required/>
              <Field label="Username (optional)" value={account.username} onChange={v=>setAccount({...account,username:v})}/>
              <Field label="Temporary password (minimum 12 characters)" type="password" value={account.temporary_password} onChange={v=>setAccount({...account,temporary_password:v})} required/>
              <Field label="Role" type="select" options={Object.entries(roleLabels).map(([value,label])=>({value,label}))} value={account.role} onChange={v=>setAccount({...account,role:v,school_id:'',circuit_id:''})}/>
              {['headteacher','data_entry_officer'].includes(account.role) && <Field label="Assigned school" type="select" options={schools.map(s=>({value:s.id,label:s.name}))} value={account.school_id} onChange={v=>setAccount({...account,school_id:v})} required/>}
              {account.role==='circuit_supervisor' && <Field label="Assigned circuit" type="select" options={circuits.map(c=>({value:c.id,label:c.name}))} value={account.circuit_id} onChange={v=>setAccount({...account,circuit_id:v})} required/>}
              <div className="form-actions"><button className="primary" disabled={busy}>＋ Create account</button></div>
            </form>
            <p className="muted-note">Account creation uses a protected server-side function. Deploy <code>supabase/functions/admin-create-user</code> before using this form.</p>
          </div>
        </> : <>
          <div className="toolbar"><div className="searchbox"><span>⌕</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={`Search ${titles[active]?.toLowerCase()}…`}/></div><div className="toolbar-actions"><button className="secondary" onClick={exportCsv}>↓ Export CSV</button>{canEdit && (active!=='submissions' || ['headteacher','data_entry_officer'].includes(profile.role)) && <button className="primary" onClick={openNew}>＋ Add record</button>}</div></div>
          {active==='schools' && <div className="info-strip compact-strip"><span>ℹ️</span><div><b>Official school directory</b><p>Import the verified school register and circuit mapping before issuing school accounts.</p></div></div>}
          <div className="panel table-panel"><div className="panel-head"><div><h3>{titles[active]}</h3><p>{filteredRows.length} records shown · up to 500 loaded at a time</p></div><button className="icon-btn" onClick={()=>loadModule(active)} title="Refresh">↻</button></div><DataTable rows={filteredRows} module={active} onEdit={openEdit} onDelete={deleteRecord} canEdit={canEdit} isAdmin={isAdmin} busy={busy}/></div>
        </>}
      </div>
    </main>
    {modal && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}><div className="modal"><div className="modal-head"><div><h2>{editing?'Edit':'Add'} {titles[active]?.replace(' records','').replace(' directory','').replace(' returns','')}</h2><p>Complete the relevant fields below.</p></div><button className="icon-btn" onClick={()=>setModal(false)}>×</button></div><form onSubmit={saveRecord}><div className="form-grid">{active!=='schools' && (active!=='submissions' || !profile.school_id) && <Field label="School" type="select" options={schools.map(s=>({value:s.id,label:s.name}))} value={form.school_id || profile.school_id || ''} onChange={v=>setField('school_id',v)} required disabled={!!profile.school_id}/>} {fields[active]?.map(([key,label,type,extra])=><Field key={key} label={label} type={type} options={type==='select'?extra.map(x=>({value:x,label:x})):type==='circuit'?circuits.map(c=>({value:c.id,label:c.name})):[]} value={form[key] ?? (type==='boolean'?false:'')} onChange={v=>setField(key,v)} required={extra===true}/>)}</div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal(false)}>Cancel</button><button className="primary" disabled={busy}>{busy?'Saving…':'Save record'}</button></div></form></div></div>}
  </div>;
}

function Field({label,value,onChange,type='text',options=[],required=false,disabled=false}) { return <label className="field"><span>{label}{required?' *':''}</span>{type==='select'?<select value={value ?? ''} onChange={e=>onChange(e.target.value)} required={required} disabled={disabled}><option value="">Select…</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>:type==='boolean'?<span className="toggle"><input type="checkbox" checked={!!value} onChange={e=>onChange(e.target.checked)}/><span>{value?'Yes':'No'}</span></span>:type==='textarea'?<textarea value={value ?? ''} onChange={e=>onChange(e.target.value)} required={required}/>:<input type={type} value={value ?? ''} onChange={e=>onChange(type==='number'?e.target.value:e.target.value)} required={required} disabled={disabled}/>}</label>; }
function DataTable({rows,module,onEdit,onDelete,canEdit=false,isAdmin=false,compact=false}) {
  if (!rows?.length) return <div className="empty"><div>📂</div><b>No records found</b><p>Records will appear here when they are entered and your account is authorised to view them.</p></div>;
  const preferred = module==='school_profile'?['school_id','headteacher_name','headteacher_phone','school_email','school_level','year_established','pta_active','smc_active']:module==='schools'?['name','school_code','emis_code','school_type','ownership','circuit_id','town']:module==='students'?['student_code','first_name','last_name','gender','class_level','academic_year','status']:module==='teachers'?['staff_id','first_name','last_name','gender','rank','qualification','employment_status']:module==='infrastructure'?['academic_year','classrooms_good','classrooms_needing_repair','offices','computers','has_electricity','has_water']:module==='enrolment'?['academic_year','class_level','boys','girls','total']:['module_name','academic_year','status','submitted_at','review_comment'];
  const keys = preferred.filter(k=>rows.some(r=>r[k]!==undefined));
  const label = k=>k.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
  return <div className="table-wrap"><table><thead><tr>{keys.map(k=><th key={k}>{label(k)}</th>)}{!compact&&<th>Actions</th>}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.id||i}>{keys.map(k=><td key={k}>{k==='status'?<span className={`status ${String(r[k]).toLowerCase()}`}>{r[k]}</span>:typeof r[k]==='boolean'?(r[k]?'Yes':'No'):k==='circuit_id'?(r.circuits?.name||'—'):String(r[k]??'—')}</td>)}{!compact&&<td><div className="row-actions">{canEdit&&<button onClick={()=>onEdit(r)}>Edit</button>}{isAdmin&&module!=='submissions'&&<button className="danger-text" onClick={()=>onDelete(r)}>Delete</button>}</div></td>}</tr>)}</tbody></table></div>;
}
function Login({email,setEmail,password,setPassword,onSubmit,error,busy}) { return <div className="login-page"><div className="login-visual"><div className="login-brand"><div className="brand-mark">SM</div><span>SUNYANI MUNICIPAL EDUCATION DIRECTORATE</span></div><div className="login-copy"><div className="eyebrow">DISTRICT-WIDE EDUCATION DATA</div><h1>One municipality.<br/>One education picture.</h1><p>A secure central platform for school profiles, student records, teacher information, infrastructure and enrolment returns.</p><div className="login-points"><span>✓ 200-school architecture</span><span>✓ Role-based access</span><span>✓ Central reporting</span></div></div><div className="login-foot">Sunyani Municipal EMIS · Ghana</div></div><div className="login-form-side"><form className="login-card" onSubmit={onSubmit}><div className="login-icon">↗</div><div className="eyebrow">SECURE PORTAL</div><h2>Welcome back</h2><p>Sign in with your Education Office or school account.</p>{error&&<div className="error-box">{error}</div>}<label className="field"><span>Email address</span><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="username" placeholder="name@education.gov.gh"/></label><label className="field"><span>Password</span><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required autoComplete="current-password" placeholder="Enter your password"/></label><button className="primary login-submit" disabled={busy}>{busy?'Signing in…':'Sign in securely →'}</button><small>Need access? Contact your System Administrator.</small></form></div></div>; }
function SetupScreen(){return <div className="setup"><div className="setup-card"><div className="brand-mark">SM</div><h1>Connect your Supabase project</h1><p>Copy <code>.env.example</code> to <code>.env</code> and enter your project URL and publishable key.</p><pre>VITE_SUPABASE_URL=https://rbvdmmxbcilcktzcpkre.supabase.co<br/>VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key</pre><p>Never put a service-role or secret key in this file.</p></div></div>}

createRoot(document.getElementById('root')).render(<App/>);
