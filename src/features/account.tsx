import {
  ArrowRight,
  Bell,
  CalendarDays,
  CircleCheck,
  ClipboardList,
  House,
  MapPin,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Brand,
  ResetButton,
  SafeReturn,
  SwitchButton,
  home,
  roleName,
} from '../app/Layout';
import { useStore } from '../app/store';
import {
  Back,
  Badge,
  Empty,
  ErrorBox,
  Field,
  fieldProps,
  FilterTabs,
  Page,
  Panel,
  submit,
  useAction,
} from '../components/ui';
import {
  areas,
  formatDate,
  formatTime,
  roles,
  teamLabel,
  type Area,
  type Role,
} from '../domain/model';
import { readAlerts, register, updateProfile } from '../services/mock';
import css from './features.module.css';

const roleOptions = [
  {
    role: 'citizen',
    icon: House,
    description: 'Check your pickup, report an issue and follow its progress.',
  },
  {
    role: 'employee',
    icon: Truck,
    description: 'See your crew’s stops and record the outcome of each job.',
  },
  {
    role: 'admin',
    icon: ShieldCheck,
    description:
      'Review complaints, assign crews and manage service schedules.',
  },
] as const;
export function Selector() {
  const { db, person } = useStore();
  return (
    <div className="stack">
      <section className={css.landing}>
        <div className={css.landingCopy}>
          <p className="eyebrow">Waste collection service</p>
          <h1>{db.settings.name}</h1>
          <p>
            See when waste will be collected, report a missed pickup and follow
            the work through to completion.
          </p>
          {person && (
            <Link className="secondary" to={home(person.role)}>
              Continue as {person.name}
              <ArrowRight size={17} />
            </Link>
          )}
        </div>
        <div className={css.heroPreview}>
          <div>
            <span className="iconBox">
              <CalendarDays size={23} />
            </span>
            <span>
              <strong>Collection schedule</strong>
              <small>See the next service window</small>
            </span>
          </div>
          <div>
            <span className="iconBox">
              <ClipboardList size={23} />
            </span>
            <span>
              <strong>Report tracking</strong>
              <small>Follow an issue from your receipt</small>
            </span>
          </div>
          <div>
            <span className="iconBox">
              <CircleCheck size={23} />
            </span>
            <span>
              <strong>Collection outcome</strong>
              <small>See when the work is complete</small>
            </span>
          </div>
        </div>
      </section>
      <div className={css.sectionTitle}>
        <div>
          <h2>Choose a demo role</h2>
          <p className="muted">
            Each role works with the same fictional service records.
          </p>
        </div>
        <ResetButton />
      </div>
      <div className="grid3">
        {roleOptions.map(({ role, icon: Icon, description }) => (
          <Link key={role} to={'/login/' + role} className={css.roleCard}>
            <span className="iconBox">
              <Icon size={23} aria-hidden="true" />
            </span>
            <h3>{roleName[role]}</h3>
            <p>{description}</p>
            <span className={css.cardLink}>
              Open {roleName[role]} demo{' '}
              <ArrowRight size={17} aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
      <p className={css.footerNote}>
        <MapPin size={17} aria-hidden="true" />
        Fictional service areas in Coimbatore
      </p>
    </div>
  );
}
export function Login() {
  const { role } = useParams();
  const store = useStore();
  const navigate = useNavigate();
  if (!roles.includes(role as Role)) return <SafeReturn missing />;
  const selected = role as Role;
  return (
    <div className="narrow">
      <Back to="/">All roles</Back>
      <Page
        eyebrow="Demo sign-in"
        title={roleName[selected] + ' sign-in'}
        description="Choose a fictional account to open its workspace."
      >
        <Panel title="Sample accounts">
          <div className="stack">
            {store.db.people
              .filter((person) => person.role === selected)
              .map((person) => (
                <div key={person.id} className={css.accountRow}>
                  <span className="iconBox">{person.name[0]}</span>
                  <div>
                    <strong>{person.name}</strong>
                    <p className="muted small">
                      {person.teamId
                        ? teamLabel(store.db, person.teamId)
                        : person.area + ' area'}{' '}
                      · {person.id}
                    </p>
                  </div>
                  <button
                    className="primary"
                    onClick={() => {
                      store.session(person.id);
                      navigate(home(selected), { replace: true });
                    }}
                  >
                    Continue as {person.name}
                  </button>
                </div>
              ))}
          </div>
        </Panel>
        {selected === 'citizen' && (
          <p className={css.spaced}>
            <Link className="secondary" to="/register">
              Create a fictional citizen
            </Link>
          </p>
        )}
      </Page>
    </div>
  );
}
export function Register() {
  const store = useStore();
  const navigate = useNavigate();
  const action = useAction();
  const [name, setName] = useState('');
  const [area, setArea] = useState<Area>(store.db.settings.area);
  return (
    <div className="narrow">
      <Back to="/login/citizen">Citizen sign-in</Back>
      <Page
        eyebrow="Demo account"
        title="Create a fictional citizen"
        description="Choose a display name and service area."
      >
        <Panel>
          <form
            noValidate
            className="stack"
            onSubmit={submit(() =>
              action.run(
                () => store.write(register(name, area)),
                () => navigate('/citizen', { replace: true }),
                'Citizen account created.',
              ),
            )}
          >
            <Field
              id="displayName"
              label="Fictional display name"
              error={action.fields.displayName}
              hint="2–40 characters"
            >
              <input
                {...fieldProps('displayName', action.fields.displayName, true)}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field id="area" label="Service area" error={action.fields.area}>
              <select
                {...fieldProps('area', action.fields.area)}
                value={area}
                onChange={(e) => setArea(e.target.value as Area)}
              >
                {areas.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </Field>
            <ErrorBox message={action.error} />
            <div>
              <button className="primary" disabled={action.busy}>
                {action.busy ? 'Creating…' : 'Create demo account'}
              </button>
            </div>
          </form>
        </Panel>
      </Page>
    </div>
  );
}
export function Inbox() {
  const store = useStore();
  const action = useAction();
  const navigate = useNavigate();
  const [view, setView] = useState<'All' | 'Unread'>('All');
  const alerts = store.db.alerts
    .filter((alert) => alert.recipientId === store.person?.id)
    .sort((a, b) => b.at.localeCompare(a.at));
  const unread = alerts.filter((alert) => !alert.read).length;
  const shown =
    view === 'Unread' ? alerts.filter((alert) => !alert.read) : alerts;
  return (
    <Page
      eyebrow="Your account"
      title="Inbox"
      description={unread + ' unread updates'}
      action={
        <button
          className="secondary"
          type="button"
          disabled={!unread || action.busy}
          onClick={() =>
            action.run(
              () => store.write(readAlerts()),
              undefined,
              'All updates marked as read.',
            )
          }
        >
          Mark all read
        </button>
      }
    >
      <Panel>
        <div className="stack">
          <FilterTabs
            label="Inbox filter"
            values={['All', 'Unread']}
            value={view}
            onChange={setView}
          />
          <ErrorBox message={action.error} />
          {shown.length ? (
            <div>
              {shown.map((alert) => (
                <div className={css.accountRow} key={alert.id}>
                  <span className="iconBox">
                    <Bell size={20} />
                  </span>
                  <div>
                    <strong>{alert.message}</strong>
                    <p className="muted small">
                      {formatDate(alert.at)} · {formatTime(alert.at)}
                    </p>
                    {!alert.read && <Badge value="Unread" />}
                  </div>
                  <button
                    className="secondary"
                    disabled={action.busy}
                    onClick={() =>
                      alert.read
                        ? navigate(alert.to)
                        : action.run(
                            () => store.write(readAlerts(alert.id)),
                            () => navigate(alert.to),
                          )
                    }
                  >
                    Open update
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              title={view === 'Unread' ? 'You’re caught up' : 'No updates yet'}
              text={
                view === 'Unread'
                  ? 'There are no unread updates.'
                  : 'Updates for this demo account will appear here.'
              }
              action={
                view === 'Unread' ? (
                  <button className="secondary" onClick={() => setView('All')}>
                    Show all
                  </button>
                ) : undefined
              }
            />
          )}
        </div>
      </Panel>
    </Page>
  );
}
export function Profile() {
  const store = useStore();
  const person = store.person!;
  const navigate = useNavigate();
  const action = useAction();
  const [name, setName] = useState(person.name);
  const [alerts, setAlerts] = useState(person.alerts);
  return (
    <div className="narrow">
      <Page
        eyebrow="Your account"
        title="Profile"
        description="Manage your display name and in-app alerts."
      >
        <div className="stack">
          <Panel title={person.name}>
            <div className="stack">
              <dl className="meta">
                <div>
                  <dt>Role</dt>
                  <dd>{roleName[person.role]}</dd>
                </div>
                <div>
                  <dt>Service area</dt>
                  <dd>{person.area}</dd>
                </div>
                {person.teamId && (
                  <div>
                    <dt>Crew</dt>
                    <dd>{teamLabel(store.db, person.teamId)}</dd>
                  </div>
                )}
              </dl>
              <form
                noValidate
                className="stack"
                onSubmit={submit(() =>
                  action.run(
                    () => store.write(updateProfile(name, alerts)),
                    undefined,
                    'Profile saved.',
                  ),
                )}
              >
                <Field
                  id="displayName"
                  label="Display name"
                  error={action.fields.displayName}
                >
                  <input
                    {...fieldProps('displayName', action.fields.displayName)}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={alerts}
                    onChange={(e) => setAlerts(e.target.checked)}
                  />
                  Receive in-app alerts
                </label>
                <ErrorBox message={action.error} />
                <div>
                  <button className="primary" disabled={action.busy}>
                    {action.busy ? 'Saving…' : 'Save profile'}
                  </button>
                </div>
              </form>
            </div>
          </Panel>
          <Panel title="Demo session">
            <div className="actions">
              <button
                className="secondary"
                onClick={() => {
                  store.session(null);
                  navigate('/');
                }}
              >
                Sign out
              </button>
              <SwitchButton />
              <ResetButton />
            </div>
          </Panel>
        </div>
      </Page>
    </div>
  );
}
export function RenderFailure() {
  return (
    <main className={css.failure}>
      <Brand />
      <h1>We couldn’t show this page</h1>
      <p>Reload to retry or return to the demo selector.</p>
      <a href="/" className="primary">
        Return to demo
      </a>
    </main>
  );
}
