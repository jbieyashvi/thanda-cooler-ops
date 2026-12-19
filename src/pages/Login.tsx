import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useStore } from '../state/store';
import { navigate } from '../state/router';
import { MANAGERS, NETWORK, ZONES } from '../data/seed';
import type { Role, Zone } from '../data/types';
import { CoolerGlyph } from '../components/CoolerGlyph';

export const SESSION_KEY = 'thanda.session';

export function isSignedIn() {
  try {
    return !!sessionStorage.getItem(SESSION_KEY);
  } catch {
    return false;
  }
}

export function signOut() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage blocked — nothing to clear */
  }
  navigate('login');
}

const emailFor = (role: Role, zone: Zone) =>
  role === 'manager' ? `${MANAGERS[zone].toLowerCase().replace(' ', '.')}@thanda.example` : 'rahul.menon@thanda.example';

const nf = new Intl.NumberFormat('en-IN');

/** Prototype sign-in. Demo credentials are pre-filled; there is no real authentication. */
export function Login({ next }: { next?: string } = {}) {
  const { dispatch } = useStore();
  const [role, setRole] = useState<Role>('manager');
  const [zone, setZone] = useState<Zone>('North');
  const [email, setEmail] = useState(emailFor('manager', 'North'));
  const [password, setPassword] = useState('demo-cooler-2026');
  const [show, setShow] = useState(false);
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const pick = (r: Role, z: Zone = zone) => {
    setRole(r);
    setZone(z);
    setEmail(emailFor(r, z));
    setErr('');
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr('Enter a valid work email.');
    if (password.length < 6) return setErr('Password must be at least 6 characters.');
    setBusy(true);
    dispatch({ type: 'SET_ROLE', role });
    dispatch({ type: 'SET_ZONE', zone: role === 'manager' ? zone : 'All' });
    try {
      sessionStorage.setItem(SESSION_KEY, email);
    } catch {
      /* storage blocked — sign-in still works for this page view */
    }
    window.setTimeout(() => {
      // Deep link: the hash is already the target, so just re-render the route now that a session exists.
      if (next) window.dispatchEvent(new HashChangeEvent('hashchange'));
      else navigate(role === 'manager' ? 'overview' : 'issues');
    }, 350);
  };

  const net = NETWORK[zone];
  const smartPct = Math.round((net.smart / net.total) * 100);

  return (
    <div className="login">
      <section className="login__art" aria-hidden>
        <div className="login__brand">
          <svg viewBox="0 0 32 32" width="30" height="30"><rect width="32" height="32" rx="8" fill="#fff" /><path d="M16 7v18M8.2 11.5l15.6 9M8.2 20.5l15.6-9" stroke="var(--cobalt)" strokeWidth="2.4" strokeLinecap="round" /></svg>
          <span>
            <b>Thanda</b>
            <small>Cooler Operations</small>
          </span>
        </div>

        <div className="login__pitch">
          <h1>Every cooler, honestly accounted for.</h1>
          <p>Live sensor readings where they exist. Verified field checks where they don’t. Never a guess in between.</p>
        </div>

        <div className="login__preview">
          <div className="login__preview-head">
            <span>{zone} zone · monitoring coverage</span>
            <span className="login__live"><i /> Live</span>
          </div>
          <div className="login__models">
            <div className="login__model">
              <CoolerGlyph kind="smart" state="live" size={40} />
              <div>
                <b>{nf.format(net.smart)}</b>
                <span>Smart · live sensor</span>
              </div>
            </div>
            <div className="login__model">
              <CoolerGlyph kind="basic" state="checked" size={40} />
              <div>
                <b>{nf.format(net.basic)}</b>
                <span>Basic · rep-verified</span>
              </div>
            </div>
          </div>
          <div className="login__bar">
            <span style={{ flexGrow: smartPct }} />
            <span style={{ flexGrow: 100 - smartPct }} />
          </div>
          <div className="login__legend">
            <span>{smartPct}% reporting live</span>
            <span>{100 - smartPct}% field-verified</span>
          </div>
        </div>

        <div className="login__fleet">
          <CoolerGlyph kind="basic" state="checked" size={46} />
          <CoolerGlyph kind="smart" state="live" size={60} />
          <CoolerGlyph kind="basic" state="stale" size={46} />
          <CoolerGlyph kind="smart" state="offline" size={52} />
          <CoolerGlyph kind="basic" state="checked" size={42} />
        </div>
      </section>

      <main className="login__panel">
        <form className="login__form" onSubmit={submit} noValidate>
          <div className="login__mobile-brand" aria-hidden>
            <svg viewBox="0 0 32 32" width="28" height="28"><rect width="32" height="32" rx="8" fill="var(--cobalt)" /><path d="M16 7v18M8.2 11.5l15.6 9M8.2 20.5l15.6-9" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></svg>
            <b>Thanda</b>
          </div>
          <h2>Sign in</h2>
          <p className="login__sub">Welcome back. Your demo account is ready below.</p>

          <div className="login__roles" role="radiogroup" aria-label="Sign in as">
            {(['manager', 'desk'] as const).map((r) => (
              <button
                type="button"
                key={r}
                role="radio"
                aria-checked={role === r}
                className={`login__role ${role === r ? 'is-on' : ''}`}
                onClick={() => pick(r)}
              >
                <span className="login__avatar">{r === 'manager' ? MANAGERS[zone].split(' ').map((p) => p[0]).join('') : 'RM'}</span>
                <span>
                  <b>{r === 'manager' ? 'Zonal manager' : 'Service desk'}</b>
                  <small>{r === 'manager' ? MANAGERS[zone] : 'Rahul Menon'}</small>
                </span>
              </button>
            ))}
          </div>

          {role === 'manager' && (
            <label className="login__field">
              <span className="login__label">Zone</span>
              <select className="login__input login__select" value={zone} onChange={(e) => pick('manager', e.target.value as Zone)}>
                {ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z} zone · {MANAGERS[z]}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="login__field">
            <span className="login__label">Work email</span>
            <span className="login__control">
              <Mail size={16} aria-hidden />
              <input className="login__input" type="email" autoComplete="username" value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} />
            </span>
          </label>

          <label className="login__field">
            <span className="login__label">
              Password
              <a className="login__forgot" href="#/login" onClick={(e) => e.preventDefault()} title="Not available in the prototype">Forgot?</a>
            </span>
            <span className="login__control">
              <Lock size={16} aria-hidden />
              <input className="login__input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setErr(''); }} />
              <button type="button" className="login__eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>

          <label className="login__keep">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            Keep me signed in on this device
          </label>

          {err && <p className="login__err" role="alert">{err}</p>}

          <button className="login__submit" type="submit" disabled={busy}>
            {busy ? 'Signing in…' : <>Sign in <ArrowRight size={16} aria-hidden /></>}
          </button>

          <p className="login__note">Prototype · demo credentials are pre-filled. No real authentication.</p>
        </form>
      </main>
    </div>
  );
}
