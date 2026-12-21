import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  MapPin,
  Play,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../app/store';
import { SafeReturn } from '../app/Layout';
import {
  Back,
  Badge,
  MapPlaceholder,
  Dialog,
  Empty,
  ErrorBox,
  Field,
  fieldProps,
  FilterTabs,
  Page,
  Panel,
  PhotoInput,
  photoMetadata,
  PhotoView,
  Row,
  submit,
  useAction,
} from '../components/ui';
import {
  activeTask,
  formatDate,
  formatTime,
  isDate,
  localDate,
  plusDays,
  problemReasons,
  routeStops,
  streetLabel,
  teamLabel,
  visitState,
  visibleTask,
  windowLabel,
  type Database,
  type Task,
} from '../domain/model';
import {
  blockTask,
  completeTask,
  FormError,
  startTask,
} from '../services/mock';
import css from './features.module.css';

export const taskLabel = (task: Task) =>
  task.visitId ? 'Pickup' : 'Complaint';
const taskDetail = (db: Database, task: Task) => {
  const visit = db.visits.find((visit) => visit.id === task.visitId);
  return (
    task.id +
    ' · ' +
    taskLabel(task) +
    (visit ? ' · ' + windowLabel(visit) : '')
  );
};
function TaskRow({
  db,
  task,
  status,
}: {
  db: Database;
  task: Task;
  status?: string;
}) {
  return (
    <Row
      to={'/employee/tasks/' + task.id}
      title={streetLabel(task.streetId)}
      detail={taskDetail(db, task)}
      end={<Badge value={status ?? task.state} />}
    />
  );
}
export function EmployeeHome() {
  const { db, person } = useStore();
  const [filter, setFilter] = useState<'All' | 'Pickup' | 'Complaint'>('All');
  const date = localDate(db.clock);
  const today = db.tasks.filter(
    (task) => task.teamId === person!.teamId && task.date === date,
  );
  const stops = db.vehicles
    .filter((vehicle) => vehicle.teamId === person!.teamId)
    .flatMap((vehicle) => routeStops(db, date, person!.teamId!, vehicle.id));
  const active = stops.filter(activeTask);
  const next = active.find((task) => task.state === 'In progress') ?? active[0];
  const shown = today.filter(
    (task) =>
      (filter === 'All' || taskLabel(task) === filter) &&
      task.state !== 'Blocked' &&
      task.state !== 'Revoked' &&
      task.state !== 'Reassigned',
  );
  return (
    <Page
      eyebrow="Crew workspace"
      title="Today’s work"
      description={teamLabel(db, person!.teamId!) + ' · ' + formatDate(date)}
    >
      <div className="stack">
        <section className={css.featureBanner}>
          <div className="actions">
            <span className="iconBox">
              <MapPin size={24} />
            </span>
            <div>
              <p className="eyebrow">Next stop</p>
              <h2>{next ? streetLabel(next.streetId) : 'No active stops'}</h2>
              {next && (
                <p className="muted">
                  {taskDetail(db, next)}
                  {!next.visitId && ' · Today’s dispatch'}
                </p>
              )}
            </div>
            {next && <Badge value={next.state} />}
          </div>
          <div>
            {next ? (
              <Link className="primary" to={'/employee/tasks/' + next.id}>
                Open next task <ArrowRight size={18} />
              </Link>
            ) : (
              <Link className="secondary" to="/employee/schedule">
                View schedule
              </Link>
            )}
          </div>
        </section>
        <Panel title="Today’s task counts">
          <dl className="meta">
            {(['Assigned', 'In progress', 'Completed'] as const).map(
              (state) => (
                <div key={state}>
                  <dt>{state}</dt>
                  <dd>{today.filter((task) => task.state === state).length}</dd>
                </div>
              ),
            )}
          </dl>
        </Panel>
        <Panel title="Today’s tasks">
          <div className="stack">
            <FilterTabs
              label="Task type"
              values={['All', 'Pickup', 'Complaint']}
              value={filter}
              onChange={setFilter}
            />
            {shown.length ? (
              <div>
                {shown.map((task) => {
                  const visit = db.visits.find(
                    (visit) => visit.id === task.visitId,
                  );
                  return (
                    <TaskRow
                      key={task.id}
                      db={db}
                      task={task}
                      status={
                        visit &&
                        task.state === 'Assigned' &&
                        !task.supervisorVerified &&
                        visitState(visit, db.clock) === 'Needs verification'
                          ? 'Needs verification'
                          : undefined
                      }
                    />
                  );
                })}
              </div>
            ) : (
              <Empty
                title="No tasks in this view"
                text="Choose another task type or check the schedule."
                action={
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setFilter('All')}
                  >
                    Show all
                  </button>
                }
              />
            )}
          </div>
        </Panel>
      </div>
    </Page>
  );
}
export function EmployeeTask() {
  const store = useStore();
  const { db, person } = store;
  const { id } = useParams();
  const action = useAction();
  const [mode, setMode] = useState<'complete' | 'block'>();
  const [note, setNote] = useState('');
  const [publicNote, setPublicNote] = useState('');
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState('');
  const task = visibleTask(db, person!, id ?? '');
  if (!task) return <SafeReturn />;
  const withdrawn = task.state === 'Revoked' || task.state === 'Reassigned';
  const visit = db.visits.find((visit) => visit.id === task.visitId);
  const issue = db.issues.find((issue) => issue.id === task.issueId);
  const position = routeStops(db, task.date, task.teamId, task.vehicleId)
    .filter(activeTask)
    .findIndex((item) => item.id === task.id);
  const needsReview =
    visit &&
    visitState(visit, db.clock) === 'Needs verification' &&
    task.state === 'Assigned' &&
    !task.supervisorVerified;
  const open = (value: 'complete' | 'block') => {
    action.clear();
    setMode(value);
    setConfirm(false);
  };
  const check = () =>
    action.run(
      async () => {
        if (mode === 'block' && !reason)
          throw new FormError({ outcomeReason: 'Choose a blocking reason.' });
        if (note.trim().length < 5 || note.trim().length > 250)
          throw new FormError({
            outcomeNote: 'Enter a note of 5–250 characters.',
          });
        if (mode === 'complete' && issue && publicNote.trim().length > 250)
          throw new FormError({ publicNote: 'Use 250 characters or fewer.' });
        if (mode === 'complete' && fileError)
          throw new FormError({ outcomePhoto: fileError });
      },
      () => setConfirm(true),
    );
  const record = () => {
    const photo = photoMetadata(file);
    void action.run(
      () =>
        store.write(
          mode === 'complete'
            ? completeTask(task.id, note, photo, publicNote)
            : blockTask(task.id, reason, note),
        ),
      () => {
        if (mode === 'complete' && photo) store.savePhoto(photo, file);
        setSaved(
          mode === 'complete'
            ? 'Completion recorded.'
            : 'Problem sent to the supervisor.',
        );
        setMode(undefined);
      },
      'Task outcome saved.',
    );
  };
  return (
    <>
      <Back
        to={activeTask(task) || withdrawn ? '/employee' : '/employee/history'}
      >
        {activeTask(task) || withdrawn ? 'Today’s work' : 'Work history'}
      </Back>
      <Page
        eyebrow={taskLabel(task) + ' task · ' + task.id}
        title={streetLabel(task.streetId)}
        description={formatDate(task.date) + ' · ' + teamLabel(db, task.teamId)}
        action={
          <Badge value={needsReview ? 'Needs verification' : task.state} />
        }
      >
        <div className="detailGrid">
          <Panel title="Task details">
            <div className="stack">
              <dl className="meta">
                <div>
                  <dt>Task ID</dt>
                  <dd>{task.id}</dd>
                </div>
                <div>
                  <dt>Category</dt>
                  <dd>{issue?.category ?? 'Routine collection'}</dd>
                </div>
                <div>
                  <dt>Priority</dt>
                  <dd>{issue?.priority ?? 'Normal'}</dd>
                </div>
                <div>
                  <dt>Vehicle</dt>
                  <dd>{task.vehicleId}</dd>
                </div>
                <div>
                  <dt>Service window</dt>
                  <dd>{visit ? windowLabel(visit) : 'Today’s dispatch'}</dd>
                </div>
                <div>
                  <dt>Route position</dt>
                  <dd>
                    {position >= 0
                      ? 'Stop ' + (position + 1)
                      : 'No active stop'}
                  </dd>
                </div>
                {task.started && (
                  <div>
                    <dt>Started</dt>
                    <dd>{formatTime(task.started)}</dd>
                  </div>
                )}
                {task.finished && (
                  <div>
                    <dt>Outcome recorded</dt>
                    <dd>
                      {formatDate(task.finished)} · {formatTime(task.finished)}
                    </dd>
                  </div>
                )}
              </dl>
              {task.instructions && (
                <>
                  <hr className="line" />
                  <h3>Staff instructions</h3>
                  <p className="preserve">{task.instructions}</p>
                </>
              )}
            </div>
          </Panel>
          <Panel title={activeTask(task) ? 'Record work' : 'Recorded outcome'}>
            <div className="stack">
              {saved && (
                <div className="notice successNotice" role="status">
                  <CheckCircle2 size={19} />
                  {saved}
                </div>
              )}
              {needsReview && (
                <p className="notice">
                  A supervisor needs to release this overdue stop before work
                  starts.
                </p>
              )}
              {(!mode || withdrawn) && <ErrorBox message={action.error} />}
              {withdrawn && (
                <p className="notice" role="status">
                  This assignment is no longer active. Return to Today to see
                  your current work.
                </p>
              )}
              {task.state === 'Assigned' && !needsReview && (
                <div>
                  <button
                    className="primary"
                    disabled={action.busy}
                    onClick={() =>
                      action.run(
                        () => store.write(startTask(task.id)),
                        undefined,
                        'Task started.',
                      )
                    }
                  >
                    <Play size={17} />
                    {action.busy ? 'Starting…' : 'Start task'}
                  </button>
                </div>
              )}
              {task.state === 'In progress' && (
                <div className="actions">
                  <button className="primary" onClick={() => open('complete')}>
                    Complete
                  </button>
                  <button className="secondary" onClick={() => open('block')}>
                    Report a problem
                  </button>
                </div>
              )}
              {!activeTask(task) && !withdrawn && (
                <>
                  {task.reason && <Badge value={task.reason} />}
                  <p className="preserve">
                    {task.note ?? 'No further notes were recorded.'}
                  </p>
                  {task.evidence && (
                    <PhotoView photo={task.evidence} label="Staff evidence" />
                  )}
                </>
              )}
            </div>
          </Panel>
        </div>
      </Page>
      {mode && activeTask(task) && (
        <Dialog
          title={
            confirm
              ? 'Confirm ' + (mode === 'complete' ? 'completion' : 'problem')
              : mode === 'complete'
                ? 'Complete task'
                : 'Report a problem'
          }
          busy={action.busy}
          onClose={() => {
            setMode(undefined);
            action.clear();
          }}
        >
          {confirm ? (
            <div className="stack">
              <p>
                {streetLabel(task.streetId)} · {task.id}
              </p>
              <ErrorBox message={action.error} />
              <div className="actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={action.busy}
                  onClick={() => {
                    action.clear();
                    setConfirm(false);
                  }}
                >
                  Back to note
                </button>
                <button
                  className="primary"
                  disabled={action.busy}
                  onClick={record}
                >
                  {action.busy
                    ? 'Saving…'
                    : action.error
                      ? 'Retry save'
                      : mode === 'complete'
                        ? 'Confirm completion'
                        : 'Confirm problem'}
                </button>
              </div>
            </div>
          ) : (
            <form
              noValidate
              className="stack"
              onSubmit={submit(() => {
                void check();
              })}
            >
              {mode === 'block' && (
                <Field
                  id="outcomeReason"
                  label="Blocking reason"
                  error={action.fields.outcomeReason}
                >
                  <select
                    {...fieldProps(
                      'outcomeReason',
                      action.fields.outcomeReason,
                    )}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  >
                    <option value="">Choose a reason</option>
                    {problemReasons.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </Field>
              )}
              <Field
                id="outcomeNote"
                label={mode === 'complete' ? 'Completion note' : 'Problem note'}
                hint="Staff only · 5–250 characters"
                error={action.fields.outcomeNote}
              >
                <textarea
                  {...fieldProps(
                    'outcomeNote',
                    action.fields.outcomeNote,
                    true,
                  )}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
              {mode === 'complete' && (
                <>
                  {issue && (
                    <Field
                      id="publicNote"
                      label="Public completion note (optional)"
                      hint="Residents will see this update. Leave blank to use the standard message."
                      error={action.fields.publicNote}
                    >
                      <textarea
                        {...fieldProps(
                          'publicNote',
                          action.fields.publicNote,
                          true,
                        )}
                        value={publicNote}
                        onChange={(e) => setPublicNote(e.target.value)}
                      />
                    </Field>
                  )}
                  <PhotoInput
                    id="outcomePhoto"
                    file={file}
                    error={fileError || action.fields.outcomePhoto}
                    onChange={setFile}
                    onError={setFileError}
                  />
                  {fileError && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        setFileError('');
                        action.clear();
                      }}
                    >
                      Dismiss photo error
                    </button>
                  )}
                </>
              )}
              <div className="actions">
                <button
                  className="secondary"
                  type="button"
                  onClick={() => {
                    setMode(undefined);
                    action.clear();
                  }}
                >
                  Cancel
                </button>
                <button className="primary" disabled={action.busy}>
                  Review outcome
                </button>
              </div>
            </form>
          )}
        </Dialog>
      )}
    </>
  );
}
export function EmployeeRoute() {
  const { db, person } = useStore();
  const [selection, setSelection] = useState('');
  const [vehicleId, setVehicle] = useState('');
  const date = localDate(db.clock);
  const vehicles = db.vehicles.filter(
    (vehicle) => vehicle.teamId === person?.teamId,
  );
  const current =
    vehicleId ||
    vehicles.find((vehicle) =>
      routeStops(db, date, person!.teamId!, vehicle.id).some(activeTask),
    )?.id ||
    vehicles[0]?.id ||
    '';
  const tasks = routeStops(db, date, person!.teamId!, current).filter(
    activeTask,
  );
  const selected = tasks.find((task) => task.id === selection) ?? tasks[0];
  return (
    <Page
      eyebrow="Crew workspace"
      title="Sample route"
      description={formatDate(date) + ' · ' + teamLabel(db, person!.teamId!)}
    >
      <div className="detailGrid">
        <Panel title="Route map" caption="Sample stop order">
          <div className="stack">
            <Field label="Vehicle" id="routeVehicle">
              <select
                id="routeVehicle"
                value={current}
                onChange={(e) => {
                  setVehicle(e.target.value);
                  setSelection('');
                }}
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
            {tasks.length ? (
              <MapPlaceholder />
            ) : (
              <Empty
                title="No active stops"
                text="Assigned and in-progress stops appear here when available."
              />
            )}
          </div>
        </Panel>
        <div className="stack">
          <Panel
            title="Stop order"
            caption={current ? 'Vehicle ' + current : 'No vehicle assigned'}
          >
            {tasks.length ? (
              <ol className={css.optionList} aria-label="Ordered stops">
                {tasks.map((task, index) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      className="secondary"
                      aria-pressed={selected?.id === task.id}
                      onClick={() => setSelection(task.id)}
                    >
                      <span>
                        {index + 1}. {streetLabel(task.streetId)} · {task.id}
                      </span>
                      <Badge value={task.state} />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">There are no stops in this route.</p>
            )}
          </Panel>
          {selected && (
            <Panel
              title={streetLabel(selected.streetId)}
              caption={taskDetail(db, selected)}
            >
              <Link className="primary" to={'/employee/tasks/' + selected.id}>
                Open task <ArrowRight size={18} />
              </Link>
            </Panel>
          )}
        </div>
      </div>
    </Page>
  );
}
export function EmployeeSchedule() {
  const { db, person } = useStore();
  const [params, setParams] = useSearchParams();
  const requestedDate = params.get('date') ?? '';
  const date = isDate(requestedDate) ? requestedDate : localDate(db.clock);
  const visits = db.visits
    .filter((visit) => visit.teamId === person?.teamId && visit.date === date)
    .sort((a, b) => a.start.localeCompare(b.start));
  return (
    <Page
      eyebrow="Crew workspace"
      title="Schedule"
      description="Routine street visits and their recorded outcomes."
    >
      <Panel
        title={formatDate(date)}
        action={
          <div className="actions">
            <button
              className="secondary"
              onClick={() => setParams({ date: plusDays(date, -1) })}
            >
              <ArrowLeft size={16} />
              Previous day
            </button>
            <button
              className="secondary"
              onClick={() => setParams({ date: plusDays(date, 1) })}
            >
              Next day
              <ArrowRight size={16} />
            </button>
          </div>
        }
      >
        <div className="stack">
          <Field id="scheduleDate" label="Service date">
            <input
              id="scheduleDate"
              type="date"
              value={date}
              onChange={(e) => {
                if (e.target.value) setParams({ date: e.target.value });
              }}
            />
          </Field>
          {visits.length ? (
            <div>
              {visits.map((visit) => (
                <Row
                  key={visit.id}
                  to={'/employee/tasks/' + visit.taskId}
                  title={streetLabel(visit.streetId)}
                  detail={windowLabel(visit) + ' · ' + visit.vehicleId}
                  end={<Badge value={visitState(visit, db.clock)} />}
                />
              ))}
            </div>
          ) : (
            <Empty
              title="No street visits scheduled"
              text="This crew has no routine pickups for this date."
              action={
                <button className="secondary" onClick={() => setParams({})}>
                  <CalendarDays size={17} />
                  Go to today
                </button>
              }
            />
          )}
        </div>
      </Panel>
    </Page>
  );
}
export function EmployeeHistory() {
  const { db, person } = useStore();
  const [filter, setFilter] = useState<'All' | 'Completed' | 'Blocked'>('All');
  const tasks = db.tasks
    .filter(
      (task) =>
        task.teamId === person?.teamId &&
        (task.state === 'Blocked' || task.state === 'Completed') &&
        (filter === 'All' || task.state === filter),
    )
    .sort((a, b) =>
      (b.finished ?? b.assigned).localeCompare(a.finished ?? a.assigned),
    );
  return (
    <Page
      eyebrow="Crew workspace"
      title="Work history"
      description="Completed and blocked work for your crew."
    >
      <Panel title="Recorded outcomes">
        <div className="stack">
          <FilterTabs
            label="Outcome"
            values={['All', 'Completed', 'Blocked']}
            value={filter}
            onChange={setFilter}
          />
          {tasks.length ? (
            <div>
              {tasks.map((task) => (
                <Row
                  key={task.id}
                  to={'/employee/tasks/' + task.id}
                  title={streetLabel(task.streetId)}
                  detail={
                    formatDate(task.finished ?? task.date) +
                    ' · ' +
                    task.id +
                    ' · ' +
                    (task.reason ?? taskLabel(task))
                  }
                  end={<Badge value={task.state} />}
                />
              ))}
            </div>
          ) : (
            <Empty
              title="No matching history"
              text="Recorded outcomes will appear here."
              action={
                <button className="secondary" onClick={() => setFilter('All')}>
                  <ClipboardList size={17} />
                  Show all outcomes
                </button>
              }
            />
          )}
        </div>
      </Panel>
    </Page>
  );
}
export function VehicleLabel({ id }: { id: string }) {
  return (
    <span className="actions">
      <Truck size={17} aria-hidden="true" />
      {id}
    </span>
  );
}
