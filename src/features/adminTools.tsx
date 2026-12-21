import { ArrowDown, ArrowUp, CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { ResetButton } from '../app/Layout';
import { useStore } from '../app/store';
import {
  Badge,
  MapPlaceholder,
  Empty,
  ErrorBox,
  Field,
  fieldProps,
  Page,
  Panel,
  submit,
  useAction,
} from '../components/ui';
import {
  activeTask,
  areas,
  categories,
  formatDate,
  formatTime,
  isDate,
  issueStatus,
  localDate,
  reportIssue,
  routeStops,
  scenarioDefault,
  streetLabel,
  streetOf,
  type Area,
  type Scenario,
} from '../domain/model';
import { saveRoute, updateSettings } from '../services/mock';
import css from './features.module.css';

export function AdminRoutes() {
  const { db } = useStore();
  const [date, setDate] = useState(localDate(db.clock));
  const [teamId, setTeam] = useState(db.crews[0]?.id ?? '');
  const [vehicle, setVehicle] = useState('');
  const vehicles = db.vehicles.filter((item) => item.teamId === teamId);
  const vehicleId = vehicle || vehicles[0]?.id || '';
  return (
    <Page
      eyebrow="Supervisor workspace"
      title="Sample routes"
      description="Adjust the order of pending stops for a crew and vehicle."
    >
      <div className="stack">
        <Panel title="Select a route">
          <div className={css.searchGrid}>
            <Field id="planDate" label="Route date">
              <input
                type="date"
                id="planDate"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
            <Field id="planTeam" label="Crew">
              <select
                id="planTeam"
                value={teamId}
                onChange={(e) => {
                  setTeam(e.target.value);
                  setVehicle('');
                }}
              >
                {db.crews.map((crew) => (
                  <option key={crew.id} value={crew.id}>
                    {crew.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="planVehicle" label="Vehicle">
              <select
                id="planVehicle"
                value={vehicleId}
                onChange={(e) => setVehicle(e.target.value)}
              >
                {vehicles.length ? (
                  vehicles.map((vehicle) => (
                    <option key={vehicle.id}>{vehicle.id}</option>
                  ))
                ) : (
                  <option value="">No vehicles</option>
                )}
              </select>
            </Field>
          </div>
        </Panel>
        <RouteEditor
          key={[date, teamId, vehicleId].join(':')}
          date={date}
          teamId={teamId}
          vehicleId={vehicleId}
        />
      </div>
    </Page>
  );
}
function RouteEditor({
  date,
  teamId,
  vehicleId,
}: {
  date: string;
  teamId: string;
  vehicleId: string;
}) {
  const store = useStore();
  const action = useAction();
  const [draft, setDraft] = useState<string[]>();
  const [selected, setSelected] = useState('');
  const tasks = routeStops(store.db, date, teamId, vehicleId).filter(
    activeTask,
  );
  const merged = draft
    ? [
        ...draft.filter((id) => tasks.some((task) => task.id === id)),
        ...tasks
          .filter((task) => !draft.includes(task.id))
          .map((task) => task.id),
      ]
    : tasks.map((task) => task.id);
  const ordered = merged.map((id) => tasks.find((task) => task.id === id)!);
  const current = ordered.find((task) => task.id === selected) ?? ordered[0];
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (
      !ordered[target] ||
      ordered[index].state !== 'Assigned' ||
      ordered[target].state !== 'Assigned'
    )
      return;
    const next = [...merged];
    [next[index], next[target]] = [next[target], next[index]];
    setDraft(next);
  };
  return (
    <div className="detailGrid">
      <Panel title="Sample route">
        {ordered.length ? (
          <MapPlaceholder />
        ) : (
          <Empty
            title="No eligible stops"
            text="Select another date, crew or vehicle to view assigned stops."
          />
        )}
      </Panel>
      <Panel
        title="Stop order"
        caption="Stops in progress keep their current position."
      >
        <div className="stack">
          {ordered.length ? (
            <ol className={css.optionList} aria-label="Sample route order">
              {ordered.map((task, index) => (
                <li className={css.routeRow} key={task.id}>
                  <button
                    type="button"
                    className="subtle"
                    aria-pressed={current?.id === task.id}
                    onClick={() => setSelected(task.id)}
                  >
                    <span className={css.routeNumber}>{index + 1}</span>
                    {streetLabel(task.streetId)} · {task.id}
                  </button>
                  <Badge value={task.state} />
                  <div className="actions">
                    <button
                      className="iconButton"
                      aria-label={'Move ' + task.id + ' up'}
                      title="Move stop up"
                      type="button"
                      disabled={
                        task.state !== 'Assigned' ||
                        ordered[index - 1]?.state !== 'Assigned' ||
                        action.busy
                      }
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={19} />
                    </button>
                    <button
                      className="iconButton"
                      aria-label={'Move ' + task.id + ' down'}
                      title="Move stop down"
                      type="button"
                      disabled={
                        task.state !== 'Assigned' ||
                        ordered[index + 1]?.state !== 'Assigned' ||
                        action.busy
                      }
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={19} />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">Assigned and in-progress stops appear here.</p>
          )}
          <ErrorBox message={action.error} />
          {ordered.length > 0 && (
            <div className="actions">
              <button
                className="primary"
                disabled={!draft || action.busy}
                onClick={() =>
                  action.run(
                    () =>
                      store.write(saveRoute(date, teamId, vehicleId, merged)),
                    () => setDraft(undefined),
                    'Sample route saved.',
                  )
                }
              >
                {action.busy ? 'Saving…' : 'Save stop order'}
              </button>
              {draft && (
                <button
                  className="secondary"
                  onClick={() => setDraft(undefined)}
                >
                  Discard order changes
                </button>
              )}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
export function Analytics() {
  const { db } = useStore();
  const [area, setArea] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const error =
    from && to && from > to
      ? 'End date must be on or after the start date.'
      : '';
  const inRange = (date: string) =>
    (!from || (isDate(from) && date >= from)) &&
    (!to || (isDate(to) && date <= to));
  const reports = db.reports.filter(
    (report) =>
      (!area || reportIssue(db, report).area === area) &&
      inRange(localDate(report.created)),
  );
  const reportIssues = new Set(reports.map((report) => report.issueId));
  const open = db.issues.filter(
    (issue) =>
      reportIssues.has(issue.id) &&
      !issue.retired &&
      issueStatus(db, issue) !== 'Resolved',
  ).length;
  const resolved = reports.filter(
    (report) => issueStatus(db, reportIssue(db, report)) === 'Resolved',
  ).length;
  const visits = db.visits.filter(
    (visit) =>
      visit.log?.outcome === 'Completed' &&
      (!area || streetOf(visit.streetId)?.area === area) &&
      inRange(visit.date),
  ).length;
  const buckets = categories.map((category) => ({
    category,
    count: reports.filter(
      (report) => reportIssue(db, report).category === category,
    ).length,
  }));
  const maximum = Math.max(1, ...buckets.map((bucket) => bucket.count));
  return (
    <Page
      eyebrow="Supervisor workspace"
      title="Service analytics"
      description="See report, issue and collection totals from the shared demo records."
    >
      <div className="stack">
        <Panel title="Filters">
          <div className={css.searchGrid}>
            <Field id="analyticsArea" label="Service area">
              <select
                id="analyticsArea"
                value={area}
                onChange={(e) => setArea(e.target.value)}
              >
                <option value="">All areas</option>
                {areas.map((area) => (
                  <option key={area}>{area}</option>
                ))}
              </select>
            </Field>
            <Field id="analyticsFrom" label="Start date">
              <input
                type="date"
                id="analyticsFrom"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field id="analyticsTo" label="End date" error={error}>
              <input
                type="date"
                {...fieldProps('analyticsTo', error)}
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
            <button
              className="secondary"
              onClick={() => {
                setArea('');
                setFrom('');
                setTo('');
              }}
            >
              Clear filters
            </button>
          </div>
        </Panel>
        {error ? (
          <p className="notice">Adjust the dates to view results.</p>
        ) : (
          <>
            <div className="grid3">
              {[
                ['Open issues', open, 'Distinct issues'],
                ['Resolved reports', resolved, 'Individual reports'],
                ['Recorded visits', visits, 'Completed visits'],
              ].map(([label, value, unit]) => (
                <div className={css.kpi} key={label}>
                  <span className={css.kpiLabel}>{label}</span>
                  <strong>{value}</strong>
                  <small>{unit}</small>
                </div>
              ))}
            </div>
            <Panel
              title="Complaints by category"
              caption="Unit: individual reports · Grouped by reviewed category"
            >
              <div className={css.chartRows}>
                {buckets.map((bucket) => (
                  <div key={bucket.category} className="stackTight">
                    <div className={css.splitActions}>
                      <strong>{bucket.category}</strong>
                      <span>
                        {bucket.count}{' '}
                        {bucket.count === 1 ? 'report' : 'reports'}
                      </span>
                    </div>
                    <div className={css.chartTrack} aria-hidden="true">
                      <div
                        className={css.chartBar}
                        style={{ width: (bucket.count / maximum) * 100 + '%' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          </>
        )}
      </div>
    </Page>
  );
}
const flags = [
  [
    'fail',
    'Fail the next write once',
    'The next form save shows a retry message.',
  ],
  ['slow', 'Slow demo loads', 'Show a short loader when opening a screen.'],
  [
    'noVehicle',
    'No available vehicles',
    'Assignment shows the unavailable vehicle scenario.',
  ],
  [
    'noLocation',
    'Demo location unavailable',
    'The report form keeps manual street selection available.',
  ],
] as const;
export function SettingsPage() {
  const store = useStore();
  const { db } = store;
  const action = useAction();
  const [name, setName] = useState(db.settings.name);
  const [area, setArea] = useState(db.settings.area);
  const scenarioAction = useAction();
  const [pendingFlags, setPendingFlags] = useState<Partial<Scenario>>({});
  const changeScenario = (patch: Partial<Scenario>, message: string) => {
    setPendingFlags(patch);
    void scenarioAction
      .run(() => store.scenario(patch), undefined, message)
      .finally(() => setPendingFlags({}));
  };
  return (
    <Page
      eyebrow="Supervisor workspace"
      title="Settings"
      description="Manage the demo’s name, defaults and testing scenarios."
    >
      <div className="grid2">
        <div className="stack">
          <Panel title="App settings">
            <form
              className="stack"
              noValidate
              onSubmit={submit(() =>
                action.run(
                  () => store.write(updateSettings(name, area)),
                  undefined,
                  'App settings saved.',
                ),
              )}
            >
              <Field
                id="appName"
                label="Working app name"
                error={action.fields.appName}
              >
                <input
                  {...fieldProps('appName', action.fields.appName)}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field
                id="area"
                label="Default area for new citizens"
                error={action.fields.area}
              >
                <select
                  {...fieldProps('area', action.fields.area)}
                  value={area}
                  onChange={(e) => setArea(e.target.value as Area)}
                >
                  {areas.map((area) => (
                    <option key={area}>{area}</option>
                  ))}
                </select>
              </Field>
              <ErrorBox message={action.error} />
              <div>
                <button className="primary" disabled={action.busy}>
                  {action.busy ? 'Saving…' : 'Save settings'}
                </button>
              </div>
            </form>
          </Panel>
          <Panel title="Demo clock">
            <div className="stack">
              <div className="actions">
                <span className="iconBox">
                  <CalendarDays size={23} />
                </span>
                <div>
                  <strong>
                    {formatDate(db.clock)} · {formatTime(db.clock)}
                  </strong>
                  <p className="muted small">
                    Asia/Kolkata · Advances one minute with recorded changes.
                  </p>
                </div>
              </div>
              <div className="actions">
                <button
                  className="secondary"
                  onClick={() => {
                    store.advanceClock(60);
                    store.announce('Demo clock advanced one hour.');
                  }}
                >
                  Advance one hour
                </button>
                <button
                  className="secondary"
                  onClick={() => {
                    store.advanceClock(1440);
                    store.announce('Demo clock advanced one day.');
                  }}
                >
                  Advance one day
                </button>
              </div>
            </div>
          </Panel>
        </div>
        <Panel
          title="Demo scenario controls"
          caption="Use these switches to exercise loading, recovery and fallback states."
        >
          <div className="stack">
            {flags.map(([key, label, detail]) => (
              <div key={key}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={pendingFlags[key] ?? db.scenario[key]}
                    disabled={scenarioAction.busy}
                    onChange={(e) =>
                      changeScenario(
                        { [key]: e.target.checked },
                        'Demo scenario updated.',
                      )
                    }
                  />
                  {label}
                </label>
                <small>{detail}</small>
              </div>
            ))}
            <ErrorBox message={scenarioAction.error} />
            <div className="actions">
              <button
                className="secondary"
                disabled={scenarioAction.busy}
                onClick={() =>
                  changeScenario(scenarioDefault, 'Default scenario restored.')
                }
              >
                Restore default scenario
              </button>
              <ResetButton />
            </div>
          </div>
        </Panel>
      </div>
    </Page>
  );
}
