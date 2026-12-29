import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowDown, ArrowRight, ArrowUpRight, CalendarDays, ChevronDown,
  CircleHelp, Clock3, Command, DoorOpen, HeartPulse, LayoutDashboard,
  LockKeyhole, Plus, Search, ShieldCheck, Stethoscope, Users, X,
} from 'lucide-react'

const API = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4004'
type Role = 'ADMIN' | 'DOCTOR' | 'RECEPTIONIST' | string
type Patient = { id: string; name: string; email: string; address: string; dateOfBirth: string; doctorId?: string | null }
type Doctor = { id: string; email: string }
type Appointment = {
  id: string; patientId: string; patientName: string; startTime: string; endTime: string; reason: string; doctorId?: string | null
}
type PatientPage = { patients: Patient[]; totalElements: number; totalPages: number; page: number }
type View = 'overview' | 'patients' | 'appointments' | 'architecture'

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
      })
      .catch(() => logout())
    void loadPatients()
    void loadAppointments()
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
    { id: 'patients' as const, label: 'Patients', icon: Users },
    { id: 'appointments' as const, label: 'Appointments', icon: CalendarDays },
    { id: 'architecture' as const, label: 'System notes', icon: Activity },
  ]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand-lockup">
          <div className="brand-mark"><HeartPulse size={19} strokeWidth={2.2} /></div>
          <div><strong>Northstar</strong><span>CLINIC PORTAL</span></div>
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
          <div className="sidebar-foot"><span>Patient Management</span><span>v1.0</span></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{nav.find((item) => item.id === view)?.label}</strong></div>
          <div className="topbar-right"><span className="today-label">{new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())}</span><div className="avatar">{role.slice(0, 1)}</div><div className="user-meta"><b>{roleNames[role] ?? role}</b><span>{role.toLowerCase()}@clinic.demo</span></div><ChevronDown size={15} color="#78847f" /></div>
        </header>
        {(message || error) && <div className={`notice ${error ? 'notice-error' : ''}`} role="status"><span>{error || message}</span><button onClick={() => { setError(''); setMessage('') }} aria-label="Dismiss"><X size={15} /></button></div>}

        {view === 'overview' && <Overview patientCount={patientCount} appointments={appointments} onPatients={() => setView('patients')} onAppointments={() => setView('appointments')} />}
        {view === 'patients' && <Patients patients={patients} doctors={doctors} count={patientCount} query={query} setQuery={setQuery} loadPatients={loadPatients} loading={loading} onAdd={() => setPatientModal(true)} canAdd={canRegisterPatient} />}
        {view === 'appointments' && <Appointments appointments={appointments} patients={patients} onAdd={() => setAppointmentModal(true)} canAdd={canSchedule} onRefresh={loadAppointments} />}
        {view === 'architecture' && <Architecture />}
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
  const [password, setPassword] = useState('demo-pass-2026')
  const [showDemo, setShowDemo] = useState(false)
  const demoAccounts = [
    ['ADMIN', 'admin@clinic.demo'], ['DOCTOR', 'doctor@clinic.demo'], ['RECEPTIONIST', 'receptionist@clinic.demo'],
  ]
  return <div className="login-page">
    <section className="login-story">
      <div className="login-brand"><div className="brand-mark"><HeartPulse size={19} /></div><span>Northstar <small>CLINIC</small></span></div>
      <div className="story-copy"><div className="overline"><span /> CARE, COORDINATED</div><h1>Good care starts<br />with a clear picture.</h1><p>A focused workspace for the people behind every patient visit.</p></div>
      <div className="story-note"><ShieldCheck size={17} /><span>Secure access is checked at the API gateway.</span></div>
      <div className="story-index">PATIENT MANAGEMENT SYSTEM <span>01 / 01</span></div>
    </section>
    <section className="login-panel">
      <div className="login-form-wrap">
        <div className="mobile-login-brand"><div className="brand-mark"><HeartPulse size={18} /></div><span>Northstar Clinic</span></div>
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
        {showDemo && <div className="demo-accounts">{demoAccounts.map(([accountRole, accountEmail]) => <button key={accountRole} onClick={() => { setEmail(accountEmail); setPassword('demo-pass-2026') }}><span>{accountRole}</span><code>{accountEmail}</code><ArrowDown size={13} /></button>)}<small>Default demo password: <b>demo-pass-2026</b></small></div>}
        <div className="login-foot"><LockKeyhole size={13} /> Your sign-in is handled by the Auth Service</div>
      </div>
      <div className="login-legal">Northstar Clinic · Demonstration environment</div>
    </section>
  </div>
}

function PageHeading({ kicker, title, detail, action }: { kicker: string; title: string; detail: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><div className="page-kicker">{kicker}</div><h1>{title}</h1><p>{detail}</p></div>{action}</div>
}

function Overview({ patientCount, appointments, onPatients, onAppointments }: { patientCount: number; appointments: Appointment[]; onPatients: () => void; onAppointments: () => void }) {
  const nextAppointments = [...appointments].sort((a, b) => a.startTime.localeCompare(b.startTime)).slice(0, 4)
  return <div className="page-content">
    <PageHeading kicker={`${new Intl.DateTimeFormat('en', { weekday: 'long' }).format(new Date()).toUpperCase()} · CARE COORDINATION`} title="Good morning." detail="Here’s the clinic at a glance. Your numbers come directly from the services." />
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
  ]
  return <div className="page-content">
    <PageHeading kicker="UNDER THE HOOD" title="How the pieces connect" detail="A small map of the services behind this workspace. Each line represents an existing request or event path." />
    <section className="architecture-map surface-panel"><div className="architecture-client"><div className="architecture-client-icon"><Command size={19} /></div><div><b>This workspace</b><span>React · TypeScript · Vite</span></div><ArrowRight size={16} /></div><div className="architecture-services">{services.map((service) => <div className="architecture-service" key={service.name}><div className={`service-mark ${service.tone}`}><span /></div><div><b>{service.name}</b><span>{service.detail}</span></div></div>)}</div></section>
    <div className="communication-grid"><section className="surface-panel communication-card"><div className="communication-icon rest"><ArrowRight size={16} /></div><div><div className="panel-kicker">SYNCHRONOUS</div><h2>REST through the gateway</h2><p>The browser signs in with Auth Service, then sends a bearer token to the gateway. The gateway checks that token and applies the role rules before forwarding patient or appointment requests.</p></div></section><section className="surface-panel communication-card"><div className="communication-icon events"><Activity size={16} /></div><div><div className="panel-kicker">SERVICE TO SERVICE</div><h2>gRPC and Kafka</h2><p>Patient creation calls Billing over gRPC and publishes patient events to Kafka. Analytics and Appointment consume events independently. Redis caches patient list responses.</p></div></section></div>
    <div className="architecture-foot"><span><CircleHelp size={15} /> Easy to walk through</span><span>6 services · 3 communication styles</span></div>
  </div>
}

function Modal({ title, eyebrow, onClose, children }: { title: string; eyebrow: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-heading"><div><div className="page-kicker">{eyebrow}</div><h2 id="modal-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={17} /></button></div>{children}</section></div>
}
