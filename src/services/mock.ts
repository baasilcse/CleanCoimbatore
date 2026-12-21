import {
  activeTask,
  areas,
  availableVehicles,
  categories,
  isDate,
  issueStatus,
  localDate,
  matchProblem,
  photoError,
  problemReasons,
  reportErrors,
  reportIssue,
  routeStops,
  streetOf,
  taskFor,
  validLength,
  visitState,
  visibleReport,
  visibleTask,
  type Alert,
  type Area,
  type Category,
  type Database,
  type Issue,
  type Persona,
  type Photo,
  type Priority,
  type Report,
  type ReportInput,
  type Role,
  type Status,
  type Task,
  type Vehicle,
  type Visit,
} from '../domain/model';
import {
  activeDispatchMatch,
  chooseCrew,
  incidentMatches,
} from '../domain/dispatch';

export class FormError extends Error {
  fields: Record<string, string>;
  constructor(fields: Record<string, string>) {
    super(Object.values(fields)[0]);
    this.fields = fields;
  }
}
export class ResourceError extends Error {
  taskId: string;
  constructor(message: string, taskId: string) {
    super(message);
    this.taskId = taskId;
  }
}
export const saveError = 'We couldn’t save this change. Try again.';
export type Change<T> = (draft: Database) => T;
export interface MockService {
  read(): Promise<Database>;
  write<T>(change: Change<T>): Promise<T>;
  resetDemo(): Promise<void>;
}
export function requireRule(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) throw new Error(message);
}
const next = (prefix: string, ids: string[], floor: number) =>
  prefix +
  (Math.max(
    floor,
    ...ids.map((id) => Number(id.slice(prefix.length))).filter(Number.isFinite),
  ) +
    1);
const id = () => crypto.randomUUID();
function actor(db: Database, role?: Role) {
  const person = db.people.find((person) => person.id === db.sessionId);
  requireRule(
    person && (!role || person.role === role),
    'This action is unavailable for the current demo account.',
  );
  return person;
}
function notice(db: Database, recipient: Persona, message: string, to: string) {
  if (!recipient.alerts) return;
  const alert: Alert = {
    id: id(),
    recipientId: recipient.id,
    read: false,
    at: db.clock,
    message,
    to,
  };
  db.alerts.push(alert);
}
function issueEvent(
  db: Database,
  issue: Issue,
  status: Status | undefined,
  message: string,
  internal?: string,
  by = actor(db).id,
) {
  issue.events.push({
    id: id(),
    entityId: issue.id,
    at: db.clock,
    actor: by,
    status,
    message,
    internal,
  });
  if (!status) return;
  for (const report of db.reports.filter(
    (report) => report.issueId === issue.id,
  )) {
    const resident = db.people.find((person) => person.id === report.citizenId);
    if (resident)
      notice(
        db,
        resident,
        report.id + ' · ' + message,
        '/citizen/reports/' + report.id,
      );
  }
}
function getCase(db: Database, reportId: string) {
  const report = visibleReport(db, actor(db, 'admin'), reportId);
  requireRule(report, 'This report is unavailable.');
  return { report, issue: reportIssue(db, report) };
}
function editableIssue(db: Database, issue: Issue) {
  requireRule(
    issueStatus(db, issue) !== 'Resolved',
    'This issue has already been resolved.',
  );
}
export function createReport(
  input: ReportInput,
  submissionId?: string,
): Change<Report> {
  return (db) => {
    const person = actor(db, 'citizen');
    const saved =
      submissionId &&
      db.reports.find(
        (report) =>
          report.citizenId === person.id &&
          report.submissionId === submissionId,
      );
    if (saved) return saved;
    const errors = reportErrors(input, db.clock);
    if (Object.keys(errors).length) throw new FormError(errors);
    const report: Report = {
      id: next(
        'R-',
        db.reports.map((report) => report.id),
        100,
      ),
      citizenId: person.id,
      issueId: next(
        'I-',
        db.issues.map((issue) => issue.id),
        100,
      ),
      category: input.category as Category,
      description: input.description.trim(),
      streetId: input.streetId,
      landmark: input.landmark.trim(),
      created: db.clock,
      serviceDate:
        input.category === 'Missed collection' ? input.serviceDate : undefined,
      photo: input.photo,
      submissionId,
    };
    const issue: Issue = {
      id: report.issueId,
      category: report.category,
      area: streetOf(report.streetId)!.area,
      priority: 'Normal',
      reviewed: false,
      events: [],
    };
    db.reports.push(report);
    db.issues.push(issue);
    issueEvent(db, issue, 'Submitted', 'Report received.');
    const matches = incidentMatches(db, report);
    if (matches.length === 1 && matches[0].confidence === 2) {
      const destination = matches[0].issue;
      attachReport(db, report, issue, destination, 'Automatic incident match');
      if (
        !destination.taskId &&
        (!destination.dispatch || destination.dispatch.state === 'waiting')
      )
        dispatchIncident(db, report, destination);
    } else if (matches.length) {
      holdForReview(
        db,
        report,
        issue,
        'Possible duplicate reports: ' +
          matches.map(({ report }) => report.id).join(', ') +
          '. Confirm whether these describe the same incident.',
      );
    } else {
      dispatchIncident(db, report, issue);
    }
    return report;
  };
}
export function beginReview(reportId: string): Change<void> {
  return (db) => {
    const { issue } = getCase(db, reportId);
    editableIssue(db, issue);
    if (issue.reviewed) return;
    issue.reviewed = true;
    issueEvent(
      db,
      issue,
      'Under review',
      'A supervisor began reviewing the issue.',
    );
  };
}
export const suggestion = (report: Report): Category =>
  report.streetId === 'lotus' && report.serviceDate
    ? 'Missed collection'
    : report.category;
export function saveReview(
  reportId: string,
  category: Category,
  priority: Priority,
  note: string,
): Change<void> {
  return (db) => {
    const { report, issue } = getCase(db, reportId);
    editableIssue(db, issue);
    requireRule(issue.reviewed, 'Begin review first.');
    requireRule(
      categories.includes(category) && ['Normal', 'Urgent'].includes(priority),
      'Select a valid category and priority.',
    );
    if (category !== suggestion(report) || priority !== 'Normal') {
      if (!validLength(note, 1, 250))
        throw new FormError({
          reviewNote: 'Enter a reason for changing the recommendation.',
        });
    }
    if (
      category !== issue.category &&
      (issue.taskId ||
        db.reports.filter((item) => item.issueId === issue.id).length > 1)
    ) {
      throw new FormError({
        reviewCategory: 'This category is fixed after linking or dispatch.',
      });
    }
    issue.category = category;
    issue.priority = priority;
    issue.reviewNote = note.trim();
    issueEvent(
      db,
      issue,
      undefined,
      'Review details updated.',
      issue.reviewNote,
    );
  };
}
export function linkReport(sourceId: string, targetId: string): Change<void> {
  return (db) => {
    const { report, issue } = getCase(db, sourceId);
    const { report: target, issue: destination } = getCase(db, targetId);
    requireRule(issue.reviewed, 'Begin review first.');
    const problem = matchProblem(db, report, target);
    requireRule(!problem, problem);
    attachReport(
      db,
      report,
      issue,
      destination,
      'Supervisor confirmed the match',
    );
    if (!destination.reviewed) {
      destination.reviewed = true;
      issueEvent(
        db,
        destination,
        'Under review',
        'A supervisor began reviewing the issue.',
      );
    }
    if (
      !destination.taskId &&
      (!destination.dispatch || destination.dispatch.state === 'waiting')
    )
      dispatchIncident(db, report, destination);
  };
}
function attachReport(
  db: Database,
  report: Report,
  source: Issue,
  destination: Issue,
  reason: string,
) {
  report.previousIssueId = source.id;
  report.issueId = destination.id;
  source.retired = !db.reports.some((item) => item.issueId === source.id);
  issueEvent(
    db,
    destination,
    undefined,
    'Related reports were linked.',
    report.id + ' · ' + reason,
  );
  const person = db.people.find((person) => person.id === report.citizenId);
  if (person)
    notice(
      db,
      person,
      report.id + ' was linked to the existing issue.',
      '/citizen/reports/' + report.id,
    );
}
export function undoLink(reportId: string): Change<void> {
  return (db) => {
    const { report, issue } = getCase(db, reportId);
    const previous = db.issues.find(
      (item) => item.id === report.previousIssueId,
    );
    requireRule(
      previous && !issue.taskId && !previous.taskId,
      'A link can only be undone before dispatch.',
    );
    report.issueId = previous.id;
    report.previousIssueId = undefined;
    previous.retired = false;
    issue.retired = !db.reports.some((item) => item.issueId === issue.id);
    issueEvent(
      db,
      previous,
      undefined,
      'The report is being reviewed separately.',
    );
  };
}
export function keepSeparate(
  reportId: string,
  comparisonId: string,
): Change<void> {
  return (db) => {
    const { issue } = getCase(db, reportId);
    getCase(db, comparisonId);
    editableIssue(db, issue);
    requireRule(issue.reviewed, 'Begin review first.');
    issue.decision = 'Kept separate from ' + comparisonId;
    issueEvent(
      db,
      issue,
      undefined,
      'A supervisor kept the reports separate.',
      issue.decision,
    );
  };
}
export function assignTask(
  reportId: string,
  teamId: string,
  vehicleId: string,
  options: { replace?: string; reason?: string } = {},
): Change<Task> {
  return (db) => {
    const { report, issue } = getCase(db, reportId);
    editableIssue(db, issue);
    const current = taskFor(db, issue);
    if (options.replace) {
      requireRule(
        current?.id === options.replace && activeTask(current),
        'The assignment has changed. Open the current assignment and try again.',
      );
      requireRule(
        current.teamId !== teamId || current.vehicleId !== vehicleId,
        'Choose a different crew or vehicle.',
      );
    } else if (current && activeTask(current)) {
      return current;
    }
    const duplicate = activeDispatchMatch(db, report);
    requireRule(
      !duplicate,
      'Link this report to the active assignment on ' + duplicate?.id + '.',
    );
    const available = availableVehicles(db, issue.area, teamId);
    requireRule(
      available.some((vehicle) => vehicle.id === vehicleId),
      'No available vehicle for this area.',
    );
    const reason =
      options.replace ||
      current?.state === 'Blocked' ||
      issue.dispatch?.state === 'held'
        ? oversightReason(options.reason ?? '')
        : 'Supervisor selected the crew and vehicle.';
    if (options.replace && current)
      endAssignment(db, current, 'Reassigned', reason);
    return dispatchTask(
      db,
      report,
      issue,
      teamId,
      vehicleId,
      reason,
      options.replace
        ? 'A supervisor reassigned the work.'
        : 'A collection team was assigned.',
    );
  };
}
function dispatchTask(
  db: Database,
  report: Report,
  issue: Issue,
  teamId: string,
  vehicleId: string,
  reason: string,
  message: string,
  by?: string,
) {
  const task: Task = {
    id: next(
      'T-',
      db.tasks.map((task) => task.id),
      203,
    ),
    issueId: issue.id,
    streetId: report.streetId,
    date: localDate(db.clock),
    teamId,
    vehicleId,
    state: 'Assigned',
    assigned: db.clock,
    instructions:
      'Check the reported location and record the work carried out.',
    assignmentReason: reason,
  };
  db.tasks.push(task);
  issue.taskId = task.id;
  issue.dispatch = undefined;
  issueEvent(
    db,
    issue,
    'Assigned',
    message,
    task.id + ' · ' + vehicleId + ' · ' + reason,
    by,
  );
  for (const person of db.people.filter(
    (person) => person.role === 'employee' && person.teamId === teamId,
  )) {
    notice(
      db,
      person,
      'New assignment ' +
        task.id +
        ' on ' +
        streetOf(task.streetId)?.label +
        '.',
      '/employee/tasks/' + task.id,
    );
  }
  return task;
}
function holdForReview(
  db: Database,
  report: Report,
  issue: Issue,
  reason: string,
) {
  issue.dispatch = { state: 'review', reason };
  issue.reviewed = true;
  issueEvent(
    db,
    issue,
    'Under review',
    'A supervisor will review this report before dispatch.',
    reason,
    'Automatic dispatch',
  );
  for (const person of db.people.filter((person) => person.role === 'admin')) {
    notice(
      db,
      person,
      report.id + ' needs a duplicate check.',
      '/admin/complaints/' + report.id,
    );
  }
}
function dispatchIncident(db: Database, report: Report, issue: Issue) {
  const duplicate = activeDispatchMatch(db, report);
  if (duplicate) {
    holdForReview(
      db,
      report,
      issue,
      'A compatible active assignment exists for ' +
        duplicate.id +
        '. Compare the incidents before dispatch.',
    );
    return;
  }
  const choice = chooseCrew(db, issue.area);
  if (choice.vehicle) {
    dispatchTask(
      db,
      report,
      issue,
      choice.vehicle.teamId,
      choice.vehicle.id,
      choice.reason,
      'A collection team was assigned.',
      'Automatic dispatch',
    );
  } else if (
    issue.dispatch?.state !== 'waiting' ||
    issue.dispatch.reason !== choice.reason
  ) {
    issue.dispatch = { state: 'waiting', reason: choice.reason };
    issueEvent(
      db,
      issue,
      'Awaiting assignment',
      'We received your report and are waiting for a collection team.',
      choice.reason,
      'Automatic dispatch',
    );
  }
}
export function retryPendingAssignments(db: Database, area?: Area) {
  for (const issue of db.issues) {
    if (
      issue.retired ||
      issue.dispatch?.state !== 'waiting' ||
      (area && issue.area !== area)
    )
      continue;
    const task = taskFor(db, issue);
    if (task && (activeTask(task) || task.state === 'Completed')) continue;
    const report = db.reports.find((item) => item.issueId === issue.id);
    if (report) dispatchIncident(db, report, issue);
  }
}
function oversightReason(reason: string) {
  if (!validLength(reason, 5, 250))
    throw new FormError({
      assignmentReason: 'Enter a reason of 5–250 characters.',
    });
  return reason.trim();
}
function endAssignment(
  db: Database,
  task: Task,
  state: 'Revoked' | 'Reassigned',
  reason: string,
) {
  Object.assign(task, { state, reason, finished: db.clock });
  for (const route of db.routes)
    route.taskIds = route.taskIds.filter((id) => id !== task.id);
  for (const person of db.people.filter(
    (person) => person.role === 'employee' && person.teamId === task.teamId,
  )) {
    notice(
      db,
      person,
      task.id + (state === 'Revoked' ? ' was withdrawn.' : ' was reassigned.'),
      '/employee/tasks/' + task.id,
    );
  }
}
export function revokeAssignment(
  reportId: string,
  taskId: string,
  note: string,
): Change<void> {
  return (db) => {
    const { issue } = getCase(db, reportId);
    const task = taskFor(db, issue);
    requireRule(
      task?.id === taskId && activeTask(task),
      'The assignment has changed. Open the current assignment and try again.',
    );
    const reason = oversightReason(note);
    endAssignment(db, task, 'Revoked', reason);
    issue.dispatch = { state: 'held', reason };
    issueEvent(
      db,
      issue,
      'On hold',
      'A supervisor paused this work. We’ll update this receipt when it resumes.',
      reason,
    );
  };
}
export function releaseAssignment(reportId: string): Change<void> {
  return (db) => {
    const { report, issue } = getCase(db, reportId);
    requireRule(
      issue.dispatch?.state === 'held',
      'This complaint is no longer on hold.',
    );
    issue.dispatch = undefined;
    issueEvent(
      db,
      issue,
      undefined,
      'A supervisor released the complaint from hold.',
      'Released for automatic dispatch.',
    );
    dispatchIncident(db, report, issue);
  };
}
function employeeTask(db: Database, taskId: string) {
  const task = visibleTask(db, actor(db, 'employee'), taskId);
  requireRule(task, 'This task is unavailable.');
  if (task.issueId) {
    const issue = db.issues.find((item) => item.id === task.issueId);
    requireRule(
      issue?.taskId === task.id &&
        issue.dispatch?.state !== 'held' &&
        task.state !== 'Revoked' &&
        task.state !== 'Reassigned',
      'This assignment changed. Return to Today to see your current work.',
    );
  }
  return task;
}
export function startTask(taskId: string): Change<void> {
  return (db) => {
    const task = employeeTask(db, taskId);
    if (task.state === 'In progress') return;
    requireRule(
      task.state === 'Assigned',
      'Only assigned tasks can be started.',
    );
    const visit = db.visits.find((visit) => visit.id === task.visitId);
    requireRule(
      !visit ||
        visitState(visit, db.clock) !== 'Needs verification' ||
        task.supervisorVerified,
      'This stop needs supervisor verification before work can start.',
    );
    task.state = 'In progress';
    task.started = db.clock;
    const issue = db.issues.find((item) => item.id === task.issueId);
    if (issue)
      issueEvent(db, issue, 'In progress', 'The collection team started work.');
  };
}
export function completeTask(
  taskId: string,
  note: string,
  evidence?: Photo,
  publicNote = '',
): Change<void> {
  return (db) => {
    const task = employeeTask(db, taskId);
    if (task.state === 'Completed') return;
    requireRule(
      task.state === 'In progress',
      'Start this task before completing it.',
    );
    if (!validLength(note, 5, 250))
      throw new FormError({
        outcomeNote: 'Enter a completion note of 5–250 characters.',
      });
    if (evidence && photoError(evidence))
      throw new FormError({ outcomePhoto: photoError(evidence) });
    if (!validLength(publicNote, 0, 250))
      throw new FormError({ publicNote: 'Use 250 characters or fewer.' });
    task.state = 'Completed';
    task.note = note.trim();
    task.evidence = evidence;
    task.finished = db.clock;
    const issue = db.issues.find((item) => item.id === task.issueId);
    if (issue)
      issueEvent(
        db,
        issue,
        'Resolved',
        publicNote.trim() ||
          'The collection team completed the work at the reported location.',
        task.note,
      );
    const visit = db.visits.find((item) => item.id === task.visitId);
    if (visit && visit.log?.outcome !== 'Completed') {
      visit.log = { outcome: 'Completed', at: db.clock };
    }
  };
}
export function blockTask(
  taskId: string,
  reason: string,
  note: string,
): Change<void> {
  return (db) => {
    const task = employeeTask(db, taskId);
    if (task.state === 'Blocked') return;
    requireRule(
      task.state === 'In progress',
      'Start this task before reporting a problem.',
    );
    if (!problemReasons.some((item) => item === reason))
      throw new FormError({ outcomeReason: 'Choose a blocking reason.' });
    if (!validLength(note, 5, 250))
      throw new FormError({
        outcomeNote: 'Enter a problem note of 5–250 characters.',
      });
    Object.assign(task, {
      state: 'Blocked',
      finished: db.clock,
      reason,
      note: note.trim(),
    });
    const issue = db.issues.find((item) => item.id === task.issueId);
    if (issue) {
      issue.reviewed = true;
      issueEvent(
        db,
        issue,
        'Under review',
        reason === 'Access blocked'
          ? 'The collection team reported an access problem.'
          : 'The collection team reported a problem. A supervisor will review it.',
        note.trim(),
      );
    }
    const visit = db.visits.find((item) => item.id === task.visitId);
    if (visit) visit.log = { outcome: 'Blocked', at: db.clock };
    const report = db.reports.find((report) => report.issueId === issue?.id);
    for (const person of db.people.filter(
      (person) => person.role === 'admin',
    )) {
      notice(
        db,
        person,
        task.id + ' needs attention · ' + reason,
        report
          ? '/admin/complaints/' + report.id
          : '/admin/monitoring?task=' + task.id,
      );
    }
  };
}
export function submitFeedback(
  reportId: string,
  stars: number,
  comment: string,
): Change<void> {
  return (db) => {
    const report = visibleReport(db, actor(db, 'citizen'), reportId);
    requireRule(
      report && issueStatus(db, reportIssue(db, report)) === 'Resolved',
      'Feedback is available after resolution.',
    );
    if (report.feedback) return;
    if (!Number.isInteger(stars) || stars < 1 || stars > 5)
      throw new FormError({ stars: 'Choose a rating from 1 to 5.' });
    if (!validLength(comment, 0, 300))
      throw new FormError({ comment: 'Use 300 characters or fewer.' });
    report.feedback = { stars, comment: comment.trim() };
  };
}
export function saveEmployee(input: {
  id?: string;
  name: string;
  area: Area;
  teamId: string;
  available: boolean;
}): Change<string> {
  return (db) => {
    actor(db, 'admin');
    const old = db.people.find(
      (person) => person.id === input.id && person.role === 'employee',
    );
    if (!validLength(input.name, 2, 40))
      throw new FormError({
        resourceName: 'Enter a fictional name of 2–40 characters.',
      });
    if (
      !db.crews.some(
        (team) => team.id === input.teamId && team.area === input.area,
      )
    )
      throw new FormError({
        resourceTeam: 'Choose a crew in this service area.',
      });
    const task =
      old?.available &&
      (!input.available || old.teamId !== input.teamId) &&
      db.tasks.find((task) => task.teamId === old.teamId && activeTask(task));
    if (task)
      throw new ResourceError(
        'Reassign active work before changing this employee’s availability or crew.',
        task.id,
      );
    const record: Persona = {
      id:
        old?.id ??
        next(
          'U-',
          db.people.map((person) => person.id),
          6,
        ),
      role: 'employee',
      alerts: old?.alerts ?? true,
      name: input.name.trim(),
      area: input.area,
      available: input.available,
      teamId: input.teamId,
    };
    if (old) Object.assign(old, record);
    else db.people.push(record);
    if (record.available) retryPendingAssignments(db, record.area);
    return record.id;
  };
}
export function saveVehicle(
  input: Vehicle,
  originalId?: string,
): Change<string> {
  return (db) => {
    actor(db, 'admin');
    const clean = input.id.trim().toUpperCase();
    const old = db.vehicles.find((vehicle) => vehicle.id === originalId);
    if (
      !clean ||
      clean.length > 30 ||
      db.vehicles.some(
        (vehicle) => vehicle.id === clean && vehicle.id !== originalId,
      )
    )
      throw new FormError({
        resourceName: 'Enter a unique vehicle ID of up to 30 characters.',
      });
    if (!Number.isFinite(input.capacity) || input.capacity <= 0)
      throw new FormError({
        capacity: 'Enter a positive capacity in kilograms.',
      });
    if (!db.crews.some((team) => team.id === input.teamId))
      throw new FormError({ resourceTeam: 'Choose a crew.' });
    const task =
      old &&
      (!input.available || old.teamId !== input.teamId) &&
      db.tasks.find((task) => task.vehicleId === old.id && activeTask(task));
    if (task)
      throw new ResourceError(
        'Reassign active work before changing this vehicle’s availability or crew.',
        task.id,
      );
    const record = { ...input, id: clean };
    if (old) {
      const prior = old.id;
      Object.assign(old, record);
      for (const linked of [
        ...db.tasks.filter(activeTask),
        ...db.visits.filter((visit) => !visit.log),
        ...db.routes,
      ])
        if (linked.vehicleId === prior) linked.vehicleId = clean;
    } else db.vehicles.push(record);
    if (record.available)
      retryPendingAssignments(
        db,
        db.crews.find((team) => team.id === record.teamId)?.area,
      );
    return record.id;
  };
}
export type VisitInput = Pick<
  Visit,
  'streetId' | 'date' | 'start' | 'end' | 'teamId' | 'vehicleId'
>;
export function saveVisit(input: VisitInput, visitId?: string): Change<void> {
  return (db) => {
    actor(db, 'admin');
    const old = db.visits.find((visit) => visit.id === visitId);
    const task = db.tasks.find((task) => task.id === old?.taskId);
    requireRule(
      !old?.log && (!task || task.state === 'Assigned'),
      'Recorded or started visits are read-only.',
    );
    const street = streetOf(input.streetId);
    if (!street) throw new FormError({ visitStreet: 'Choose a street.' });
    if (!isDate(input.date))
      throw new FormError({ visitDate: 'Choose a service date.' });
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.start))
      throw new FormError({ visitStart: 'Enter a start time.' });
    if (
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.end) ||
      input.end <= input.start
    )
      throw new FormError({ visitEnd: 'End time must be after start time.' });
    if (
      !availableVehicles(db, street.area, input.teamId).some(
        (vehicle) => vehicle.id === input.vehicleId,
      )
    )
      throw new FormError({
        visitVehicle: 'Choose an available vehicle for this crew and area.',
      });
    const sameDay = db.visits.filter(
      (visit) => visit.id !== visitId && visit.date === input.date,
    );
    if (
      sameDay.some(
        (visit) =>
          visit.streetId === input.streetId &&
          visit.start === input.start &&
          visit.end === input.end,
      )
    )
      throw new FormError({
        visitStart: 'A visit already exists for this street and window.',
      });
    if (
      sameDay.some(
        (visit) =>
          input.start < visit.end &&
          visit.start < input.end &&
          (visit.teamId === input.teamId ||
            visit.vehicleId === input.vehicleId),
      )
    )
      throw new FormError({
        visitStart:
          'This window overlaps another booking for the crew or vehicle.',
      });
    if (old && task) {
      Object.assign(old, input);
      Object.assign(task, {
        streetId: input.streetId,
        date: input.date,
        teamId: input.teamId,
        vehicleId: input.vehicleId,
      });
      for (const route of db.routes) {
        if (
          route.date !== input.date ||
          route.teamId !== input.teamId ||
          route.vehicleId !== input.vehicleId
        )
          route.taskIds = route.taskIds.filter((id) => id !== task.id);
      }
    } else {
      const id = next(
        'V-',
        db.visits.map((visit) => visit.id),
        300,
      );
      const taskId = next(
        'T-',
        db.tasks.map((task) => task.id),
        300,
      );
      db.visits.push({ ...input, id, taskId });
      db.tasks.push({
        id: taskId,
        visitId: id,
        streetId: input.streetId,
        date: input.date,
        teamId: input.teamId,
        vehicleId: input.vehicleId,
        state: 'Assigned',
        assigned: db.clock,
        instructions:
          'Collect the regularly scheduled waste along this street.',
      });
    }
  };
}
export function saveRoute(
  date: string,
  teamId: string,
  vehicleId: string,
  taskIds: string[],
): Change<void> {
  return (db) => {
    actor(db, 'admin');
    const expected = routeStops(db, date, teamId, vehicleId).filter(activeTask);
    requireRule(
      expected.length === taskIds.length &&
        new Set(taskIds).size === taskIds.length &&
        expected.every((task) => taskIds.includes(task.id)),
      'The stops changed. Refresh the route and try again.',
    );
    requireRule(
      expected.every(
        (task, index) =>
          task.state !== 'In progress' || task.id === taskIds[index],
      ),
      'A stop in progress must stay in its current position.',
    );
    const prior = db.routes.find(
      (route) =>
        route.date === date &&
        route.teamId === teamId &&
        route.vehicleId === vehicleId,
    );
    if (prior) prior.taskIds = [...taskIds];
    else
      db.routes.push({
        id: id(),
        date,
        teamId,
        vehicleId,
        taskIds: [...taskIds],
      });
  };
}
export function register(name: string, area: Area): Change<Persona> {
  return (db) => {
    if (!validLength(name, 2, 40))
      throw new FormError({
        displayName: 'Enter a fictional display name of 2–40 characters.',
      });
    if (!areas.includes(area))
      throw new FormError({ area: 'Choose a service area.' });
    const person: Persona = {
      id: next(
        'U-',
        db.people.map((person) => person.id),
        6,
      ),
      name: name.trim(),
      role: 'citizen',
      area,
      alerts: true,
    };
    db.people.push(person);
    db.sessionId = person.id;
    return person;
  };
}
export function updateProfile(name: string, alerts: boolean): Change<void> {
  return (db) => {
    const person = actor(db);
    if (!validLength(name, 2, 40))
      throw new FormError({
        displayName: 'Enter a fictional display name of 2–40 characters.',
      });
    person.name = name.trim();
    person.alerts = alerts;
  };
}
export function updateSettings(name: string, area: Area): Change<void> {
  return (db) => {
    actor(db, 'admin');
    if (!validLength(name, 2, 40))
      throw new FormError({ appName: 'Enter an app name of 2–40 characters.' });
    if (!areas.includes(area))
      throw new FormError({ area: 'Choose a default service area.' });
    db.settings = { name: name.trim(), area };
  };
}
export function readAlerts(alertId?: string): Change<void> {
  return (db) => {
    const person = actor(db);
    for (const alert of db.alerts)
      if (alert.recipientId === person.id && (!alertId || alertId === alert.id))
        alert.read = true;
  };
}
export function verifyVisit(visitId: string): Change<void> {
  return (db) => {
    actor(db, 'admin');
    const visit = db.visits.find((item) => item.id === visitId);
    requireRule(
      visit && visitState(visit, db.clock) === 'Needs verification',
      'This visit no longer needs verification.',
    );
    const task = db.tasks.find(
      (task) => task.id === visit.taskId && task.state === 'Assigned',
    );
    requireRule(task, 'The routine task is unavailable.');
    task.supervisorVerified = true;
    task.instructions =
      'Supervisor requested verification. Check the street and record the collection outcome.';
  };
}
export function reassignWork(
  taskId: string,
  teamId: string,
  vehicleId: string,
): Change<void> {
  return (db) => {
    actor(db, 'admin');
    const task = db.tasks.find((task) => task.id === taskId);
    requireRule(
      task?.visitId &&
        (task.state === 'Assigned' ||
          (task.state === 'Blocked' && task.visitId)),
      'Only pending assignments or blocked routine pickups can be reassigned here.',
    );
    const area = streetOf(task.streetId)!.area;
    requireRule(
      availableVehicles(db, area, teamId).some(
        (vehicle) => vehicle.id === vehicleId,
      ),
      'No available vehicle for this area.',
    );
    const visit = db.visits.find((visit) => visit.id === task.visitId);
    if (visit) {
      requireRule(
        visit.taskId === task.id,
        'This visit already has a new assignment.',
      );
      requireRule(
        !db.visits.some(
          (item) =>
            item.id !== visit.id &&
            item.date === visit.date &&
            item.start < visit.end &&
            visit.start < item.end &&
            (item.teamId === teamId || item.vehicleId === vehicleId),
        ),
        'This window overlaps another booking for the crew or vehicle.',
      );
      visit.teamId = teamId;
      visit.vehicleId = vehicleId;
    }
    if (task.state === 'Blocked' && visit) {
      const id = next(
        'T-',
        db.tasks.map((task) => task.id),
        300,
      );
      visit.taskId = id;
      db.tasks.push({
        id,
        visitId: visit.id,
        streetId: task.streetId,
        date: task.date,
        teamId,
        vehicleId,
        state: 'Assigned',
        assigned: db.clock,
        instructions:
          'Check the previously blocked visit and record the outcome.',
        supervisorVerified: true,
      });
    } else {
      Object.assign(task, { teamId, vehicleId });
      for (const route of db.routes)
        if (route.teamId !== teamId || route.vehicleId !== vehicleId)
          route.taskIds = route.taskIds.filter((id) => id !== taskId);
    }
    for (const person of db.people.filter(
      (person) => person.role === 'employee' && person.teamId === teamId,
    )) {
      notice(
        db,
        person,
        'An assignment was updated on ' + streetOf(task.streetId)?.label + '.',
        '/employee/tasks/' + (visit?.taskId ?? task.id),
      );
    }
  };
}
