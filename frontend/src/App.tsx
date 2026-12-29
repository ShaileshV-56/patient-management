import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, ChevronDown,
  CircleHelp, Clock3, Command, DoorOpen, ExternalLink, Gauge, HeartPulse,
  LayoutDashboard, LockKeyhole, Plus, Search, ShieldCheck, Stethoscope, Users, X,
} from 'lucide-react'

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4004'
type Role = 'ADMIN' | 'DOCTOR' | 'RECEPTIONIST' | string
type Patient = { id: string; name: string; email: string; address: string; dateOfBirth: string; doctorId?: string | null }
type Doctor = { id: string; email: string }
type Appointment = {
  id: string; patientId: string; patientName: string; startTime: string; endTime: string; reason: string; doctorId?: string | null
}
type PatientPage = { patients: Patient[]; totalElements: number; totalPages: number; page: number }
type View = 'overview' | 'patients' | 'appointments' | 'api-explorer' | 'architecture' | 'monitoring'

type ApiExample = {
  group: string; method: 'GET' | 'POST' | 'PUT' | 'DELETE'; path: string; title: string;
  description: string; access: string; body?: string
}

const apiExamples: ApiExample[] = [
  { group: 'Authentication', method: 'POST', path: '/auth/login', title: 'Sign in', description: 'Validate an email and password and return a JWT for subsequent requests.', access: 'Public', body: '{\n  "email": "admin@clinic.demo",\n  "password": "<your demo password>"\n}' },
  { group: 'Authentication', method: 'POST', path: '/auth/register', title: 'Register a standard account', description: 'Create an account with the basic USER role. Privileged roles cannot be selected here.', access: 'Public', body: '{\n  "email": "new.user@example.com",\n  "password": "<8 or more characters>"\n}' },
  { group: 'Authentication', method: 'GET', path: '/auth/role', title: 'Read your role', description: 'Return the role attached to the current bearer token.', access: 'Signed-in account' },
  { group: 'Authentication', method: 'GET', path: '/auth/doctors', title: 'List doctor accounts', description: 'Return doctor accounts for assignment when registering a patient.', access: 'Admin or receptionist' },
  { group: 'Patients', method: 'GET', path: '/api/v1/patients?page=1&size=10&sort=asc&sortField=name', title: 'Search patients', description: 'Return a paginated patient directory. Doctors receive only records assigned to their account.', access: 'Admin, doctor, or receptionist' },
  { group: 'Patients', method: 'POST', path: '/api/v1/patients', title: 'Register a patient', description: 'Create a patient record and trigger the configured patient events and billing workflow.', access: 'Admin or receptionist', body: '{\n  "name": "Jordan Lee",\n  "email": "jordan.lee@example.com",\n  "address": "10 Example Street",\n  "birthDate": "1990-01-15",\n  "registeredDate": "2026-01-01",\n  "doctorId": null\n}' },
  { group: 'Patients', method: 'PUT', path: '/api/v1/patients/<patient-id>', title: 'Update a patient', description: 'Replace the patient fields for the supplied patient UUID.', access: 'Admin', body: '{\n  "name": "Jordan Lee",\n  "email": "jordan.lee@example.com",\n  "address": "10 Example Street",\n  "birthDate": "1990-01-15",\n  "registeredDate": "2026-01-01",\n  "doctorId": null\n}' },
  { group: 'Patients', method: 'DELETE', path: '/api/v1/patients/<patient-id>', title: 'Delete a patient', description: 'Permanently remove the patient record with the supplied UUID.', access: 'Admin' },
  { group: 'Appointments', method: 'GET', path: '/api/v1/appointments?from=2026-01-01T00:00:00&to=2026-04-01T23:59:00', title: 'List appointments', description: 'Return visits in the requested date range. Doctors see appointments assigned to them.', access: 'Admin, doctor, or receptionist' },
  { group: 'Appointments', method: 'POST', path: '/api/v1/appointments', title: 'Schedule an appointment', description: 'Create a visit for an existing patient and date/time range.', access: 'Admin or receptionist', body: '{\n  "patientId": "<patient-uuid>",\n  "doctorId": null,\n  "startTime": "2026-01-15T10:00:00",\n  "endTime": "2026-01-15T10:45:00",\n  "reason": "Consultation"\n}' },
  { group: 'Monitoring', method: 'GET', path: '/admin/monitoring/prometheus/api/v1/query?query=up', title: 'Read monitored service health', description: 'Query Prometheus for the up/down state of configured scrape targets through the administrator-protected gateway route.', access: 'Admin' },
]

const roleNames: Record<string, string> = {
  ADMIN: 'Administrator', DOCTOR: 'Doctor', RECEPTIONIST: 'Receptionist', USER: 'Standard user',
}

function dateInput(daysAhead = 1, minutesAhead = 0) {
  const date = new Date()
  date.setDate(date.getDate() + daysAhead)
  date.setMinutes(date.getMinutes() + minutesAhead - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

function humanDate(value: string, withTime = false) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en', withTime
    ? { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

async function request<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  })
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = await response.json()
      if (body.detail) message = body.detail
      else if (body.message) message = body.message
      else if (typeof body === 'object') message = Object.values(body).join(' · ')
    } catch { /* keep the status message for an empty response */ }
    throw new Error(message)
  }
  if (response.status === 204) return undefined as T
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) return response.json() as Promise<T>
  return response.text() as Promise<T>
}

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('clinic-token') ?? '')
  const [role, setRole] = useState<Role>('')
  const [view, setView] = useState<View>('overview')
  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [patientCount, setPatientCount] = useState(0)
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [patientModal, setPatientModal] = useState(false)
  const [appointmentModal, setAppointmentModal] = useState(false)
  const [patientForm, setPatientForm] = useState({ name: '', email: '', address: '', birthDate: '', registeredDate: new Date().toISOString().slice(0, 10), doctorId: '' })
  const [appointmentForm, setAppointmentForm] = useState({ patientId: '', startTime: dateInput(1), endTime: dateInput(1, 45), reason: '' })

  const canRegisterPatient = role === 'ADMIN' || role === 'RECEPTIONIST'
  const canSchedule = canRegisterPatient
  const displayRole = roleNames[role] ?? role

  const loadPatients = useCallback(async (search = '') => {
    if (!token) return
    setLoading(true)
    try {
      const params = new URLSearchParams({ page: '1', size: '50', sort: 'asc', sortField: 'name', searchValue: search })
      const result = await request<PatientPage>(`/api/v1/patients?${params}`, token)
      setPatients(result.patients ?? [])
      setPatientCount(result.totalElements ?? 0)
      setError('')
    } catch (e) { setError((e as Error).message) }
    finally { setLoading(false) }
  }, [token])

  const loadAppointments = useCallback(async () => {
    if (!token) return
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const end = new Date()
    end.setDate(end.getDate() + 90)
    end.setHours(23, 59, 0, 0)
    const params = new URLSearchParams({ from: start.toISOString().slice(0, 19), to: end.toISOString().slice(0, 19) })
    try {
      const result = await request<Appointment[]>(`/api/v1/appointments?${params}`, token)
      setAppointments(result)
      setError('')
    } catch (e) { setError((e as Error).message) }
  }, [token])

  useEffect(() => {
    if (!token) return
    request<string>('/auth/role', token)
      .then((nextRole) => {
        const resolvedRole = nextRole.replaceAll('"', '')
        sessionStorage.setItem('clinic-role', resolvedRole)
        setRole(resolvedRole)
        if (resolvedRole === 'ADMIN' || resolvedRole === 'RECEPTIONIST') {
          void request<Doctor[]>('/auth/doctors', token).then(setDoctors).catch((e) => setError((e as Error).message))
        }
        if (['ADMIN', 'DOCTOR', 'RECEPTIONIST'].includes(resolvedRole)) {
          void loadPatients()
          void loadAppointments()
        }
      })
      .catch(() => logout())
  }, [token, loadAppointments, loadPatients])

  const logout = () => {
    sessionStorage.removeItem('clinic-token')
    sessionStorage.removeItem('clinic-role')
    setToken('')
    setRole('')
  }

  async function signIn(email: string, password: string) {
    setError('')
    try {
      const result = await request<{ token: string }>('/auth/login', '', {
        method: 'POST', body: JSON.stringify({ email, password }),
      })
      sessionStorage.setItem('clinic-token', result.token)
      setToken(result.token)
      setMessage('Signed in. Your access is checked by the API gateway.')
    } catch (e) { setError((e as Error).message) }
  }

  async function createPatient(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await request<Patient>('/api/v1/patients', token, { method: 'POST', body: JSON.stringify({ ...patientForm, doctorId: patientForm.doctorId || null }) })
      setPatientModal(false)
      setPatientForm({ name: '', email: '', address: '', birthDate: '', registeredDate: new Date().toISOString().slice(0, 10), doctorId: '' })
      setMessage('Patient record created.')
      await loadPatients(query)
    } catch (e) { setError((e as Error).message) }
  }

  async function createAppointment(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    try {
      await request<Appointment>('/api/v1/appointments', token, {
        method: 'POST', body: JSON.stringify({
          ...appointmentForm,
          doctorId: patients.find((patient) => patient.id === appointmentForm.patientId)?.doctorId ?? null,
          startTime: appointmentForm.startTime,
          endTime: appointmentForm.endTime,
        }),
      })
      setAppointmentModal(false)
      setAppointmentForm({ patientId: '', startTime: dateInput(1), endTime: dateInput(1, 45), reason: '' })
      setMessage('Appointment scheduled.')
      await loadAppointments()
    } catch (e) { setError((e as Error).message) }
  }

  const patientOptions = useMemo(() => patients.map((patient) => (
    <option key={patient.id} value={patient.id}>{patient.name} · {patient.email}</option>
  )), [patients])

  if (!token) return <Login onLogin={signIn} error={error} />

  const nav = [
    { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
    { id: 'api-explorer' as const, label: 'API Explorer', icon: Command },
    ...(['ADMIN', 'DOCTOR', 'RECEPTIONIST'].includes(role) ? [
      { id: 'patients' as const, label: 'Patients', icon: Users },
      { id: 'appointments' as const, label: 'Appointments', icon: CalendarDays },
    ] : []),
    { id: 'architecture' as const, label: 'System notes', icon: Activity },
    ...(role === 'ADMIN' ? [{ id: 'monitoring' as const, label: 'Monitoring', icon: Gauge }] : []),
  ]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><HeartPulse size={19} strokeWidth={2.2} /></div>
          <div><strong>MediFlow</strong><span>HEALTHCARE PLATFORM</span></div>
        </div>
        <div className="workspace-label">WORKSPACE <span>DEMO</span></div>
        <nav className="side-nav" aria-label="Main navigation">
          {nav.map(({ id, label, icon: Icon }) => (
            <button className={`nav-item ${view === id ? 'active' : ''}`} onClick={() => setView(id)} key={id}>
              <Icon size={17} strokeWidth={1.8} /> <span>{label}</span>
              {id === 'patients' && view === id && <span className="nav-count">{patientCount}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="system-card">
            <span className="system-dot" /> API gateway connected
            <small>Session role · {displayRole}</small>
          </div>
          <button className="nav-item logout-button" onClick={logout}><DoorOpen size={17} /> Sign out</button>
          <div className="sidebar-foot"><span>Healthcare management</span><span>v1.0</span></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{nav.find((item) => item.id === view)?.label}</strong></div>
          <div className="topbar-right"><span className="today-label">{new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</span><div className="avatar">{role.slice(0, 1)}</div><div className="user-meta"><b>{roleNames[role] ?? role}</b><span>{role.toLowerCase()}@clinic.demo</span></div><ChevronDown size={15} color="#78847f" /></div>
        </header>
        {(message || error) && <div className={`notice ${error ? 'notice-error' : ''}`} role="status"><span>{error || message}</span><button onClick={() => { setError(''); setMessage('') }} aria-label="Dismiss"><X size={15} /></button></div>}

        {view === 'overview' && <Overview role={role} patientCount={patientCount} appointments={appointments} onPatients={() => setView('patients')} onAppointments={() => setView('appointments')} />}
        {view === 'api-explorer' && <ApiExplorer token={token} role={role} />}
        {view === 'patients' && <Patients patients={patients} doctors={doctors} count={patientCount} query={query} setQuery={setQuery} loadPatients={loadPatients} loading={loading} onAdd={() => setPatientModal(true)} canAdd={canRegisterPatient} />}
        {view === 'appointments' && <Appointments appointments={appointments} patients={patients} onAdd={() => setAppointmentModal(true)} canAdd={canSchedule} onRefresh={loadAppointments} />}
        {view === 'architecture' && <Architecture />}
        {view === 'monitoring' && role === 'ADMIN' && <Monitoring token={token} />}
      </main>

      {patientModal && <Modal title="Register a patient" eyebrow="PATIENT RECORD" onClose={() => setPatientModal(false)}>
        <form className="form-grid" onSubmit={createPatient}>
          <label className="field full">Full name<input required maxLength={100} value={patientForm.name} onChange={(e) => setPatientForm({ ...patientForm, name: e.target.value })} placeholder="e.g. Jordan Lee" /></label>
          <label className="field">Email address<input required type="email" value={patientForm.email} onChange={(e) => setPatientForm({ ...patientForm, email: e.target.value })} placeholder="name@example.com" /></label>
          <label className="field">Date of birth<input required type="date" value={patientForm.birthDate} onChange={(e) => setPatientForm({ ...patientForm, birthDate: e.target.value })} /></label>
          <label className="field full">Address<input required value={patientForm.address} onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })} placeholder="Street, city, postal code" /></label>
          <label className="field full">Assigned doctor<select value={patientForm.doctorId} onChange={(e) => setPatientForm({ ...patientForm, doctorId: e.target.value })}><option value="">Leave unassigned</option>{doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.email}</option>)}</select></label>
          <div className="form-footer full"><span>Stored in the Patient Service</span><button className="button primary" type="submit"><Plus size={15} /> Save patient</button></div>
        </form>
      </Modal>}

      {appointmentModal && <Modal title="Schedule an appointment" eyebrow="NEW APPOINTMENT" onClose={() => setAppointmentModal(false)}>
        <form className="form-grid" onSubmit={createAppointment}>
          <label className="field full">Patient<select required value={appointmentForm.patientId} onChange={(e) => setAppointmentForm({ ...appointmentForm, patientId: e.target.value })}><option value="">Select a patient</option>{patientOptions}</select></label>
          <label className="field">Starts<input required type="datetime-local" value={appointmentForm.startTime} onChange={(e) => setAppointmentForm({ ...appointmentForm, startTime: e.target.value })} /></label>
          <label className="field">Ends<input required type="datetime-local" value={appointmentForm.endTime} onChange={(e) => setAppointmentForm({ ...appointmentForm, endTime: e.target.value })} /></label>
          <label className="field full">Reason<input required maxLength={255} value={appointmentForm.reason} onChange={(e) => setAppointmentForm({ ...appointmentForm, reason: e.target.value })} placeholder="Consultation, follow-up…" /></label>
          <div className="form-footer full"><span>Saved by the Appointment Service</span><button className="button primary" type="submit"><CalendarDays size={15} /> Schedule</button></div>
        </form>
      </Modal>}
    </div>
  )
}

function Login({ onLogin, error }: { onLogin: (email: string, password: string) => void; error: string }) {
  const [email, setEmail] = useState('admin@clinic.demo')
  const [password, setPassword] = useState('')
  const [showDemo, setShowDemo] = useState(false)
  const demoAccounts = [
    ['ADMIN', 'admin@clinic.demo'], ['DOCTOR', 'doctor@clinic.demo'], ['RECEPTIONIST', 'receptionist@clinic.demo'],
  ]
  return <div className="login-page">
    <section className="login-story">
      <div className="login-brand"><div className="brand-mark"><HeartPulse size={19} /></div><span>MediFlow <small>HEALTHCARE PLATFORM</small></span></div>
      <div className="story-copy"><div className="overline"><span /> CARE, COORDINATED</div><h1>Good care starts<br />with a clear picture.</h1><p>A focused workspace for the people behind every patient visit.</p></div>
      <div className="story-note"><ShieldCheck size={17} /><span>Secure access is checked at the API gateway.</span></div>
      <div className="story-index">PATIENT MANAGEMENT SYSTEM <span>01 / 01</span></div>
    </section>
    <section className="login-panel">
      <div className="login-form-wrap">
        <div className="mobile-login-brand"><div className="brand-mark"><HeartPulse size={18} /></div><span>MediFlow</span></div>
        <div className="login-eyebrow">WELCOME BACK</div>
        <h2>Sign in to your workspace</h2>
        <p className="login-subtitle">Use your clinic account to continue.</p>
        <form className="login-form" onSubmit={(event) => { event.preventDefault(); onLogin(email, password) }}>
          <label className="field">Work email<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="field">Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {error && <div className="login-error">{error}</div>}
          <button className="button primary login-submit" type="submit">Sign in <ArrowRight size={16} /></button>
        </form>
        <button className="demo-toggle" onClick={() => setShowDemo(!showDemo)}><CircleHelp size={15} /> Demo accounts <ChevronDown size={14} className={showDemo ? 'rotate' : ''} /></button>
        {showDemo && <div className="demo-accounts">{demoAccounts.map(([accountRole, accountEmail]) => <button key={accountRole} onClick={() => setEmail(accountEmail)}><span>{accountRole}</span><code>{accountEmail}</code><ArrowDown size={13} /></button>)}<small>Use the demo password configured for this environment.</small></div>}
        <div className="login-foot"><LockKeyhole size={13} /> Your sign-in is handled by the Auth Service</div>
      </div>
      <div className="login-legal">MediFlow · Healthcare Management Platform</div>
    </section>
  </div>
}

function PageHeading({ kicker, title, detail, action }: { kicker: string; title: string; detail: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><div className="page-kicker">{kicker}</div><h1>{title}</h1><p>{detail}</p></div>{action}</div>
}

function Overview({ role, patientCount, appointments, onPatients, onAppointments }: { role: Role; patientCount: number; appointments: Appointment[]; onPatients: () => void; onAppointments: () => void }) {
  const nextAppointments = [...appointments].sort((a, b) => a.startTime.localeCompare(b.startTime)).slice(0, 4)
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.'
  const roleIntro: Record<string, string> = {
    ADMIN: 'Review clinic activity and manage access to operational tools.',
    DOCTOR: 'Review your assigned patients and upcoming appointments.',
    RECEPTIONIST: 'Coordinate patient records and the upcoming appointment schedule.',
    USER: 'Your account is signed in. Patient self-service records are not configured for this demo account.',
  }
  return <div className="page-content">
    <PageHeading kicker={`${new Intl.DateTimeFormat('en', { weekday: 'long' }).format(new Date()).toUpperCase()} · MEDIFLOW`} title={greeting} detail={roleIntro[role] ?? 'Here is your MediFlow workspace.'} />
    {role === 'USER' ? <section className="surface-panel patient-access-card">
      <div className="monitoring-card-icon grafana-icon"><HeartPulse size={21} /></div>
      <div><div className="panel-kicker">PATIENT PORTAL</div><h2>Welcome to MediFlow</h2>
        <p>This demo account does not have a patient profile linked to it yet. Ask an administrator to create and assign a patient record before using patient self-service.</p></div>
    </section> : <>
    <div className="metrics-row">
      <article className="metric-card"><div className="metric-top"><span>REGISTERED PATIENTS</span><Users size={17} /></div><strong>{patientCount}</strong><div className="metric-foot"><span className="tiny-dot green" /> Records in Patient Service <button onClick={onPatients} aria-label="View patients"><ArrowUpRight size={15} /></button></div></article>
      <article className="metric-card"><div className="metric-top"><span>UPCOMING · 90 DAYS</span><CalendarDays size={17} /></div><strong>{appointments.length}</strong><div className="metric-foot"><span className="tiny-dot blue" /> Schedule in Appointment Service <button onClick={onAppointments} aria-label="View appointments"><ArrowUpRight size={15} /></button></div></article>
      <article className="metric-card access-metric"><div className="metric-top"><span>YOUR ACCESS</span><ShieldCheck size={17} /></div><strong className="role-metric">{roleNames[sessionStorage.getItem('clinic-role') ?? ''] ?? 'Verified'}</strong><div className="metric-foot"><span className="tiny-dot amber" /> Permissions enforced by the gateway</div></article>
    </div>
    <div className="overview-grid">
      <section className="surface-panel upcoming-panel">
        <div className="panel-heading"><div><div className="panel-kicker">NEXT ON THE CALENDAR</div><h2>Upcoming appointments</h2></div><button className="text-link" onClick={onAppointments}>Full schedule <ArrowRight size={14} /></button></div>
        {nextAppointments.length ? <div className="appointment-preview">{nextAppointments.map((item) => <div className="appointment-preview-row" key={item.id}><div className="date-block"><b>{new Date(item.startTime).getDate()}</b><span>{new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(item.startTime)).toUpperCase()}</span></div><div className="appointment-preview-info"><b>{item.patientName || 'Patient'}</b><span>{item.reason}</span></div><div className="appointment-preview-time"><Clock3 size={14} />{new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(new Date(item.startTime))}</div></div>)}</div> : <div className="empty-state small-empty"><CalendarDays size={20} /><span>No upcoming appointments in the next 90 days.</span></div>}
      </section>
      <section className="surface-panel quick-panel">
        <div className="panel-heading"><div><div className="panel-kicker">SHORTCUTS</div><h2>Quick actions</h2></div><Command size={17} className="muted-icon" /></div>
        <button className="quick-action" onClick={onPatients}><span className="quick-icon warm"><Users size={17} /></span><span><b>Find a patient</b><small>Search by name or email</small></span><ArrowRight size={15} /></button>
        <button className="quick-action" onClick={onAppointments}><span className="quick-icon cool"><CalendarDays size={17} /></span><span><b>View schedule</b><small>Appointments over 90 days</small></span><ArrowRight size={15} /></button>
        <div className="quick-note"><Stethoscope size={15} /> Keep patient details current before scheduling.</div>
      </section>
    </div>
    <div className="overview-foot"><span><Activity size={14} /> LIVE SERVICE DATA</span><span>Patient · Appointment · Auth</span></div>
    </>}
  </div>
}

function Patients({ patients, doctors, count, query, setQuery, loadPatients, loading, onAdd, canAdd }: {
  patients: Patient[]; doctors: Doctor[]; count: number; query: string; setQuery: (value: string) => void;
  loadPatients: (value?: string) => Promise<void>; loading: boolean; onAdd: () => void; canAdd: boolean
}) {
  const [draft, setDraft] = useState(query)
  useEffect(() => setDraft(query), [query])
  return <div className="page-content">
    <PageHeading kicker="PATIENT DIRECTORY" title="Patients" detail="Search and review patient records held by the Patient Service." action={canAdd ? <button className="button primary" onClick={onAdd}><Plus size={16} /> Register patient</button> : undefined} />
    <section className="surface-panel directory-panel">
      <div className="directory-toolbar"><div className="directory-count"><b>{count}</b> patient records</div><form className="search-form" onSubmit={(event) => { event.preventDefault(); setQuery(draft); void loadPatients(draft) }}><Search size={16} /><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Search name or email" /><button type="submit">Search</button></form></div>
      <div className="table-wrap"><table><thead><tr><th>NAME <ArrowDown size={12} /></th><th>EMAIL</th><th>DATE OF BIRTH</th><th>ASSIGNED DOCTOR</th><th>ADDRESS</th></tr></thead><tbody>
        {patients.map((patient) => <tr key={patient.id}><td><div className="patient-name-cell"><div className="patient-avatar">{patient.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</div><div><b>{patient.name}</b><small>Patient record</small></div></div></td><td>{patient.email}</td><td>{humanDate(patient.dateOfBirth)}</td><td>{doctors.find((doctor) => doctor.id === patient.doctorId)?.email ?? (patient.doctorId ? 'Assigned clinician' : 'Unassigned')}</td><td className="address-cell">{patient.address}</td></tr>)}
      </tbody></table>
      {loading && <div className="table-state">Loading patient records…</div>}
      {!loading && patients.length === 0 && <div className="empty-state"><Search size={22} /><b>No matching patients</b><span>Try another name or email address.</span></div>}
      </div>
      <div className="table-foot"><span>Showing {patients.length} of {count} records</span><span>Sorted by name · ascending</span></div>
    </section>
    {!canAdd && <p className="permission-note"><ShieldCheck size={15} /> Your role can review records. Registration is available to Admin and Receptionist.</p>}
  </div>
}

function Appointments({ appointments, patients, onAdd, canAdd, onRefresh }: { appointments: Appointment[]; patients: Patient[]; onAdd: () => void; canAdd: boolean; onRefresh: () => void }) {
  const sorted = [...appointments].sort((a, b) => a.startTime.localeCompare(b.startTime))
  return <div className="page-content">
    <PageHeading kicker="CARE CALENDAR" title="Appointments" detail="Upcoming visits for the next 90 days, sourced from the Appointment Service." action={<div className="heading-actions"><button className="button secondary" onClick={onRefresh}><Activity size={15} /> Refresh</button>{canAdd && <button className="button primary" onClick={onAdd}><Plus size={16} /> Schedule visit</button>}</div>} />
    <div className="schedule-summary"><div><span className="summary-icon"><CalendarDays size={19} /></span><span><b>{appointments.length} scheduled</b><small>Across the next 90 days</small></span></div><span className="summary-period"><span className="tiny-dot green" /> LIVE SCHEDULE</span></div>
    <section className="surface-panel schedule-panel"><div className="panel-heading schedule-panel-heading"><div><div className="panel-kicker">UPCOMING VISITS</div><h2>Appointment list</h2></div><span className="list-count">{sorted.length} {sorted.length === 1 ? 'visit' : 'visits'}</span></div>
      {sorted.length ? <div className="schedule-list">{sorted.map((appointment) => <div className="schedule-row" key={appointment.id}><div className="schedule-date"><span>{new Intl.DateTimeFormat('en', { weekday: 'short' }).format(new Date(appointment.startTime)).toUpperCase()}</span><b>{new Date(appointment.startTime).getDate()}</b><small>{new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(appointment.startTime))}</small></div><div className="schedule-main"><div><b>{appointment.patientName || patients.find((p) => p.id === appointment.patientId)?.name || 'Patient'}</b><span>{appointment.reason}</span></div><div className="schedule-time"><Clock3 size={15} /><span>{humanDate(appointment.startTime, true)}<small>until {new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(new Date(appointment.endTime))}</small></span></div></div><span className="appointment-status"><span /> Scheduled</span></div>)}</div> : <div className="empty-state"><CalendarDays size={23} /><b>Your schedule is clear</b><span>No visits are booked in the next 90 days.</span>{canAdd && <button className="button secondary" onClick={onAdd}><Plus size={14} /> Schedule a visit</button>}</div>}
    </section>
  </div>
}

function Architecture() {
  const services = [
    { name: 'API Gateway', detail: 'Single browser entry point · routing · JWT role checks', tone: 'navy' },
    { name: 'Auth Service', detail: 'Login · password verification · signed JWT roles', tone: 'sage' },
    { name: 'Patient Service', detail: 'Patient records · PostgreSQL · Redis · patient search', tone: 'blue' },
    { name: 'Appointment Service', detail: 'Scheduling · appointment database · patient event cache', tone: 'sand' },
    { name: 'Billing Service', detail: 'Billing account request endpoint over gRPC', tone: 'rose' },
    { name: 'Analytics Service', detail: 'Consumes patient events from Kafka', tone: 'purple' },
    { name: 'Prometheus', detail: 'Scrapes Spring Actuator metrics every 15 seconds', tone: 'blue' },
    { name: 'Grafana', detail: 'Monitoring dashboards backed by Prometheus', tone: 'sage' },
  ]
  return <div className="page-content">
    <PageHeading kicker="UNDER THE HOOD" title="How the pieces connect" detail="A small map of the services behind this workspace. Each line represents an existing request or event path." />
    <section className="architecture-map surface-panel"><div className="architecture-client"><div className="architecture-client-icon"><Command size={19} /></div><div><b>This workspace</b><span>React · TypeScript · Vite</span></div><ArrowRight size={16} /></div><div className="architecture-services">{services.map((service) => <div className="architecture-service" key={service.name}><div className={`service-mark ${service.tone}`}><span /></div><div><b>{service.name}</b><span>{service.detail}</span></div></div>)}</div></section>
    <div className="communication-grid"><section className="surface-panel communication-card"><div className="communication-icon rest"><ArrowRight size={16} /></div><div><div className="panel-kicker">SYNCHRONOUS</div><h2>REST through the gateway</h2><p>The browser signs in with Auth Service, then sends a bearer token to the gateway. The gateway checks that token and applies the role rules before forwarding patient or appointment requests.</p></div></section><section className="surface-panel communication-card"><div className="communication-icon events"><Activity size={16} /></div><div><div className="panel-kicker">SERVICE TO SERVICE</div><h2>gRPC and Kafka</h2><p>Patient creation calls Billing over gRPC and publishes patient events to Kafka. Analytics and Appointment consume events independently. Redis caches patient list responses.</p></div></section></div>
    <div className="architecture-foot"><span><CircleHelp size={15} /> Easy to walk through</span><span>6 services · 3 communication styles</span></div>
  </div>
}

type PrometheusTarget = { metric: { job?: string; instance?: string }; value: [number, string] }
type PrometheusQueryResponse = { status: string; data?: { result?: PrometheusTarget[] } }

function Monitoring({ token }: { token: string }) {
  const prometheus = import.meta.env.VITE_PROMETHEUS_URL ?? 'http://localhost:9090'
  const grafana = import.meta.env.VITE_GRAFANA_URL ?? 'http://localhost:3001'
  const prometheusQueryUi = `${prometheus}/graph?g0.expr=up&g0.tab=1`
  const [targets, setTargets] = useState<PrometheusTarget[]>([])
  const [loadingTargets, setLoadingTargets] = useState(true)
  const [targetError, setTargetError] = useState('')
  const loadTargets = useCallback(async () => {
    setLoadingTargets(true)
    try {
      const response = await request<PrometheusQueryResponse>('/admin/monitoring/prometheus/api/v1/query?query=up', token)
      setTargets(response.data?.result ?? [])
      setTargetError('')
    } catch (e) {
      const message = (e as Error).message
      setTargetError(message === 'Failed to fetch'
        ? `Cannot reach the API Gateway at ${API}. Check that the gateway is running, was rebuilt with the monitoring route, and allows this frontend origin.`
        : message)
    }
    finally { setLoadingTargets(false) }
  }, [token])
  useEffect(() => { void loadTargets() }, [loadTargets])

  return <div className="page-content">
    <PageHeading kicker="ADMINISTRATOR TOOLS" title="Service monitoring" detail="View live Prometheus scrape status here, then explore the provisioned Grafana dashboard below." />
    <div className="monitoring-grid">
      <section className="surface-panel monitoring-card">
        <div className="monitoring-card-icon prometheus-icon"><Activity size={21} /></div>
        <div className="panel-kicker">METRICS AND TARGET HEALTH</div>
        <h2>Prometheus</h2>
        <p>Live service target health from the Prometheus <code>up</code> query through the admin-protected API Gateway.</p>
        <button className="button primary" onClick={() => void loadTargets()} disabled={loadingTargets}>{loadingTargets ? 'Refreshing…' : 'Refresh service status'} <Activity size={15} /></button>
        <a className="button secondary monitoring-open-link" href={prometheusQueryUi} target="_blank" rel="noreferrer">Open Prometheus query UI <ExternalLink size={15} /></a>
        <span className="monitoring-endpoint"><code>GET /admin/monitoring/prometheus/api/v1/query?query=up</code></span>
        <div className="target-status-list" aria-live="polite">
          {targetError && <p className="target-error">Prometheus status unavailable: {targetError}</p>}
          {!targetError && !loadingTargets && targets.length === 0 && <p className="target-error">No Prometheus targets returned. Check Prometheus and its scrape configuration.</p>}
          {targets.map((target) => <div className="target-status-row" key={`${target.metric.job}-${target.metric.instance}`}><span className={`target-dot ${target.value[1] === '1' ? 'up' : 'down'}`} /><b>{target.metric.job ?? 'Service'}</b><code>{target.metric.instance}</code><span className="target-state">{target.value[1] === '1' ? 'Up' : 'Down'}</span></div>)}
        </div>
      </section>
      <section className="surface-panel monitoring-card">
        <div className="monitoring-card-icon grafana-icon"><Gauge size={21} /></div>
        <div className="panel-kicker">DASHBOARDS</div>
        <h2>Grafana</h2>
        <p>Sign in to Grafana to explore metrics and create or edit dashboards. The Prometheus data source and MediFlow overview dashboard are provisioned for you.</p>
        <a className="button secondary" href={`${grafana}/login`} target="_blank" rel="noreferrer">Open Grafana sign-in <ExternalLink size={15} /></a>
        <span className="monitoring-endpoint"><code>Spring services: /actuator/prometheus</code></span>
      </section>
    </div>
    <section className="surface-panel grafana-embed-panel">
      <div className="grafana-embed-heading"><div><div className="panel-kicker">LIVE DASHBOARD</div><h2>MediFlow service overview</h2></div><span>Read-only dashboard</span></div>
      <iframe title="MediFlow service monitoring dashboard" src={`${grafana}/d/mediflow-overview/mediflow-service-overview?orgId=1&kiosk`} loading="lazy" />
    </section>
    <p className="monitoring-note"><ShieldCheck size={16} /> The in-app service status uses the Admin-protected gateway route. Prometheus and Grafana open in separate tabs; Grafana uses its own sign-in for dashboard access and editing.</p>
  </div>
}

function ApiExplorer({ token, role }: { token: string; role: Role }) {
  const [selected, setSelected] = useState<ApiExample>(apiExamples[0])
  const [path, setPath] = useState(selected.path)
  const [body, setBody] = useState(selected.body ?? '')
  const [result, setResult] = useState('Choose an endpoint and run a request to see its response here.')
  const [busy, setBusy] = useState(false)
  const [group, setGroup] = useState('All')
  const groups = ['All', ...Array.from(new Set(apiExamples.map((item) => item.group)))]
  const visible = group === 'All' ? apiExamples : apiExamples.filter((item) => item.group === group)

  function choose(item: ApiExample) {
    setSelected(item)
    setPath(item.path)
    setBody(item.body ?? '')
    setResult('Choose an endpoint and run a request to see its response here.')
  }

  async function runRequest() {
    setBusy(true)
    setResult('Sending request…')
    try {
      const response = await fetch(`${API}${path}`, {
        method: selected.method,
        headers: {
          ...(selected.body ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(selected.body && selected.method !== 'GET' && selected.method !== 'DELETE' ? { body } : {}),
      })
      const text = await response.text()
      let formatted = text
      try { formatted = JSON.stringify(JSON.parse(text), null, 2) } catch { /* keep plain text response */ }
      setResult(`${response.status} ${response.statusText}\n\n${formatted || '(empty response)'}`)
    } catch (e) {
      setResult(`Request error\n\n${(e as Error).message}`)
    } finally { setBusy(false) }
  }

  return <div className="page-content api-explorer-page">
    <PageHeading kicker="IN-APP API REFERENCE" title="API Explorer" detail="Browse what each route does, see sample requests, and try calls with your signed-in account." action={<a className="button secondary swagger-link" href={`${API}/swagger-ui.html`} target="_blank" rel="noreferrer">Full Swagger UI <ExternalLink size={15} /></a>} />
    <div className="api-filter-row" role="tablist" aria-label="Filter API services">
      {groups.map((item) => <button key={item} role="tab" aria-selected={group === item} className={group === item ? 'selected' : ''} onClick={() => setGroup(item)}>{item}</button>)}
    </div>
    <div className="api-explorer-layout">
      <section className="surface-panel endpoint-list" aria-label="Available API endpoints">
        {visible.map((item) => <button key={`${item.method}:${item.path}`} className={`endpoint-item ${selected === item ? 'selected' : ''}`} onClick={() => choose(item)}>
          <span className={`method-badge method-${item.method.toLowerCase()}`}>{item.method}</span>
          <span className="endpoint-item-copy"><b>{item.title}</b><code>{item.path}</code></span>
          <ArrowRight size={15} />
        </button>)}
      </section>
      <section className="surface-panel endpoint-detail">
        <div className="endpoint-detail-heading"><span className={`method-badge method-${selected.method.toLowerCase()}`}>{selected.method}</span><div><div className="panel-kicker">{selected.group.toUpperCase()}</div><h2>{selected.title}</h2></div></div>
        <p>{selected.description}</p>
        <div className="endpoint-access"><ShieldCheck size={15} /> Access: <b>{selected.access}</b><span>Current role · {roleNames[role] ?? role}</span></div>
        <label className="api-field">Gateway path<input value={path} onChange={(event) => setPath(event.target.value)} spellCheck={false} /></label>
        {selected.body && <label className="api-field">JSON request body<textarea value={body} onChange={(event) => setBody(event.target.value)} rows={10} spellCheck={false} /></label>}
        <button className="button primary api-run-button" onClick={() => void runRequest()} disabled={busy || !path.startsWith('/')}>{busy ? 'Sending…' : 'Send request'} <ArrowRight size={15} /></button>
        <div className="api-response-heading"><b>Response</b><span>Uses your current MediFlow session</span></div>
        <pre className="api-response" aria-live="polite">{result}</pre>
        <p className="api-safety-note">Write and delete requests change project data. Review the request body and path before sending.</p>
      </section>
    </div>
  </div>
}

function Modal({ title, eyebrow, onClose, children }: { title: string; eyebrow: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><div><div className="page-kicker">{eyebrow}</div><h2 id="modal-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={17} /></button></div>{children}</section></div>
}
