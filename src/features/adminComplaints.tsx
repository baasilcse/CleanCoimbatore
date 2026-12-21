import {
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  ClipboardList,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import { useState } from 'react';
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { SafeReturn } from '../app/Layout';
import { useStore } from '../app/store';
import {
  Back,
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
  Row,
  ScheduleCard,
  submit,
  Timeline,
  useAction,
} from '../components/ui';
import {
  areas,
  categories,
  counts,
  formatDate,
  formatTime,
  localDate,
  matchedVisit,
  matchProblem,
  reportIssue,
  reportStatus,
  scheduleState,
  statuses,
  streetLabel,
  taskFor,
  teamLabel,
  type Category,
  type Priority,
  type Report,
} from '../domain/model';
import {
  beginReview,
  keepSeparate,
  linkReport,
  saveReview,
  suggestion,
  undoLink,
} from '../services/mock';
import css from './features.module.css';
import { AssignmentOversight } from './AssignmentOversight';
import { incidentMatches } from '../domain/dispatch';

export function AdminHome() {
  const { db } = useStore();
  const totals = counts(db);
  const cards = [
    {
      label: 'Open reports',
      value: totals.reports,
      icon: ClipboardList,
      to: '/admin/complaints?status=open',
      unit: 'Individual receipts',
    },
    {
      label: 'Distinct open issues',
      value: totals.issues,
      icon: Layers,
      to: '/admin/complaints?view=issues&status=open',
      unit: 'Unique issues',
    },
    {
      label: 'Tasks needing attention',
      value: totals.blocked,
      icon: ShieldAlert,
      to: '/admin/monitoring?view=blocked',
      unit: 'Blocked tasks',
    },
    {
      label: 'Completed pickups',
      value: totals.pickups,
      icon: CalendarCheck,
      to: '/admin/monitoring?view=complete',
      unit: 'Recorded visits',
    },
  ];
  const events = db.issues
    .filter((issue) => !issue.retired)
    .flatMap((issue) => issue.events)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 7);
  return (
    <Page
      eyebrow="Supervisor workspace"
      title="Service overview"
      description={'Coimbatore demo · ' + formatDate(db.clock)}
      action={
        <Link to="/admin/complaints" className="primary">
          Open complaint queue <ArrowRight size={17} />
        </Link>
      }
    >
      <div className="stack">
        <div className="grid4">
          {cards.map(({ icon: Icon, ...card }) => (
            <Link className={css.kpi} key={card.label} to={card.to}>
              <span className="iconBox">
                <Icon size={21} aria-hidden="true" />
              </span>
              <span className={css.kpiLabel}>{card.label}</span>
              <strong>{card.value}</strong>
              <small>{card.unit}</small>
            </Link>
          ))}
        </div>
        <div className="detailGrid">
          <Panel
            title="Recent activity"
            caption="Latest events from reports and crew work"
          >
            {events.length ? (
              events.map((event) => {
                const report = db.reports.find(
                  (report) => report.issueId === event.entityId,
                );
                return (
                  <Row
                    key={event.id}
                    title={event.message}
                    detail={
                      (report
                        ? report.id +
                          ' · ' +
                          streetLabel(report.streetId) +
                          ' · '
                        : '') + formatTime(event.at)
                    }
                    to={report ? '/admin/complaints/' + report.id : undefined}
                    end={event.status && <Badge value={event.status} />}
                  />
                );
              })
            ) : (
              <Empty
                title="No recent activity"
                text="New demo records will appear here."
              />
            )}
          </Panel>
          <Panel title="Service clock">
            <div className="stack">
              <div className="actions">
                <span className="iconBox">
                  <CalendarClock size={22} />
                </span>
                <div>
                  <strong>{formatDate(db.clock)}</strong>
                  <p className="muted">{formatTime(db.clock)} · Asia/Kolkata</p>
                </div>
              </div>
              <p className="muted">
                Check scheduled visits against recorded collection outcomes.
              </p>
              <div>
                <Link className="secondary" to="/admin/monitoring">
                  Open monitoring <ArrowRight size={17} />
                </Link>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </Page>
  );
}
export function AdminComplaints() {
  const { db } = useStore();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'issues' ? 'Issues' : 'Reports';
  const query = params.get('q') ?? '';
  const selectedStatus = params.get('status') ?? '';
  const rows = db.reports
    .filter((report) => {
      const issue = reportIssue(db, report);
      const status = reportStatus(db, report);
      return (
        (report.id + ' ' + streetLabel(report.streetId) + ' ' + issue.id)
          .toLowerCase()
          .includes(query.trim().toLowerCase()) &&
        (!params.get('area') || issue.area === params.get('area')) &&
        (!params.get('category') ||
          issue.category === params.get('category')) &&
        (!selectedStatus ||
          (selectedStatus === 'open'
            ? status !== 'Resolved'
            : status === selectedStatus)) &&
        (!params.get('priority') ||
          issue.priority === params.get('priority')) &&
        (!params.get('date') ||
          localDate(report.created) === params.get('date'))
      );
    })
    .sort((a, b) => b.created.localeCompare(a.created));
  const shown =
    view === 'Reports'
      ? rows
      : [...new Map(rows.map((report) => [report.issueId, report])).values()];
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
  const filter = (name: string, label: string, values: string[]) => (
    <Field id={'complaint-' + name} label={label}>
      <select
        id={'complaint-' + name}
        value={params.get(name) ?? ''}
        onChange={(e) => edit(name, e.target.value)}
      >
        <option value="">All {label.toLowerCase()}</option>
        {values.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </Field>
  );
  return (
    <Page
      eyebrow="Supervisor workspace"
      title="Complaints"
      description="Oversee assignments, resolve delays and review possible duplicate reports."
    >
      <div className="stack">
        <Panel title="Queue filters">
          <div className="stack">
            <FilterTabs
              label="Queue view"
              values={['Reports', 'Issues']}
              value={view}
              onChange={(value) =>
                edit('view', value === 'Issues' ? 'issues' : '')
              }
            />
            <div className={css.searchGrid}>
              <Field id="complaint-q" label="Search by ID or street">
                <input
                  id="complaint-q"
                  type="search"
                  placeholder="e.g. R-101"
                  value={query}
                  onChange={(e) => edit('q', e.target.value)}
                />
              </Field>
              {filter('area', 'Service areas', [...areas])}
              {filter('category', 'Categories', [...categories])}
              <Field id="complaint-status" label="Status">
                <select
                  id="complaint-status"
                  value={selectedStatus}
                  onChange={(e) => edit('status', e.target.value)}
                >
                  <option value="">All statuses</option>
                  <option value="open">Open (all active statuses)</option>
                  {statuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </Field>
              {filter('priority', 'Priorities', ['Normal', 'Urgent'])}
              <Field id="complaint-date" label="Reported date">
                <input
                  type="date"
                  id="complaint-date"
                  value={params.get('date') ?? ''}
                  onChange={(e) => edit('date', e.target.value)}
                />
              </Field>
              <button
                className="secondary"
                onClick={() =>
                  setParams(view === 'Issues' ? { view: 'issues' } : {})
                }
              >
                Clear all filters
              </button>
            </div>
          </div>
        </Panel>
        <Panel
          title={shown.length + ' ' + view.toLowerCase()}
          caption="Newest first"
        >
          {shown.length ? (
            shown.map((report) => {
              const issue = reportIssue(db, report);
              const task = taskFor(db, issue);
              return (
                <Row
                  key={report.id}
                  title={
                    (view === 'Reports' ? report.id : issue.id) +
                    ' · ' +
                    streetLabel(report.streetId)
                  }
                  detail={
                    <>
                      <span>
                        {issue.area +
                          ' · ' +
                          issue.category +
                          ' · ' +
                          formatDate(report.created) +
                          (view === 'Issues'
                            ? ' · ' +
                              db.reports.filter(
                                (item) => item.issueId === issue.id,
                              ).length +
                              ' receipts'
                            : '')}
                      </span>
                      <span style={{ display: 'block' }}>
                        {task
                          ? teamLabel(db, task.teamId) +
                            ' · ' +
                            task.vehicleId +
                            ' · ' +
                            task.id
                          : 'Crew and vehicle unassigned'}
                      </span>
                      <span style={{ display: 'block' }}>
                        {issue.dispatch?.reason ??
                          (task?.state === 'Blocked'
                            ? task.reason
                            : task?.assignmentReason) ??
                          (task
                            ? 'Existing crew assignment.'
                            : 'No assignment recorded.')}
                      </span>
                    </>
                  }
                  end={
                    <>
                      <Badge value={issue.priority} />
                      <Badge value={reportStatus(db, report)} />
                    </>
                  }
                  to={
                    '/admin/complaints/' +
                    report.id +
                    (params.size ? '?' + params : '')
                  }
                />
              );
            })
          ) : (
            <Empty
              title="No matching complaints"
              text="Clear filters to return to the full complaint queue."
              action={
                <button className="secondary" onClick={() => setParams({})}>
                  Clear all filters
                </button>
              }
            />
          )}
        </Panel>
      </div>
    </Page>
  );
}
export function AdminComplaint() {
  const { id } = useParams();
  const { search } = useLocation();
  const { db } = useStore();
  const report = db.reports.find((report) => report.id === id);
  if (!report) return <SafeReturn />;
  return (
    <ReviewDetail
      key={report.id + ':' + report.issueId}
      report={report}
      back={'/admin/complaints' + search}
    />
  );
}
function ReviewDetail({ report, back }: { report: Report; back: string }) {
  const store = useStore();
  const { db } = store;
  const issue = reportIssue(db, report);
  const status = reportStatus(db, report);
  const task = taskFor(db, issue);
  const review = useAction();
  const compare = useAction();
  const [category, setCategory] = useState<Category>(issue.category);
  const [priority, setPriority] = useState<Priority>(issue.priority);
  const [reason, setReason] = useState(issue.reviewNote ?? '');
  const [comparison, setComparison] = useState('');
  const [pending, setPending] = useState<'link' | 'undo'>();
  const corrected = { ...report, category: issue.category };
  const visit = matchedVisit(db, corrected);
  const scheduled = scheduleState(visit, db.clock);
  const candidates = db.reports.filter(
    (item) =>
      item.id !== report.id &&
      item.streetId === report.streetId &&
      !reportIssue(db, item).retired &&
      reportStatus(db, item) !== 'Resolved',
  );
  const match = candidates.find((item) => item.id === comparison);
  const matchConfidence = new Map(
    incidentMatches(db, report).map((item) => [item.issue.id, item.confidence]),
  );
  const incompatibility = match ? matchProblem(db, report, match) : '';
  const recommended = suggestion(report);
  const assignmentHistory = db.tasks.filter(
    (task) => task.issueId === issue.id,
  );
  const linked = db.reports.filter((item) => item.issueId === issue.id);
  const resolved = status === 'Resolved';
  return (
    <>
      <Back to={back}>Complaint queue</Back>
      <Page
        eyebrow={'Complaint review · ' + issue.id}
        title={report.id + ' · ' + streetLabel(report.streetId)}
        description={
          issue.area + ' service area · ' + formatDate(report.created)
        }
        action={
          <div className="actions">
            <Badge value={issue.priority} />
            <Badge value={status} />
          </div>
        }
      >
        <div className="detailGrid">
          <div className="stack">
            <Panel title="Report evidence">
              <div className="stack">
                <dl className="meta">
                  <div>
                    <dt>Received</dt>
                    <dd>
                      {formatDate(report.created)} ·{' '}
                      {formatTime(report.created)}
                    </dd>
                  </div>
                  <div>
                    <dt>Reported category</dt>
                    <dd>{report.category}</dd>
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
            <Panel title="1. Check the details">
              <div className="stack">
                <div className="notice">
                  <span>
                    <strong>Sample category suggestion</strong>
                    <br />
                    {recommended} · Suggested priority: Normal
                  </span>
                </div>
                {!issue.reviewed && !resolved ? (
                  <div>
                    <button
                      className="primary"
                      disabled={review.busy}
                      onClick={() =>
                        review.run(
                          () => store.write(beginReview(report.id)),
                          undefined,
                          'Review started.',
                        )
                      }
                    >
                      {review.busy ? 'Saving…' : 'Begin review'}
                    </button>
                  </div>
                ) : (
                  !resolved && (
                    <form
                      noValidate
                      className="stack"
                      onSubmit={submit(() =>
                        review.run(
                          () =>
                            store.write(
                              saveReview(report.id, category, priority, reason),
                            ),
                          undefined,
                          'Review details saved.',
                        ),
                      )}
                    >
                      <div className={css.searchGrid}>
                        <Field
                          label="Reviewed category"
                          id="reviewCategory"
                          error={review.fields.reviewCategory}
                        >
                          <select
                            {...fieldProps(
                              'reviewCategory',
                              review.fields.reviewCategory,
                            )}
                            value={category}
                            disabled={linked.length > 1 || !!task}
                            onChange={(e) =>
                              setCategory(e.target.value as Category)
                            }
                          >
                            {categories.map((value) => (
                              <option key={value}>{value}</option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Priority" id="reviewPriority">
                          <select
                            id="reviewPriority"
                            value={priority}
                            onChange={(e) =>
                              setPriority(e.target.value as Priority)
                            }
                          >
                            <option>Normal</option>
                            <option>Urgent</option>
                          </select>
                        </Field>
                      </div>
                      <Field
                        label={
                          category !== recommended || priority !== 'Normal'
                            ? 'Reason for overriding suggestion'
                            : 'Review notes (optional)'
                        }
                        id="reviewNote"
                        error={review.fields.reviewNote}
                      >
                        <textarea
                          {...fieldProps(
                            'reviewNote',
                            review.fields.reviewNote,
                          )}
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                      </Field>
                      <div>
                        <button className="secondary" disabled={review.busy}>
                          {review.busy ? 'Saving…' : 'Save review details'}
                        </button>
                      </div>
                    </form>
                  )
                )}
                <ErrorBox message={review.error} />
              </div>
            </Panel>
            <Panel title="2. Check the schedule">
              <div className="stack">
                {issue.category === 'Missed collection' ? (
                  <>
                    <ScheduleCard visit={visit} status={scheduled} />
                    {scheduled === 'Recorded complete' && (
                      <p className="notice">
                        The resident disputes a recorded pickup. Continue
                        reviewing the report and verify what happened.
                      </p>
                    )}
                    {scheduled === 'Needs verification' && (
                      <p className="notice">
                        The pickup window ended without a collection record.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="muted">
                    Schedule checks apply to missed collection reports.
                  </p>
                )}
              </div>
            </Panel>
            <Panel
              title="3. Compare nearby reports"
              caption="Check the reported visit or the location details before treating reports as the same incident."
            >
              <div className="stack">
                {linked.length > 1 && (
                  <p className="notice">
                    Linked receipts: {linked.map((item) => item.id).join(', ')}.
                  </p>
                )}
                {issue.decision && <p>{issue.decision}</p>}
                {report.previousIssueId && !task && (
                  <div>
                    <button
                      className="secondary"
                      onClick={() => {
                        compare.clear();
                        setPending('undo');
                      }}
                    >
                      Undo link
                    </button>
                  </div>
                )}
                {candidates.length ? (
                  <Field id="comparison" label="Compare with another report">
                    <select
                      id="comparison"
                      value={comparison}
                      onChange={(e) => {
                        setComparison(e.target.value);
                        compare.clear();
                      }}
                    >
                      <option value="">Choose a nearby report</option>
                      {candidates.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.id} · {reportIssue(db, item).category}
                          {!matchProblem(db, report, item) &&
                            (matchConfidence.get(item.issueId) === 2
                              ? ' · Clear match'
                              : matchConfidence.get(item.issueId) === 1
                                ? ' · Possible match'
                                : '')}
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <p className="muted">
                    No other open reports are available for this street.
                  </p>
                )}
                {match && (
                  <>
                    <div className="grid2">
                      {[report, match].map((item) => (
                        <div className={css.compare} key={item.id}>
                          <strong>
                            {item.id} · {streetLabel(item.streetId)}
                          </strong>
                          <small>
                            {formatDate(item.created)} ·{' '}
                            {formatTime(item.created)}
                          </small>
                          <p className="preserve">{item.description}</p>
                          {item.photo && <PhotoView photo={item.photo} />}
                        </div>
                      ))}
                    </div>
                    <p>
                      {incompatibility ||
                        'Same street and category' +
                          (issue.category === 'Missed collection'
                            ? ', with the same service date.'
                            : '. Check the descriptions and landmarks before linking.')}
                    </p>
                    <div className="actions">
                      <button
                        className="primary"
                        disabled={
                          !!incompatibility || !issue.reviewed || resolved
                        }
                        onClick={() => {
                          compare.clear();
                          setPending('link');
                        }}
                      >
                        Link to issue
                      </button>
                      <button
                        className="secondary"
                        disabled={!issue.reviewed || resolved || compare.busy}
                        onClick={() =>
                          compare.run(
                            () =>
                              store.write(keepSeparate(report.id, match.id)),
                            undefined,
                            'Reports kept separate.',
                          )
                        }
                      >
                        Keep separate
                      </button>
                    </div>
                  </>
                )}
                {!pending && <ErrorBox message={compare.error} />}
              </div>
            </Panel>
          </div>
          <div className="stack">
            <AssignmentOversight issue={issue} report={report} />
            <Panel title="Assignment history">
              {assignmentHistory.length ? (
                assignmentHistory.map((item) => (
                  <Row
                    key={item.id}
                    title={item.id + ' · ' + teamLabel(db, item.teamId)}
                    detail={
                      item.vehicleId +
                      ' · ' +
                      formatTime(item.assigned) +
                      (item.assignmentReason
                        ? ' · ' + item.assignmentReason
                        : '') +
                      (item.reason ? ' · ' + item.reason : '')
                    }
                    end={<Badge value={item.state} />}
                    to={'/admin/monitoring?task=' + item.id}
                  />
                ))
              ) : (
                <p className="muted">No crew has been assigned.</p>
              )}
            </Panel>
            <Panel title="Public events">
              <Timeline events={issue.events.filter((event) => event.status)} />
            </Panel>
            {issue.events.some((event) => event.internal) && (
              <Panel title="Internal review activity">
                {issue.events
                  .filter((event) => event.internal)
                  .map((event) => (
                    <Row
                      key={event.id}
                      title={event.message}
                      detail={
                        <span className="preserve">{event.internal}</span>
                      }
                    />
                  ))}
              </Panel>
            )}
          </div>
        </div>
      </Page>
      {pending && (
        <Dialog
          title={
            pending === 'undo' ? 'Undo report link?' : 'Link report to issue?'
          }
          busy={compare.busy}
          onClose={() => setPending(undefined)}
        >
          <div className="stack">
            <p>
              {pending === 'undo'
                ? 'This receipt will return to its own issue.'
                : report.id +
                  ' will share progress with ' +
                  match?.id +
                  '. Both receipts will stay available.'}
            </p>
            <ErrorBox message={compare.error} />
            <div className="actions">
              <button
                className="secondary"
                disabled={compare.busy}
                onClick={() => setPending(undefined)}
              >
                Cancel
              </button>
              <button
                className="primary"
                disabled={compare.busy}
                onClick={() =>
                  compare.run(
                    () =>
                      store.write(
                        pending === 'undo'
                          ? undoLink(report.id)
                          : linkReport(report.id, match!.id),
                      ),
                    () => setPending(undefined),
                    pending === 'undo' ? 'Link undone.' : 'Reports linked.',
                  )
                }
              >
                {compare.busy
                  ? 'Saving…'
                  : pending === 'undo'
                    ? 'Confirm undo'
                    : 'Confirm link'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
