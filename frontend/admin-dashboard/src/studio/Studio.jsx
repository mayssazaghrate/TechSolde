import { useEffect, useState, useRef, useCallback } from 'react';
import { BrowserRouter, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  ChevronRight,
  CircleAlert,
  LockKeyhole,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Sun,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { api, load, logout, sections, name } from './data';
import Dashboard from './Dashboard';
import Records from './Records';
import Editor from './Editor';
import '@fontsource-variable/manrope';
import '@fontsource-variable/newsreader';
import './studio.css';

function Brand() {
  return (
    <div className="brand">
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <path fill="currentColor" d="M1 6h34l-5 7H21L10 32V13H1z" />
        <path fill="currentColor" d="M17 32l9-15h8l-9 15z" />
      </svg>
      Tech<span>Solde</span>
    </div>
  );
}
function Login({ enter, toggle }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token, user } = await api('auth/login', 'POST', Object.fromEntries(new FormData(e.target)));
      if (user.roleId !== 1) throw new Error('Accès réservé aux administrateurs.');
      sessionStorage.setItem('studioToken', token);
      enter(true);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <div className="welcome">
      <div className="poster">
        <Brand />
        <svg className="engraving" viewBox="0 0 700 780" aria-hidden="true">
          <defs>
            <linearGradient id="foil" x2="1" y2=".8">
              <stop stopColor="#896436" />
              <stop offset=".43" stopColor="#ffedae" />
              <stop offset="1" stopColor="#ae7f49" />
            </linearGradient>
          </defs>
          {Array.from({ length: 88 }, (_, n) => (
            <ellipse
              key={n}
              cx="425"
              cy="335"
              rx={185 + n * 0.7}
              ry={56 + n * 0.96}
              transform={'rotate(' + (n * 2.35 - 30) + ' 368 347)'}
              fill="none"
              stroke="url(#foil)"
              strokeWidth=".95"
            />
          ))}
        </svg>
        <div className="poster-foot">
          <small>TECHSOLDE &nbsp; / &nbsp; ESPACE DE GESTION</small>
          <h1>
            Votre boutique,
            <br />
            en perspective.
          </h1>
        </div>
      </div>
      <div className="access">
        <div className="floating">{toggle}</div>
        <form onSubmit={submit}>
          <small>
            <LockKeyhole size={14} /> CONSOLE PRIVÉE
          </small>
          <h1>Bienvenue</h1>
          <p>Connectez-vous pour gérer votre boutique.</p>
          <label>
            Adresse e-mail
            <input required autoComplete="username" type="email" name="email" placeholder="nom@entreprise.tn" />
          </label>
          <label>
            Mot de passe
            <div className="secret">
              <input
                required
                autoComplete="current-password"
                type={show ? 'text' : 'password'}
                name="password"
                placeholder="Votre mot de passe"
              />
              <button type="button" aria-label="Afficher ou masquer" onClick={() => setShow(!show)}>
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="btn primary" disabled={busy}>
            {busy ? 'Connexion…' : 'Se connecter'}
            <ArrowRight />
          </button>
          {import.meta.env.VITE_STUDIO === 'true' && (
            <button
              className="demo"
              type="button"
              onClick={(e) => {
                const f = e.target.form;
                f.email.value = 'admin@techsolde.test';
                f.password.value = 'TechSolde2026!';
              }}
            >
              Remplir les identifiants de démonstration
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
function Shell({ toggle }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const page = pathname.slice(1) || 'dashboard';
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(null),
    [open, setOpen] = useState(false),
    [query, setQuery] = useState('');
  const input = useRef();
  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      setData(await load());
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);
  useEffect(() => {
    setOpen(false);
    setQuery('');
    setModal(null);
    window.scrollTo(0, 0);
  }, [pathname, search]);
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape') {
        setQuery('');
        setOpen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        input.current.focus();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const show = (kind, row, resource = page) => setModal({ kind, row, resource });
  const alerts = data?.alerts.filter((a) => a.isOpen).length;
  const results = Object.keys(sections)
    .flatMap((key) => {
      const path = '/' + key;
      const matches = (data?.[key] || []).filter((r) => name(r).toLowerCase().includes(query.toLowerCase()));
      return [
        ...(sections[key][0].toLowerCase().includes(query.toLowerCase()) ? [{ path }] : []),
        ...matches.slice(0, 3).map((r) => ({ path, key, row: r })),
      ];
    })
    .slice(0, 7);
  function choose(result) {
    if (!result) return;
    setQuery('');
    if (result.row) show('view', result.row, result.key);
    else navigate(result.path);
  }
  const props = { data, show, refresh, page, go: navigate };
  return (
    <div className="studio">
      {open && <button className="veil" aria-label="Fermer le menu" onClick={() => setOpen(false)} />}
      <aside className={open ? 'visible' : ''}>
        <Brand />
        <button aria-label="Fermer" className="mobile" onClick={() => setOpen(false)}>
          <X />
        </button>
        <nav>
          {Object.entries(sections).map(([key, [title, Icon, group]]) => (
            <div key={key}>
              {group && <small>{group}</small>}
              <NavLink to={'/' + key} className={page === key ? 'selected' : ''} onClick={() => setOpen(false)}>
                <Icon />
                {title}
                {key === 'alerts' && !!alerts && <b>{alerts}</b>}
              </NavLink>
            </div>
          ))}
        </nav>
        <div className="identity">
          <span className="avatar">AT</span>
          <span>
            {data?.me.name || 'TechSolde'}
            <em>Administrateur</em>
          </span>
          <button aria-label="Déconnexion" title="Déconnexion" onClick={logout}>
            <LogOut />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button aria-label="Menu" className="mobile" onClick={() => setOpen(true)}>
            <Menu />
          </button>
          <div className="crumb">
            Espace admin <ChevronRight />
            {sections[page]?.[0]}
          </div>
          <div className="global">
            <Search />
            <input
              placeholder="Rechercher…"
              aria-label="Recherche globale"
              ref={input}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && choose(results[0])}
              onBlur={() => setTimeout(() => setQuery(''), 180)}
            />
            <kbd>Ctrl K</kbd>
            {query && (
              <div className="results">
                {results.map((r, i) => (
                  <button key={i} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(r)}>
                    {sections[r.path.slice(1)][0]} {r.row && ' · ' + name(r.row)}
                  </button>
                ))}
                {!results.length && 'Aucun résultat'}
              </div>
            )}
          </div>
          <button className="icon" onClick={refresh} aria-label="Actualiser">
            <RefreshCw className={busy ? 'spin' : ''} />
          </button>
          {toggle}
          <button aria-label="Alertes ouvertes" className="icon" onClick={() => navigate('/alerts?filter=open')}>
            <Bell />
            {!!alerts && <i />}
          </button>
        </header>
        <div key={pathname + search} className="content">
          {error && (
            <p role="alert">
              <CircleAlert /> {error} <button onClick={refresh}>Réessayer</button>
            </p>
          )}
          {data ? (
            page === 'dashboard' || !sections[page] ? (
              <Dashboard {...props} />
            ) : (
              <Records {...props} />
            )
          ) : (
            !error && <div className="loading">Chargement des données…</div>
          )}
        </div>
      </main>
      {modal && (
        <Editor
          key={modal.kind + modal.resource}
          {...modal}
          data={data}
          close={() => setModal(null)}
          show={show}
          done={async (message) => {
            setModal(null);
            toast.success(message);
            await refresh();
          }}
        />
      )}
    </div>
  );
}
export default function Studio() {
  const [connected, enter] = useState(!!sessionStorage.getItem('studioToken'));
  const [dark, setDark] = useState(localStorage.studioTheme === 'dark');
  const toggle = (
    <button
      className="icon"
      aria-label={dark ? 'Mode clair' : 'Mode sombre'}
      onClick={() => {
        localStorage.studioTheme = dark ? 'light' : 'dark';
        setDark(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
  return (
    <div data-mode={dark ? 'dark' : 'light'}>
      <BrowserRouter>
        {connected ? <Shell toggle={toggle} /> : <Login enter={enter} toggle={toggle} />}
      </BrowserRouter>
      <Toaster richColors theme={dark ? 'dark' : 'light'} />
    </div>
  );
}
