import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, Refrigerator, AlertCircle, Wrench, ClipboardList, Layers, BookOpen, FileText, RotateCcw, LogOut, Menu, PanelLeftClose, PanelLeftOpen, X, CheckCircle2, Info, AlertTriangle,
} from 'lucide-react';
import { useStore, freshState, resetDemo } from './state/store';
import { useRoute, navigate } from './state/router';
import { MANAGERS, ZONES } from './data/seed';
import { DATA_AS_OF, fmtDateYear, fmtTime } from './data/time';
import { isRepairOverdue } from './data/derive';
import type { ZoneFilter } from './data/types';
import { Overview } from './pages/Overview';
import { Coolers } from './pages/Coolers';
import { Issues } from './pages/Issues';
import { IssueReview } from './pages/IssueReview';
import { ActionWizard } from './pages/ActionWizard';
import { Requests } from './pages/Requests';
import { RequestTracking } from './pages/RequestTracking';
import { FieldTasks } from './pages/FieldTasks';
import { SupportingFlows } from './flows/SupportingFlows';
import { Brief } from './pages/Brief';
import { MobileStandalone } from './flows/MobileApp';
import { Login, isSignedIn, signOut } from './pages/Login';
import { WalkthroughTracker } from './components/Guide';
import { ROLE_HOME, ROLE_NAV } from './components/Role';
import howItWorks from './assets/how-it-works.jpg';
import { CoolerDrawer } from './components/CoolerDrawer';
import { ProblemDrawer } from './components/ProblemDrawer';
import { LogComplaintDialog } from './components/LogComplaintDialog';
import { Modal, useTruncationTitles } from './components/ui';

const NAV = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'coolers', label: 'Coolers', icon: Refrigerator },
  { key: 'issues', label: 'Problems', icon: AlertCircle },
  { key: 'requests', label: 'Repair jobs', icon: Wrench },
  { key: 'field', label: 'Rep visits', icon: ClipboardList },
] as const;

export default function App() {
  const route = useRoute();
  if (route.path[0] === 'mobile') return <MobileStandalone />;
  // Shared root link always lands on sign-in; deep links need a session and return to the page after sign-in.
  if (route.path[0] === 'login' || !route.raw) return <Login />;
  if (!isSignedIn()) return <Login next={route.raw} />;
  return <Shell />;
}

function Shell() {
  useTruncationTitles();
  const { state, dispatch, toasts, dismissToast } = useStore();
  const route = useRoute();
  const [guideOpen, setGuideOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const page = route.path[0];
  const [navPref, setNavPref] = useState(() => {
    try { return localStorage.getItem('thanda.nav') === 'collapsed'; } catch { return false; }
  });
  // Map view collapses the sidebar to give the map room; toggling there is temporary and doesn't change the saved preference.
  const isMap = page === 'coolers' && route.query.get('view') === 'map';
  const [mapNav, setMapNav] = useState<boolean | null>(null);
  useEffect(() => setMapNav(null), [isMap]);
  const collapsed = isMap ? mapNav ?? true : navPref;
  const toggleNav = () => {
    if (isMap) return setMapNav(!collapsed);
    setNavPref(!collapsed);
    try { localStorage.setItem('thanda.nav', collapsed ? 'open' : 'collapsed'); } catch { /* storage blocked */ }
  };

  useEffect(() => setNavOpen(false), [route.raw]);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true });
  }, [route.path.join('/')]);

  const counts = useMemo(() => {
    const inZone = (cid: string) => state.zone === 'All' || state.coolers.find((c) => c.id === cid)?.zone === state.zone;
    const openIssues = state.issues.filter((i) => i.status !== 'closed' && inZone(i.coolerId)).length;
    const overdue = state.requests.filter((r) => inZone(r.coolerId) && isRepairOverdue(r, state.issues.find((i) => i.id === r.issueId))).length;
    const field = state.requests.filter((r) => inZone(r.coolerId) && r.stage !== 'closed' && (r.actionType === 'inspection' || r.actionType === 'conversation')).length;
    return { issues: openIssues, requests: overdue, field };
  }, [state]);

  const crumbs = breadcrumb(route.path, state.role);
  const zoneName = state.zone === 'All' ? 'All zones' : `${state.zone} zone`;
  const profile =
    state.role === 'manager'
      ? { name: MANAGERS[state.zone === 'All' ? 'North' : state.zone], role: `Zonal Sales Manager · ${state.zone === 'All' ? 'North' : state.zone}` }
      : { name: 'Rahul Menon', role: 'Service Desk Agent · National' };

  return (
    <div className="app">
      <a className="skip" href="#main">Skip to content</a>
      <aside className={`sidebar ${navOpen ? 'sidebar--open' : ''} ${collapsed ? 'sidebar--collapsed' : ''}`} aria-label="Primary">
        <div className="brand">
          <span className="brand__mark" aria-hidden>
            <svg viewBox="0 0 32 32" width="28" height="28"><rect width="32" height="32" rx="8" fill="currentColor" /><path d="M16 7v18M8.2 11.5l15.6 9M8.2 20.5l15.6-9" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></svg>
          </span>
          <span className="brand__text">
            <span className="brand__name">Thanda</span>
            <span className="brand__sub">Cooler Operations</span>
          </span>
          <button className="icon-btn sidebar__toggle" onClick={toggleNav} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
          <button className="icon-btn sidebar__close" onClick={() => setNavOpen(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <nav className="nav">
          <div className="nav__group" aria-hidden>Operations</div>
          {NAV.filter((n) => ROLE_NAV[state.role].includes(n.key)).sort((a, b) => ROLE_NAV[state.role].indexOf(a.key) - ROLE_NAV[state.role].indexOf(b.key)).map((n) => {
            const Icon = n.icon;
            const active = page === n.key;
            const count = n.key === 'issues' ? counts.issues : n.key === 'requests' ? counts.requests : n.key === 'field' ? counts.field : 0;
            return (
              <a key={n.key} href={`#/${n.key}`} className={`nav__item ${active ? 'nav__item--active' : ''}`} aria-current={active ? 'page' : undefined} title={collapsed ? n.label : undefined}>
                <Icon size={18} aria-hidden />
                <span className="side-label">{n.label}</span>
                {count > 0 && (
                  <span className={`nav__count ${n.key === 'requests' ? 'nav__count--critical' : ''}`} title={n.key === 'requests' ? 'Late repairs' : undefined}>
                    {count}
                    <span className="sr-only">{n.key === 'requests' ? ' late' : ' open'}</span>
                  </span>
                )}
              </a>
            );
          })}
          <div className="nav__group nav__group--sep" aria-hidden>Submission</div>
          <a href="#/brief" className={`nav__item nav__item--muted ${page === 'brief' ? 'nav__item--active' : ''}`} aria-current={page === 'brief' ? 'page' : undefined} title={collapsed ? 'Brief & flow map' : undefined}>
            <FileText size={18} aria-hidden />
            <span className="side-label">Brief &amp; flow map</span>
          </a>
          <a href="#/flows/w1" className={`nav__item nav__item--muted ${page === 'flows' ? 'nav__item--active' : ''}`} title={collapsed ? 'Supporting flows' : undefined}>
            <Layers size={18} aria-hidden />
            <span className="side-label">Supporting flows</span>
          </a>
        </nav>
        <div className="sidebar__foot">
          <button className="proto-link" onClick={() => setGuideOpen(true)} title={collapsed ? 'How it works' : undefined}>
            <BookOpen size={16} aria-hidden /> <span className="side-label">How it works</span>
          </button>
          <button className="proto-link" onClick={() => setConfirmReset(true)} title={collapsed ? 'Reset demo' : undefined}>
            <RotateCcw size={16} aria-hidden /> <span className="side-label">Reset demo</span>
          </button>
          <div className="profile">
            <span className="avatar" aria-hidden title={collapsed ? `${profile.name} · ${profile.role}` : undefined}>{profile.name.split(' ').map((p) => p[0]).join('')}</span>
            <span className="profile__text">
              <span className="profile__name">{profile.name}</span>
              <span className="profile__role">{profile.role}</span>
            </span>
            <button className="icon-btn profile__out" onClick={() => setConfirmOut(true)} aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
          </div>
        </div>
      </aside>
      {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}

      <div className="main-col">
        <header className="topbar">
          <button className="icon-btn topbar__menu" onClick={() => setNavOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <nav aria-label="Breadcrumb" className="crumbs">
            <ol>
              {crumbs.map((c, i) => (
                <li key={i}>
                  {c.href && i < crumbs.length - 1 ? <a href={c.href}>{c.label}</a> : <span aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{c.label}</span>}
                </li>
              ))}
            </ol>
          </nav>
          <div className="topbar__right">
            <label className="zone-select">
              <span className="sr-only">Zone</span>
              <select value={state.zone} onChange={(e) => dispatch({ type: 'SET_ZONE', zone: e.target.value as ZoneFilter })}>
                {state.role === 'desk' && <option value="All">All zones</option>}
                {ZONES.map((z) => <option key={z} value={z}>{z} zone</option>)}
              </select>
            </label>
            <span className="updated" title="Sensor and visit data reference time for this prototype">
              <span className="updated__dot" aria-hidden /> Data updated {fmtDateYear(DATA_AS_OF)}, {fmtTime(DATA_AS_OF)} IST
            </span>
            <div className="segmented" role="radiogroup" aria-label="View as role">
              {(['manager', 'desk'] as const).map((r) => (
                <button key={r} role="radio" aria-checked={state.role === r} className={state.role === r ? 'is-on' : ''} onClick={() => { if (state.role !== r) { dispatch({ type: 'SET_ROLE', role: r }); navigate(ROLE_HOME[r]); } }}>
                  {r === 'manager' ? 'Manager' : 'Service desk'}
                </button>
              ))}
            </div>
          </div>
        </header>

        <main id="main" tabIndex={-1} className="content" aria-label={`${crumbs[crumbs.length - 1]?.label ?? ''} — ${zoneName}`}>
          <Page />
        </main>
      </div>

      <CoolerDrawer />
      <ProblemDrawer />
      <LogComplaintDialog />
      <WalkthroughTracker />
      <Modal open={guideOpen} onClose={() => setGuideOpen(false)} title="How Thanda works" wide>
        <img src={howItWorks} className="how-img" alt="How Thanda works, in 8 steps: 1 Shopkeeper reports a cooler not cooling. 2 Check evidence: sensor for smart coolers, rep visit for basic ones. 3 Manager picks which cooler needs help first. 4 Service desk checks the cause. 5 Work is given to a field rep or technician. 6 Field team visits and records what they find, repairing if a fault is confirmed. 7 Shopkeeper is told the visit time. 8 Cooling is checked and the problem is closed." />
      </Modal>
      <Modal
        open={confirmOut}
        onClose={() => setConfirmOut(false)}
        title="Sign out?"
        footer={
          <>
            <button className="btn" onClick={() => setConfirmOut(false)}>Cancel</button>
            <button className="btn btn--primary" onClick={() => { setConfirmOut(false); signOut(); }}>
              <LogOut size={16} aria-hidden /> Sign out
            </button>
          </>
        }
      >
        <p>You’ll return to the sign-in screen as <b>{profile.name}</b>. Changes you made to the demo data stay saved in this browser.</p>
      </Modal>
      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset demo data?"
        footer={
          <>
            <button className="btn" onClick={() => setConfirmReset(false)}>Cancel</button>
            <button
              className="btn btn--primary"
              onClick={() => {
                resetDemo();
                dispatch({ type: 'RESET', state: freshState() });
                setConfirmReset(false);
                navigate('overview');
              }}
            >
              Reset demo
            </button>
          </>
        }
      >
        <p>All requests, inspections, messages and status changes made in this browser will be cleared and the sample data restored.</p>
      </Modal>

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.tone ?? 'info'}`}>
            {t.tone === 'success' ? <CheckCircle2 size={16} aria-hidden /> : t.tone === 'warning' ? <AlertTriangle size={16} aria-hidden /> : <Info size={16} aria-hidden />}
            <span>{t.text}</span>
            {t.action && <button className="toast__action" onClick={() => { t.action!.run(); dismissToast(t.id); }}>{t.action.label}</button>}
            <button className="icon-btn icon-btn--sm" onClick={() => dismissToast(t.id)} aria-label="Dismiss"><X size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Page() {
  const { path } = useRoute();
  const [p, id, sub] = path;
  if (p === 'overview') return <Overview />;
  if (p === 'coolers') return <Coolers />;
  if (p === 'issues' && id && sub === 'act') return <ActionWizard issueId={id} />;
  if (p === 'issues' && id) return <IssueReview issueId={id} />;
  if (p === 'issues') return <Issues />;
  if (p === 'requests' && id) return <RequestTracking requestId={id} />;
  if (p === 'requests') return <Requests />;
  if (p === 'field') return <FieldTasks />;
  if (p === 'flows') return <SupportingFlows tab={id ?? 'w1'} />;
  if (p === 'brief') return <Brief />;
  return <Overview />;
}

function breadcrumb(path: string[], role: string): { label: string; href?: string }[] {
  const [p, id, sub] = path;
  if (role === 'manager' && p === 'coolers') return [{ label: 'My coolers' }];
  if (role === 'manager' && p === 'issues' && id && !sub) return [{ label: 'My coolers', href: '#/coolers' }, { label: 'Problem' }];
  switch (p) {
    case 'coolers':
      return [{ label: 'Coolers' }];
    case 'issues':
      if (id && sub === 'act') return [{ label: 'Problems', href: '#/issues' }, { label: id, href: `#/issues/${id}` }, { label: 'What to do next' }];
      if (id) return [{ label: 'Problems', href: '#/issues' }, { label: id }];
      return [{ label: 'Problems' }];
    case 'requests':
      return id ? [{ label: 'Repair jobs', href: '#/requests' }, { label: id }] : [{ label: 'Repair jobs' }];
    case 'field':
      return [{ label: 'Rep visits' }];
    case 'brief':
      return [{ label: 'Submission' }, { label: 'Brief & flow map' }];
    case 'flows':
      return [{ label: 'Supporting flows', href: '#/flows/w1' }, { label: ({ w1: 'W1 · Service desk', w2: 'W2 · Field rep', w4: 'W4 · Desk and manager' } as Record<string, string>)[id ?? 'w1'] ?? (id ?? 'w1').toUpperCase() }];
    default:
      return [{ label: 'Overview' }, { label: 'Today' }];
  }
}
