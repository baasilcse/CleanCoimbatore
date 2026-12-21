import { CalendarClock, Compass, Truck, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../app/store';
import {
  AddButton,
  Badge,
  Dialog,
  Empty,
  ErrorBox,
  Field,
  fieldProps,
  FilterTabs,
  Page,
  Panel,
  PhotoView,
  ScheduleCard,
  submit,
  useAction,
} from '../components/ui';
import {
  areas,
  availableVehicles,
  formatDate,
  localDate,
  needsAttention,
  streetLabel,
  streetOf,
  streets,
  teamLabel,
  visitState,
  windowLabel,
  type Area,
  type Persona,
  type Task,
  type Vehicle,
  type Visit,
} from '../domain/model';
import {
  reassignWork,
  saveEmployee,
  saveVehicle,
  saveVisit,
  verifyVisit,
  type VisitInput,
} from '../services/mock';
import css from './features.module.css';

type Kind = 'employees' | 'vehicles';
export function Resources({ kind }: { kind: Kind }) {
  const { db } = useStore();
  const people = kind === 'employees';
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const [editor, setEditor] = useState<Persona | Vehicle | null>();
  const records = people
    ? db.people.filter((person) => person.role === 'employee')
    : db.vehicles;
  const result = records.filter((item) =>
    (
      ('name' in item ? item.name : item.id) +
      ' ' +
      teamLabel(db, item.teamId ?? '')
    )
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const current = records.find((item) => item.id === selected);
  const noun = people ? 'employee' : 'vehicle';
  const title = people ? 'Employees' : 'Vehicles';
  const Icon = people ? UsersRound : Truck;
  return (
    <Page
      eyebrow="Supervisor workspace"
      title={title}
      description={
        people
          ? 'Manage fictional crew members and availability.'
          : 'Manage vehicle capacity, crew and availability.'
      }
      action={<AddButton onClick={() => setEditor(null)}>Add {noun}</AddButton>}
    >
      <div className="detailGrid">
        <Panel title={title + ' directory'}>
          <div className="stack">
            <Field
              id="resourceSearch"
              label={
                people ? 'Search by name or team' : 'Search by vehicle or team'
              }
            >
              <input
                id="resourceSearch"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </Field>
            {result.length ? (
              <ul className={css.optionList}>
                {result.map((item) => (
                  <li key={item.id}>
                    <button
                      className="secondary"
                      type="button"
                      aria-pressed={selected === item.id}
                      onClick={() => setSelected(item.id)}
                    >
                      <span>
                        {'name' in item ? item.name : item.id} ·{' '}
                        {teamLabel(db, item.teamId ?? '')}
                      </span>
                      <Badge
                        value={item.available ? 'Available' : 'Unavailable'}
                      />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                title={'No matching ' + title.toLowerCase()}
                text="Clear the search or add a record."
                action={
                  <button className="secondary" onClick={() => setQuery('')}>
                    Clear search
                  </button>
                }
              />
            )}
          </div>
        </Panel>
        <Panel
          title={
            current
              ? 'name' in current
                ? current.name
                : current.id
              : 'Record details'
          }
        >
          {current ? (
            <div className="stack">
              <dl className="meta">
                <div>
                  <dt>ID</dt>
                  <dd>{current.id}</dd>
                </div>
                <div>
                  <dt>Crew</dt>
                  <dd>{teamLabel(db, current.teamId ?? '')}</dd>
                </div>
                {'capacity' in current ? (
                  <div>
                    <dt>Capacity</dt>
                    <dd>{current.capacity} kg</dd>
                  </div>
                ) : (
                  <div>
                    <dt>Service area</dt>
                    <dd>{current.area}</dd>
                  </div>
                )}
                <div>
                  <dt>Availability</dt>
                  <dd>{current.available ? 'Available' : 'Unavailable'}</dd>
                </div>
              </dl>
              <div>
                <button
                  className="secondary"
                  onClick={() => setEditor(current)}
                >
                  Edit {noun}
                </button>
              </div>
            </div>
          ) : (
            <div className="actions">
              <span className="iconBox">
                <Icon size={21} />
              </span>
              <p>Select a record to inspect or edit it.</p>
            </div>
          )}
        </Panel>
      </div>
      {editor !== undefined && (
        <ResourceEditor
          kind={kind}
          current={editor ?? undefined}
          close={() => setEditor(undefined)}
          saved={(id) => {
            setSelected(id);
            setEditor(undefined);
          }}
        />
      )}
    </Page>
  );
}
function ResourceEditor({
  kind,
  current,
  close,
  saved,
}: {
  kind: Kind;
  current?: Persona | Vehicle;
  close: () => void;
  saved: (id: string) => void;
}) {
  const store = useStore();
  const { db } = store;
  const action = useAction();
  const people = kind === 'employees';
  const [name, setName] = useState(
    current ? ('name' in current ? current.name : current.id) : '',
  );
  const [capacity, setCapacity] = useState(
    current && 'capacity' in current ? String(current.capacity) : '',
  );
  const [area, setArea] = useState<Area>(
    current && 'area' in current ? current.area : 'North',
  );
  const [team, setTeam] = useState(current?.teamId ?? '');
  const [available, setAvailable] = useState(current?.available ?? true);
  const noun = people ? 'employee' : 'vehicle';
  return (
    <Dialog
      title={(current ? 'Edit ' : 'Add ') + noun}
      onClose={close}
      busy={action.busy}
    >
      <form
        noValidate
        className="stack"
        onSubmit={submit(() =>
          action.run(
            () =>
              store.write(
                people
                  ? saveEmployee({
                      id: current?.id,
                      name,
                      area,
                      teamId: team,
                      available,
                    })
                  : saveVehicle(
                      {
                        id: name,
                        teamId: team,
                        capacity: Number(capacity),
                        available,
                      },
                      current?.id,
                    ),
              ),
            saved,
            people ? 'Employee saved.' : 'Vehicle saved.',
          ),
        )}
      >
        <Field
          id="resourceName"
          label={people ? 'Fictional employee name' : 'Vehicle ID'}
          error={action.fields.resourceName}
        >
          <input
            {...fieldProps('resourceName', action.fields.resourceName)}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        {people ? (
          <Field id="resourceArea" label="Service area">
            <select
              id="resourceArea"
              value={area}
              onChange={(e) => {
                setArea(e.target.value as Area);
                setTeam('');
              }}
            >
              {areas.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
        ) : (
          <Field
            id="capacity"
            label="Capacity (kg)"
            error={action.fields.capacity}
          >
            <input
              type="number"
              step="any"
              {...fieldProps('capacity', action.fields.capacity)}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
            />
          </Field>
        )}
        <Field
          id="resourceTeam"
          label="Crew"
          error={action.fields.resourceTeam}
        >
          <select
            {...fieldProps('resourceTeam', action.fields.resourceTeam)}
            value={team}
            onChange={(e) => setTeam(e.target.value)}
          >
            <option value="">Choose a crew</option>
            {db.crews
              .filter((crew) => !people || crew.area === area)
              .map((crew) => (
                <option key={crew.id} value={crew.id}>
                  {crew.name}
                </option>
              ))}
          </select>
        </Field>
        <label className="check">
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => setAvailable(e.target.checked)}
          />
          Available for assignments
        </label>
        <ErrorBox message={action.error} taskId={action.taskId} />
        <div className="actions">
          <button
            type="button"
            className="secondary"
            onClick={close}
            disabled={action.busy}
          >
            Cancel
          </button>
          <button className="primary" disabled={action.busy}>
            {action.busy ? 'Saving…' : 'Save ' + noun}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function AdminSchedules() {
  const { db } = useStore();
  const [date, setDate] = useState('');
  const [selected, setSelected] = useState('');
  const [editor, setEditor] = useState<Visit | null>();
  const current = db.visits.find((visit) => visit.id === selected);
  const task = db.tasks.find((task) => task.id === current?.taskId);
  const rows = db.visits
    .filter((visit) => !date || visit.date === date)
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return (
    <Page
      eyebrow="Supervisor workspace"
      title="Schedules"
      description="Plan routine street visits and assign a crew and vehicle."
      action={<AddButton onClick={() => setEditor(null)}>Add visit</AddButton>}
    >
      <div className="detailGrid">
        <Panel title="Planned street visits">
          <div className="stack">
            <div className={css.searchGrid}>
              <Field id="filterVisitDate" label="Filter by service date">
                <input
                  id="filterVisitDate"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </Field>
              <button className="secondary" onClick={() => setDate('')}>
                Clear date
              </button>
            </div>
            {rows.length ? (
              <ul className={css.optionList}>
                {rows.map((visit) => (
                  <li key={visit.id}>
                    <button
                      className="secondary"
                      type="button"
                      aria-pressed={selected === visit.id}
                      onClick={() => setSelected(visit.id)}
                    >
                      <span>
                        {streetLabel(visit.streetId)}
                        <br />
                        <small>
                          {formatDate(visit.date)} · {windowLabel(visit)}
                        </small>
                      </span>
                      <Badge value={visitState(visit, db.clock)} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                title="No visits on this date"
                text="Choose another date or add a scheduled visit."
                action={
                  <AddButton onClick={() => setEditor(null)}>
                    Add visit
                  </AddButton>
                }
              />
            )}
          </div>
        </Panel>
        <Panel title="Visit details">
          {current ? (
            <div className="stack">
              <ScheduleCard
                visit={current}
                status={visitState(current, db.clock)}
              />
              <dl className="meta">
                <div>
                  <dt>Crew</dt>
                  <dd>{teamLabel(db, current.teamId)}</dd>
                </div>
                <div>
                  <dt>Vehicle</dt>
                  <dd>{current.vehicleId}</dd>
                </div>
                <div>
                  <dt>Routine task</dt>
                  <dd>{current.taskId}</dd>
                </div>
              </dl>
              <div className="actions">
                {!current.log && task?.state === 'Assigned' && (
                  <button
                    className="secondary"
                    onClick={() => setEditor(current)}
                  >
                    Edit visit
                  </button>
                )}
                <Link
                  className="secondary"
                  to={'/admin/monitoring?visit=' + current.id}
                >
                  Inspect collection record
                </Link>
              </div>
            </div>
          ) : (
            <p className="muted">
              Select a visit to see its crew, vehicle and collection record.
            </p>
          )}
        </Panel>
      </div>
      {editor !== undefined && (
        <VisitEditor
          current={editor ?? undefined}
          close={() => setEditor(undefined)}
        />
      )}
    </Page>
  );
}
function VisitEditor({
  current,
  close,
}: {
  current?: Visit;
  close: () => void;
}) {
  const store = useStore();
  const { db } = store;
  const action = useAction();
  const [draft, setDraft] = useState<VisitInput>(
    current ?? {
      streetId: '',
      date: localDate(db.clock),
      start: '',
      end: '',
      teamId: '',
      vehicleId: '',
    },
  );
  const set = (key: keyof VisitInput, value: string) =>
    setDraft((old) => ({ ...old, [key]: value }));
  const area = streetOf(draft.streetId)?.area;
  const options = area
    ? availableVehicles(db, area, draft.teamId || undefined)
    : [];
  return (
    <Dialog
      title={current ? 'Edit visit' : 'Add visit'}
      onClose={close}
      busy={action.busy}
    >
      <form
        noValidate
        className="stack"
        onSubmit={submit(() =>
          action.run(
            () => store.write(saveVisit(draft, current?.id)),
            close,
            'Visit saved.',
          ),
        )}
      >
        <Field
          id="visitStreet"
          label="Street"
          error={action.fields.visitStreet}
        >
          <select
            {...fieldProps('visitStreet', action.fields.visitStreet)}
            value={draft.streetId}
            onChange={(e) =>
              setDraft((old) => ({
                ...old,
                streetId: e.target.value,
                teamId: '',
                vehicleId: '',
              }))
            }
          >
            <option value="">Choose a street</option>
            {streets.map((street) => (
              <option key={street.id} value={street.id}>
                {street.label} · {street.area}
              </option>
            ))}
          </select>
        </Field>
        <div className={css.searchGrid}>
          {(
            [
              ['visitDate', 'date', 'Service date', 'date'],
              ['visitStart', 'start', 'Start time', 'time'],
              ['visitEnd', 'end', 'End time', 'time'],
            ] as const
          ).map(([id, key, label, type]) => (
            <Field key={id} id={id} label={label} error={action.fields[id]}>
              <input
                type={type}
                {...fieldProps(id, action.fields[id])}
                value={draft[key]}
                onChange={(e) => set(key, e.target.value)}
              />
            </Field>
          ))}
        </div>
        <Field id="visitTeam" label="Crew">
          <select
            id="visitTeam"
            value={draft.teamId}
            onChange={(e) =>
              setDraft((old) => ({
                ...old,
                teamId: e.target.value,
                vehicleId: '',
              }))
            }
          >
            <option value="">Choose a crew</option>
            {db.crews
              .filter((crew) => crew.area === area)
              .map((crew) => (
                <option key={crew.id} value={crew.id}>
                  {crew.name}
                </option>
              ))}
          </select>
        </Field>
        <Field
          id="visitVehicle"
          label="Vehicle"
          error={action.fields.visitVehicle}
        >
          <select
            {...fieldProps('visitVehicle', action.fields.visitVehicle)}
            value={draft.vehicleId}
            onChange={(e) => set('vehicleId', e.target.value)}
          >
            <option value="">Choose a vehicle</option>
            {draft.teamId &&
              options.map((vehicle) => (
                <option key={vehicle.id}>{vehicle.id}</option>
              ))}
          </select>
        </Field>
        <ErrorBox message={action.error} />
        <div className="actions">
          <button
            type="button"
            className="secondary"
            disabled={action.busy}
            onClick={close}
          >
            Cancel
          </button>
          <button className="primary" disabled={action.busy}>
            {action.busy ? 'Saving…' : 'Save visit'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
const monitorOptions = [
  'All',
  'Planned',
  'Recorded complete',
  'Unverified',
  'Blocked tasks',
] as const;
const monitorKeys = ['', 'planned', 'complete', 'unverified', 'blocked'];
export function Monitoring() {
  const store = useStore();
  const { db } = store;
  const [params, setParams] = useSearchParams();
  const action = useAction();
  const [reassign, setReassign] = useState(false);
  const activeView =
    monitorOptions[Math.max(0, monitorKeys.indexOf(params.get('view') ?? ''))];
  const shownVisits =
    activeView === 'Blocked tasks'
      ? []
      : db.visits.filter(
          (visit) =>
            activeView === 'All' ||
            activeView === 'Planned' ||
            visitState(visit, db.clock) ===
              (activeView === 'Unverified'
                ? 'Needs verification'
                : 'Recorded complete'),
        );
  const shownTasks =
    activeView === 'All' || activeView === 'Blocked tasks'
      ? db.tasks.filter(
          (task) =>
            needsAttention(db, task) &&
            (!task.visitId ||
              db.visits.some((visit) => visit.taskId === task.id)),
        )
      : [];
  const task = db.tasks.find((task) => task.id === params.get('task'));
  const visit = db.visits.find((visit) => visit.id === params.get('visit'));
  const report = db.reports.find((report) => report.issueId === task?.issueId);
  const routine = db.tasks.find((item) => item.id === visit?.taskId);
  const select = (type: 'visit' | 'task', id: string) => {
    const next = new URLSearchParams(params);
    next.delete('visit');
    next.delete('task');
    next.set(type, id);
    setParams(next);
  };
  return (
    <Page
      eyebrow="Supervisor workspace"
      title="Service monitoring"
      description="Compare planned visits with actual crew records and review blocked work."
    >
      <div className="detailGrid">
        <Panel title="Collection records">
          <div className="stack">
            <FilterTabs
              label="Monitoring view"
              values={monitorOptions}
              value={activeView}
              onChange={(value) =>
                setParams({ view: monitorKeys[monitorOptions.indexOf(value)] })
              }
            />
            {!shownVisits.length && !shownTasks.length ? (
              <Empty
                title="No records in this view"
                text="Choose another monitoring filter."
                action={
                  <button className="secondary" onClick={() => setParams({})}>
                    Show all
                  </button>
                }
              />
            ) : (
              <ul className={css.optionList}>
                {shownVisits.map((visit) => (
                  <li key={visit.id}>
                    <button
                      className="secondary"
                      type="button"
                      aria-pressed={params.get('visit') === visit.id}
                      onClick={() => select('visit', visit.id)}
                    >
                      <span>
                        {streetLabel(visit.streetId)}
                        <br />
                        <small>
                          {formatDate(visit.date)} · {windowLabel(visit)}
                        </small>
                      </span>
                      <Badge value={visitState(visit, db.clock)} />
                    </button>
                  </li>
                ))}
                {shownTasks.map((task) => (
                  <li key={task.id}>
                    <button
                      className="secondary"
                      type="button"
                      aria-pressed={params.get('task') === task.id}
                      onClick={() => select('task', task.id)}
                    >
                      <span>
                        {task.id} · {streetLabel(task.streetId)}
                      </span>
                      <Badge value="Blocked" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Panel>
        <div className="stack">
          <Panel
            title={
              task
                ? 'Task ' + task.id
                : visit
                  ? 'Visit ' + visit.id
                  : 'Record details'
            }
          >
            <div className="stack">
              {task ? (
                <>
                  <Badge value={task.state} />
                  <dl className="meta">
                    <div>
                      <dt>Street</dt>
                      <dd>{streetLabel(task.streetId)}</dd>
                    </div>
                    <div>
                      <dt>Crew</dt>
                      <dd>{teamLabel(db, task.teamId)}</dd>
                    </div>
                    <div>
                      <dt>Vehicle</dt>
                      <dd>{task.vehicleId}</dd>
                    </div>
                    {task.reason && (
                      <div>
                        <dt>Reason</dt>
                        <dd>{task.reason}</dd>
                      </div>
                    )}
                  </dl>
                  {task.note && <p className="preserve">{task.note}</p>}
                  {task.evidence && (
                    <PhotoView photo={task.evidence} label="Staff evidence" />
                  )}
                  <div className="actions">
                    {report && (
                      <Link
                        className="secondary"
                        to={'/admin/complaints/' + report.id}
                      >
                        Open complaint
                      </Link>
                    )}
                    {!task.issueId &&
                      (task.state === 'Assigned' ||
                        (task.state === 'Blocked' &&
                          task.visitId &&
                          db.visits.some(
                            (visit) => visit.taskId === task.id,
                          ))) && (
                        <button
                          className="primary"
                          onClick={() => setReassign(true)}
                        >
                          Reassign task
                        </button>
                      )}
                  </div>
                </>
              ) : visit ? (
                <>
                  <ScheduleCard
                    visit={visit}
                    status={visitState(visit, db.clock)}
                  />
                  <p>
                    {teamLabel(db, visit.teamId)} · {visit.vehicleId}
                  </p>
                  <div className="actions">
                    <button
                      className="secondary"
                      onClick={() => select('task', visit.taskId)}
                    >
                      Inspect {visit.taskId}
                    </button>
                    {visitState(visit, db.clock) === 'Needs verification' &&
                      !routine?.supervisorVerified && (
                        <button
                          className="primary"
                          disabled={action.busy}
                          onClick={() =>
                            action.run(
                              () => store.write(verifyVisit(visit.id)),
                              undefined,
                              'Stop released for crew verification.',
                            )
                          }
                        >
                          Release for crew verification
                        </button>
                      )}
                  </div>
                  {routine?.supervisorVerified && (
                    <p className="muted">Released for crew verification.</p>
                  )}
                </>
              ) : (
                <p className="muted">
                  Select a visit or blocked task to inspect its record.
                </p>
              )}
              <ErrorBox message={action.error} />
            </div>
          </Panel>
          <Panel title="Sample vehicle position">
            <div className="actions">
              <span className="iconBox">
                <Compass size={21} />
              </span>
              <p>
                VAN-04 · Cedar Lane
                <br />
                <small>Simulated position · 12 Oct 2026, 10:25 AM</small>
              </p>
            </div>
            <div className={css.spaced}>
              <Link className="secondary" to="/admin/schedules">
                <CalendarClock size={17} />
                Manage schedules
              </Link>
            </div>
          </Panel>
        </div>
      </div>
      {reassign && task && (
        <Reassign key={task.id} task={task} close={() => setReassign(false)} />
      )}
    </Page>
  );
}
function Reassign({ task, close }: { task: Task; close: () => void }) {
  const store = useStore();
  const action = useAction();
  const [team, setTeam] = useState(task.teamId);
  const [vehicle, setVehicle] = useState('');
  const options = availableVehicles(store.db, streetOf(task.streetId)!.area);
  return (
    <Dialog title={'Reassign ' + task.id} onClose={close} busy={action.busy}>
      <form
        className="stack"
        onSubmit={submit(() =>
          action.run(
            () => store.write(reassignWork(task.id, team, vehicle)),
            close,
            'Task reassigned.',
          ),
        )}
      >
        <Field id="newTeam" label="Crew">
          <select
            id="newTeam"
            value={team}
            onChange={(e) => {
              setTeam(e.target.value);
              setVehicle('');
            }}
          >
            {store.db.crews
              .filter((crew) =>
                options.some((vehicle) => vehicle.teamId === crew.id),
              )
              .map((crew) => (
                <option key={crew.id} value={crew.id}>
                  {crew.name}
                </option>
              ))}
          </select>
        </Field>
        <Field id="newVehicle" label="Vehicle">
          <select
            id="newVehicle"
            value={vehicle}
            onChange={(e) => setVehicle(e.target.value)}
          >
            <option value="">Choose a vehicle</option>
            {options
              .filter((item) => item.teamId === team)
              .map((item) => (
                <option key={item.id}>{item.id}</option>
              ))}
          </select>
        </Field>
        <ErrorBox
          message={
            action.error ||
            (!options.length ? 'No available vehicle for this area.' : '')
          }
        />
        <div className="actions">
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={!vehicle || action.busy}>
            Confirm reassignment
          </button>
        </div>
      </form>
    </Dialog>
  );
}
