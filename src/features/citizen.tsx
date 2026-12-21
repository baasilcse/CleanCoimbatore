import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardPlus,
  Gift,
  MapPin,
} from 'lucide-react';
import { useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { SafeReturn } from '../app/Layout';
import { useStore } from '../app/store';
import {
  Back,
  Badge,
  Confirm,
  MapPlaceholder,
  Empty,
  ErrorBox,
  Field,
  fieldProps,
  focusError,
  Page,
  Panel,
  PhotoInput,
  photoMetadata,
  PhotoView,
  Row,
  ScheduleCard,
  submit,
  Timeline,
  useAction,
} from '../components/ui';
import {
  categories,
  formatDate,
  formatTime,
  localDate,
  matchedVisit,
  reportErrors,
  reportIssue,
  reportStatus,
  scheduleState,
  statuses,
  streetLabel,
  streetOf,
  streets,
  visitState,
  windowLabel,
  type Category,
  type Database,
  type Report,
  type ReportInput,
} from '../domain/model';
import { createReport, submitFeedback } from '../services/mock';
import css from './features.module.css';

const firstReport = (
  <Link className="primary" to="/citizen/report">
    <ClipboardPlus size={19} />
    Report a waste issue
  </Link>
);
const noReports = (
  <Empty
    title="No reports yet"
    text="If your pickup was missed, you can report it here."
    action={firstReport}
  />
);
const ownReports = (db: Database, id: string) =>
  db.reports
    .filter((report) => report.citizenId === id)
    .sort((a, b) => b.created.localeCompare(a.created));
function ReportRow({ report, db }: { report: Report; db: Database }) {
  return (
    <Row
      to={'/citizen/reports/' + report.id}
      title={report.category}
      detail={
        report.id +
        ' · ' +
        streetLabel(report.streetId) +
        ' · ' +
        formatDate(report.created)
      }
      end={<Badge value={reportStatus(db, report)} />}
    />
  );
}
export function CitizenHome() {
  const { db, person } = useStore();
  const today = localDate(db.clock);
  const reports = ownReports(db, person!.id).slice(0, 3);
  const visits = db.visits
    .filter(
      (visit) =>
        streetOf(visit.streetId)?.area === person!.area && visit.date >= today,
    )
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  const todays = visits.filter((visit) => visit.date === today);
  const upcoming = visits.find((visit) =>
    ['Upcoming', 'Pickup window still open'].includes(
      scheduleState(visit, db.clock),
    ),
  );
  const featured =
    upcoming ??
    todays.find(
      (visit) => visitState(visit, db.clock) !== 'Recorded complete',
    ) ??
    todays[0];
  return (
    <Page
      eyebrow="Resident workspace"
      title={'Hello, ' + person!.name}
      description={person!.area + ' service area · ' + formatDate(today)}
    >
      <div className="stack">
        <section className={css.featureBanner}>
          <div className="actions">
            <span className="iconBox">
              <CalendarDays size={23} />
            </span>
            <div>
              <h2>{upcoming ? 'Next collection' : 'Collection schedule'}</h2>
              <p className="muted">
                {featured
                  ? streetLabel(featured.streetId) +
                    ' · ' +
                    formatDate(featured.date) +
                    ' · ' +
                    windowLabel(featured)
                  : 'There is no scheduled pickup for this area yet.'}
              </p>
            </div>
            {featured && <Badge value={visitState(featured, db.clock)} />}
          </div>
          <div className="actions">
            {firstReport}
            {featured && (
              <Link
                className="secondary"
                to={
                  '/citizen/report?missed=' +
                  featured.streetId +
                  '&date=' +
                  (featured.date > today ? today : featured.date)
                }
              >
                Report missed pickup
              </Link>
            )}
          </div>
        </section>
        <div className="grid2">
          <Panel title="Today’s collection windows" caption={formatDate(today)}>
            {todays.length ? (
              todays.map((visit) => (
                <ScheduleCard
                  key={visit.id}
                  visit={visit}
                  status={visitState(visit, db.clock)}
                />
              ))
            ) : (
              <Empty
                title="No collection today"
                text="No street visit is listed for your area today."
              />
            )}
          </Panel>
          <Panel
            title="Recent reports"
            action={
              <Link className="subtle" to="/citizen/reports">
                View all <ArrowRight size={16} />
              </Link>
            }
          >
            {reports.length
              ? reports.map((report) => (
                  <ReportRow key={report.id} report={report} db={db} />
                ))
              : noReports}
          </Panel>
        </div>
      </div>
    </Page>
  );
}
export function CitizenReports() {
  const { db, person } = useStore();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const all = ownReports(db, person!.id);
  const result = all.filter(
    (report) =>
      (!status || reportStatus(db, report) === status) &&
      (report.id + ' ' + streetLabel(report.streetId))
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const edit = (key: string, value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  return (
    <Page
      eyebrow="Resident workspace"
      title="My reports"
      description="Find your receipts and follow their latest status."
      action={firstReport}
    >
      <Panel title="Report receipts">
        <div className="stack">
          <div className={css.searchGrid}>
            <Field id="reportSearch" label="Search by ID or street">
              <input
                id="reportSearch"
                type="search"
                value={query}
                onChange={(e) => edit('q', e.target.value)}
                placeholder="e.g. Lotus Street"
              />
            </Field>
            <Field id="reportStatus" label="Status">
              <select
                id="reportStatus"
                value={status}
                onChange={(e) => edit('status', e.target.value)}
              >
                <option value="">All statuses</option>
                {statuses.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <button className="secondary" onClick={() => setParams({})}>
              Clear filters
            </button>
          </div>
          {result.length ? (
            <div>
              {result.map((report) => (
                <ReportRow key={report.id} report={report} db={db} />
              ))}
            </div>
          ) : all.length === 0 ? (
            noReports
          ) : (
            <Empty
              title="No matching reports"
              text="Try a different street, receipt ID or status."
              action={
                <button className="secondary" onClick={() => setParams({})}>
                  Clear filters
                </button>
              }
            />
          )}
        </div>
      </Panel>
    </Page>
  );
}
const steps = ['Details', 'Location', 'Review'] as const;
export function CitizenForm() {
  const store = useStore();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const missed = streetOf(params.get('missed') ?? '');
  const initial = (): ReportInput => ({
    category: missed ? 'Missed collection' : '',
    description: '',
    serviceDate: params.get('date') ?? localDate(store.db.clock),
    streetId: missed?.id ?? '',
    landmark: '',
  });
  const [draft, setDraft] = useState(initial);
  const [submissionId] = useState(() => crypto.randomUUID());
  const [step, setStep] = useState(0);
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [find, setFind] = useState('');
  const [locationError, setLocationError] = useState('');
  const [cancel, setCancel] = useState(false);
  const action = useAction();
  const changed =
    !!file ||
    Object.entries(initial()).some(
      ([key, value]) => draft[key as keyof ReportInput] !== value,
    );
  const visit = matchedVisit(store.db, draft);
  const nearby = streets.filter((street) =>
    (street.label + ' ' + street.area)
      .toLowerCase()
      .includes(find.trim().toLowerCase()),
  );
  const change = <K extends keyof ReportInput>(
    key: K,
    value: ReportInput[K],
  ) => {
    setDraft((data) => ({ ...data, [key]: value }));
    setErrors((old) => ({ ...old, [key]: '' }));
  };
  const jump = (next: number) => {
    setStep(next);
    requestAnimationFrame(() => document.getElementById('step-title')?.focus());
  };
  async function advance() {
    const issues = reportErrors(draft, store.db.clock);
    if (fileError) issues.photo = fileError;
    const detailFields = ['category', 'description', 'serviceDate', 'photo'];
    const fields = Object.keys(issues).filter(
      (key) => step === 2 || (step === 0) === detailFields.includes(key),
    );
    if (fields.length) {
      setErrors(issues);
      if (step === 2) jump(detailFields.includes(fields[0]) ? 0 : 1);
      focusError(fields[0] === 'streetId' ? 'streetId' : fields[0]);
      return;
    }
    if (step < 2) {
      jump(step + 1);
      return;
    }
    const photo = photoMetadata(file);
    await action.run(
      () => store.write(createReport({ ...draft, photo }, submissionId)),
      (report) => {
        if (photo && report.photo?.id === photo.id)
          store.savePhoto(photo, file);
        navigate('/citizen/reports/' + report.id, {
          replace: true,
          state: { receipt: true },
        });
      },
      'Report submitted.',
    );
  }
  return (
    <div className="narrow">
      <Page
        eyebrow="Resident workspace"
        title="Report a waste issue"
        description="Tell us what happened and where the team should look."
      >
        <ol className={css.steps} aria-label="Report steps">
          {steps.map((label, index) => (
            <li key={label} aria-current={index === step ? 'step' : undefined}>
              {index + 1}. {label}
            </li>
          ))}
        </ol>
        <Panel>
          <form
            noValidate
            onSubmit={submit(() => {
              void advance();
            })}
            className="stack"
          >
            <h2 id="step-title" tabIndex={-1}>
              {steps[step]}
            </h2>
            {step === 0 && (
              <>
                <Field
                  id="category"
                  label="Issue category"
                  error={errors.category}
                >
                  <select
                    {...fieldProps('category', errors.category)}
                    value={draft.category}
                    onChange={(e) =>
                      change('category', e.target.value as Category)
                    }
                  >
                    <option value="">Choose a category</option>
                    {categories.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                </Field>
                <Field
                  id="description"
                  label="What happened?"
                  error={errors.description}
                  hint={
                    draft.description.trim().length +
                    ' / 500 characters · At least 10 required'
                  }
                >
                  <textarea
                    {...fieldProps('description', errors.description, true)}
                    rows={4}
                    value={draft.description}
                    onChange={(e) => change('description', e.target.value)}
                  />
                </Field>
                {draft.category === 'Missed collection' && (
                  <Field
                    id="serviceDate"
                    label="Service date"
                    error={errors.serviceDate}
                  >
                    <input
                      type="date"
                      {...fieldProps('serviceDate', errors.serviceDate)}
                      max={localDate(store.db.clock)}
                      value={draft.serviceDate}
                      onChange={(e) => change('serviceDate', e.target.value)}
                    />
                  </Field>
                )}
                <PhotoInput
                  id="photo"
                  file={file}
                  onChange={setFile}
                  error={fileError}
                  onError={setFileError}
                />
                {fileError && (
                  <div>
                    <button
                      className="secondary"
                      type="button"
                      onClick={() => setFileError('')}
                    >
                      Dismiss photo error
                    </button>
                  </div>
                )}
              </>
            )}
            {step === 1 && (
              <>
                <div className={css.searchGrid}>
                  <Field
                    id="streetId"
                    label="Find a street or stop"
                    error={errors.streetId}
                  >
                    <input
                      {...fieldProps('streetId', errors.streetId)}
                      type="search"
                      placeholder="Search street or area"
                      value={find}
                      onChange={(e) => setFind(e.target.value)}
                    />
                  </Field>
                  <button
                    className="secondary"
                    type="button"
                    onClick={() => {
                      if (store.db.scenario.noLocation) {
                        setLocationError(
                          'Demo location is unavailable. Choose a street from the list.',
                        );
                        return;
                      }
                      setLocationError('');
                      setFind('');
                      change(
                        'streetId',
                        streets.find(
                          (street) => street.area === store.person?.area,
                        )?.id ?? 'lotus',
                      );
                    }}
                  >
                    <MapPin size={18} />
                    Use demo location
                  </button>
                </div>
                <ErrorBox message={locationError} />
                <ul className={css.optionList} aria-label="Available streets">
                  {nearby.map((street) => (
                    <li key={street.id}>
                      <button
                        type="button"
                        className="secondary"
                        aria-pressed={draft.streetId === street.id}
                        onClick={() => change('streetId', street.id)}
                      >
                        {street.label}
                        <small>{street.area}</small>
                      </button>
                    </li>
                  ))}
                </ul>
                {!nearby.length && (
                  <p className="muted">
                    No matching streets.{' '}
                    <button
                      type="button"
                      className="subtle"
                      onClick={() => setFind('')}
                    >
                      Clear search
                    </button>
                  </p>
                )}
                <MapPlaceholder />
                <p className="muted small" role="status">
                  {draft.streetId
                    ? 'Selected: ' + streetLabel(draft.streetId)
                    : 'Select a street from the list.'}
                </p>
                <Field
                  id="landmark"
                  label="Landmark (optional)"
                  hint="Up to 100 characters"
                  error={errors.landmark}
                >
                  <input
                    {...fieldProps('landmark', errors.landmark, true)}
                    value={draft.landmark}
                    onChange={(e) => change('landmark', e.target.value)}
                  />
                </Field>
              </>
            )}
            {step === 2 && (
              <>
                <div className={css.splitActions}>
                  <h3>Issue details</h3>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => jump(0)}
                  >
                    Edit details
                  </button>
                </div>
                <p>
                  <strong>{draft.category}</strong>
                  {draft.category === 'Missed collection' &&
                    ' · ' + formatDate(draft.serviceDate)}
                </p>
                <p className="preserve">{draft.description.trim()}</p>
                <PhotoView
                  photo={
                    file
                      ? {
                          id: 'draft',
                          name: file.name,
                          type: file.type,
                          size: file.size,
                        }
                      : undefined
                  }
                  file={file}
                />
                <hr className="line" />
                <div className={css.splitActions}>
                  <h3>Location</h3>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => jump(1)}
                  >
                    Edit location
                  </button>
                </div>
                <p>
                  {streetLabel(draft.streetId)}
                  {draft.landmark.trim() && ' · ' + draft.landmark.trim()}
                </p>
                {draft.category === 'Missed collection' && (
                  <ScheduleCard
                    visit={visit}
                    status={scheduleState(visit, store.db.clock)}
                  />
                )}
              </>
            )}
            <ErrorBox message={action.error} />
            <div className={css.splitActions}>
              <div className="actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={action.busy}
                  onClick={() =>
                    changed ? setCancel(true) : navigate('/citizen')
                  }
                >
                  Cancel
                </button>
                {step > 0 && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={action.busy}
                    onClick={() => jump(step - 1)}
                  >
                    Back
                  </button>
                )}
              </div>
              <button className="primary" disabled={action.busy}>
                {action.busy
                  ? 'Submitting…'
                  : step < 2
                    ? 'Continue'
                    : action.error
                      ? 'Retry submit'
                      : 'Submit report'}
              </button>
            </div>
          </form>
        </Panel>
      </Page>
      {cancel && (
        <Confirm
          title="Discard this report?"
          text="The details entered in this draft will be cleared."
          accept="Discard draft"
          onClose={() => setCancel(false)}
          onConfirm={() => navigate('/citizen')}
        />
      )}
    </div>
  );
}
export function CitizenReceipt() {
  const { id } = useParams();
  const { state } = useLocation();
  const store = useStore();
  const report = store.db.reports.find(
    (report) => report.id === id && report.citizenId === store.person?.id,
  );
  if (!report) return <SafeReturn />;
  const issue = reportIssue(store.db, report);
  const status = reportStatus(store.db, report);
  const latest = issue.events.filter((event) => event.status).at(-1);
  const events = issue.events.filter(
    (event) =>
      event.status &&
      event.status !== 'Submitted' &&
      event.at >= report.created,
  );
  const earlier = issue.events
    .filter(
      (event) =>
        event.status &&
        event.status !== 'Submitted' &&
        event.at < report.created,
    )
    .at(-1);
  const timeline = [
    {
      id: report.id + '-receipt',
      entityId: issue.id,
      at: report.created,
      actor: 'Resident',
      status: 'Submitted' as const,
      message: 'Report received.',
    },
    ...(earlier
      ? [
          {
            ...earlier,
            at: report.created,
            message: 'This issue already had a service update.',
          },
        ]
      : []),
    ...events,
  ];
  return (
    <>
      <Back to="/citizen/reports">My reports</Back>
      <Page
        eyebrow="Report receipt"
        title={report.id}
        description={report.category + ' · ' + streetLabel(report.streetId)}
        action={<Badge value={status} />}
      >
        <div className="stack">
          {state?.receipt && (
            <div className="notice successNotice" role="status">
              <CheckCircle2 size={21} />
              Report submitted. Your receipt is {report.id}.
            </div>
          )}
          <div className="detailGrid">
            <div className="stack">
              <Panel title="Report details">
                <div className="stack">
                  <dl className="meta">
                    <div>
                      <dt>Street</dt>
                      <dd>{streetLabel(report.streetId)}</dd>
                    </div>
                    <div>
                      <dt>Reported</dt>
                      <dd>
                        {formatDate(report.created)} ·{' '}
                        {formatTime(report.created)}
                      </dd>
                    </div>
                    {report.serviceDate && (
                      <div>
                        <dt>Service date</dt>
                        <dd>{formatDate(report.serviceDate)}</dd>
                      </div>
                    )}
                    {report.landmark && (
                      <div>
                        <dt>Landmark</dt>
                        <dd>{report.landmark}</dd>
                      </div>
                    )}
                  </dl>
                  <p className="preserve">{report.description}</p>
                  <PhotoView photo={report.photo} />
                </div>
              </Panel>
              {status === 'Resolved' && (
                <Feedback key={report.id} report={report} />
              )}
            </div>
            <div className="stack">
              <Panel
                title={
                  status === 'Resolved' ? 'Completion note' : 'Latest update'
                }
              >
                <p>{latest?.message ?? 'Report received.'}</p>
              </Panel>
              <Panel title="Status timeline">
                <Timeline events={timeline} />
              </Panel>
            </div>
          </div>
        </div>
      </Page>
    </>
  );
}
function Feedback({ report }: { report: Report }) {
  const store = useStore();
  const action = useAction();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  return (
    <Panel title="Your feedback">
      {report.feedback ? (
        <div className="stackTight">
          <strong>{report.feedback.stars} / 5 stars · Submitted</strong>
          {report.feedback.comment && (
            <p className="preserve">{report.feedback.comment}</p>
          )}
        </div>
      ) : (
        <form
          noValidate
          className="stack"
          onSubmit={submit(() =>
            action.run(
              () => store.write(submitFeedback(report.id, stars, comment)),
              undefined,
              'Feedback saved.',
            ),
          )}
        >
          <Field id="stars" label="Rating" error={action.fields.stars}>
            <select
              {...fieldProps('stars', action.fields.stars)}
              value={stars}
              onChange={(e) => setStars(Number(e.target.value))}
            >
              <option value={0}>Choose 1–5 stars</option>
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value} {value === 1 ? 'star' : 'stars'}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id="comment"
            label="Comment (optional)"
            hint="Up to 300 characters"
            error={action.fields.comment}
          >
            <textarea
              {...fieldProps('comment', action.fields.comment, true)}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </Field>
          <ErrorBox message={action.error} />
          <div>
            <button className="primary" disabled={action.busy}>
              {action.busy ? 'Saving…' : 'Save feedback'}
            </button>
          </div>
        </form>
      )}
    </Panel>
  );
}
export function Rewards() {
  const { person } = useStore();
  const sample = person?.id === 'U-01';
  return (
    <Page
      eyebrow="Resident workspace"
      title="Rewards preview"
      description="Rewards depend on verified activity. Submitting or linking a report earns no points in this demo."
    >
      <div className="grid2">
        <Panel title="Sample balance">
          <div className="actions">
            <span className="iconBox">
              <Gift size={24} />
            </span>
            <strong>{sample ? '20' : '0'} demo points</strong>
          </div>
        </Panel>
        <Panel title="Verified activity">
          {sample ? (
            <Row
              title="Verified service activity"
              detail="12 Oct 2026 · Sample entry"
              end={<Badge value="+20 points" />}
            />
          ) : (
            <Empty
              title="No verified activity"
              text="Verified activity for this persona will appear here."
            />
          )}
        </Panel>
      </div>
    </Page>
  );
}
