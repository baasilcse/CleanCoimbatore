export const roles = ['citizen', 'employee', 'admin'] as const;
export type Role = (typeof roles)[number];
export const categories = [
  'Missed collection',
  'Overflowing bin',
  'Illegal dumping',
  'Accumulated waste',
  'Unsure',
] as const;
export type Category = (typeof categories)[number];
export type State =
  | 'Assigned'
  | 'In progress'
  | 'Completed'
  | 'Blocked'
  | 'Revoked'
  | 'Reassigned';
export type Status =
  | 'Submitted'
  | 'Under review'
  | 'Awaiting assignment'
  | 'On hold'
  | 'Assigned'
  | 'In progress'
  | 'Resolved';
export type Priority = 'Normal' | 'Urgent';
export const statuses: Status[] = [
  'Submitted',
  'Under review',
  'Awaiting assignment',
  'On hold',
  'Assigned',
  'In progress',
  'Resolved',
];
export const problemReasons = [
  'Access blocked',
  'Vehicle issue',
  'Location unclear',
  'Other',
] as const;
export const demoStart = '2026-10-12T05:00:00.000Z';
export const areas = ['North', 'East', 'South'] as const;
export type Area = (typeof areas)[number];
export interface Street {
  id: string;
  area: Area;
  label: string;
  x: number;
  y: number;
}
export const streets: Street[] = [
  { id: 'lotus', area: 'North', label: 'Lotus Street', x: 25, y: 32 },
  { id: 'park', area: 'North', label: 'Park Lane', x: 56, y: 30 },
  { id: 'cedar', area: 'East', label: 'Cedar Lane', x: 78, y: 59 },
  { id: 'lake', area: 'South', label: 'Lake Road', x: 48, y: 72 },
  { id: 'mill', area: 'South', label: 'Mill Street', x: 20, y: 76 },
];
export interface Persona {
  id: string;
  name: string;
  role: Role;
  area: Area;
  teamId?: string;
  alerts: boolean;
  available?: boolean;
}
export interface Crew {
  id: string;
  name: string;
  area: Area;
  available: boolean;
}
export interface Vehicle {
  id: string;
  teamId: string;
  capacity: number;
  available: boolean;
}
export interface Photo {
  id: string;
  name: string;
  size: number;
  type: string;
  sample?: boolean;
}
export interface Event {
  id: string;
  entityId: string;
  at: string;
  actor: string;
  status?: Status;
  message: string;
  internal?: string;
}
export interface Report {
  id: string;
  citizenId: string;
  issueId: string;
  category: Category;
  description: string;
  streetId: string;
  landmark: string;
  created: string;
  serviceDate?: string;
  photo?: Photo;
  feedback?: { stars: number; comment: string };
  previousIssueId?: string;
  submissionId?: string;
}
export interface Issue {
  id: string;
  category: Category;
  priority: Priority;
  area: Area;
  reviewed: boolean;
  taskId?: string;
  events: Event[];
  retired?: boolean;
  decision?: string;
  reviewNote?: string;
  dispatch?: { state: 'waiting' | 'review' | 'held'; reason: string };
}
export interface Visit {
  id: string;
  streetId: string;
  date: string;
  start: string;
  end: string;
  teamId: string;
  vehicleId: string;
  taskId: string;
  log?: { outcome: 'Completed' | 'Blocked'; at: string };
}
export interface Task {
  id: string;
  issueId?: string;
  visitId?: string;
  streetId: string;
  date: string;
  teamId: string;
  vehicleId: string;
  state: State;
  assigned: string;
  started?: string;
  finished?: string;
  note?: string;
  reason?: string;
  evidence?: Photo;
  instructions?: string;
  supervisorVerified?: boolean;
  assignmentReason?: string;
}
export interface Route {
  id: string;
  date: string;
  teamId: string;
  vehicleId: string;
  taskIds: string[];
}
export interface Alert {
  id: string;
  recipientId: string;
  read: boolean;
  at: string;
  message: string;
  to: string;
}
export interface Scenario {
  fail: boolean;
  slow: boolean;
  noVehicle: boolean;
  noLocation: boolean;
}
export interface Database {
  version: 1;
  resetId?: string;
  clock: string;
  sessionId: string | null;
  settings: { name: string; area: Area };
  scenario: Scenario;
  people: Persona[];
  crews: Crew[];
  vehicles: Vehicle[];
  reports: Report[];
  issues: Issue[];
  visits: Visit[];
  tasks: Task[];
  routes: Route[];
  alerts: Alert[];
}
export const scenarioDefault: Scenario = {
  fail: false,
  slow: false,
  noVehicle: false,
  noLocation: false,
};
const tz = 'Asia/Kolkata';
export const formatDate = (date: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: tz,
  }).format(new Date(date.length === 10 ? date + 'T00:00:00+05:30' : date));
export const formatTime = (instant: string) =>
  new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: tz,
  })
    .format(new Date(instant))
    .toUpperCase();
export const localDate = (instant: string) =>
  new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: tz,
  }).format(new Date(instant));
export const localTime = (instant: string) =>
  new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: tz,
  }).format(new Date(instant));
export const plusDays = (date: string, delta: number) =>
  new Date(Date.parse(date) + delta * 86400000).toISOString().slice(0, 10);
export const streetOf = (id: string) =>
  streets.find((street) => street.id === id);
export const streetLabel = (id: string) =>
  streetOf(id)?.label ?? 'Unknown street';
export const teamLabel = (db: Database, id: string) =>
  db.crews.find((team) => team.id === id)?.name ?? 'Unknown crew';
export const reportIssue = (db: Database, report: Report) =>
  db.issues.find((issue) => issue.id === report.issueId)!;
export const taskFor = (db: Database, issue: Issue) =>
  db.tasks.find((task) => task.id === issue.taskId);
export const activeTask = (task: Task) =>
  task.state === 'Assigned' || task.state === 'In progress';
export const issueStatus = (db: Database, issue: Issue): Status => {
  const state = taskFor(db, issue)?.state;
  if (state === 'Completed') return 'Resolved';
  if (state === 'Assigned' || state === 'In progress') return state;
  if (issue.dispatch?.state === 'held') return 'On hold';
  if (issue.dispatch?.state === 'waiting') return 'Awaiting assignment';
  if (issue.dispatch?.state === 'review') return 'Under review';
  return issue.reviewed ? 'Under review' : 'Submitted';
};
export const reportStatus = (db: Database, report: Report) =>
  issueStatus(db, reportIssue(db, report));
export const visibleReport = (db: Database, person: Persona, id: string) =>
  db.reports.find(
    (report) =>
      report.id === id &&
      (person.role === 'admin' ||
        (person.role === 'citizen' && person.id === report.citizenId)),
  );
export const visibleTask = (db: Database, person: Persona, id: string) =>
  db.tasks.find(
    (task) =>
      task.id === id &&
      (person.role === 'admin' ||
        (person.role === 'employee' && person.teamId === task.teamId)),
  );
export const windowLabel = (visit: Visit) => visit.start + '–' + visit.end;
export function scheduleState(visit: Visit | undefined, clock: string) {
  if (!visit) return 'No schedule found';
  if (visit.log?.outcome === 'Completed') return 'Recorded complete';
  if (visit.log?.outcome === 'Blocked') return 'Blocked';
  const date = localDate(clock);
  const time = localTime(clock);
  if (visit.date < date || (visit.date === date && time >= visit.end))
    return 'Needs verification';
  if (visit.date > date || time < visit.start) return 'Upcoming';
  return 'Pickup window still open';
}
export const visitState = (visit: Visit, clock: string) => {
  const state = scheduleState(visit, clock);
  return state === 'Upcoming' || state === 'Pickup window still open'
    ? 'Scheduled'
    : state;
};
export const matchedVisit = (
  db: Database,
  report: Pick<Report, 'streetId' | 'serviceDate'> & {
    category: Category | '';
  },
) =>
  report.category === 'Missed collection'
    ? db.visits.find(
        (visit) =>
          visit.streetId === report.streetId &&
          visit.date === report.serviceDate,
      )
    : undefined;
export function matchProblem(db: Database, source: Report, target: Report) {
  const from = reportIssue(db, source);
  const to = reportIssue(db, target);
  if (from.id === to.id) return 'Already linked to this issue.';
  if (from.taskId) return 'This report already belongs to a dispatched issue.';
  if (issueStatus(db, to) === 'Resolved' || to.retired)
    return 'Only open issues can be linked.';
  if (source.streetId !== target.streetId) return 'The streets differ.';
  if (from.category !== to.category) return 'The categories differ.';
  if (from.category === 'Missed collection') {
    if (!source.serviceDate || !target.serviceDate)
      return 'Both missed-pickup reports need a service date before linking.';
    if (source.serviceDate !== target.serviceDate)
      return 'The service dates differ.';
  }
  return '';
}
export function availableCrews(db: Database, area: Area) {
  const crews = db.crews.filter((crew) => crew.area === area && crew.available);
  return {
    crews,
    staffed: crews.filter((crew) =>
      db.people.some(
        (person) =>
          person.role === 'employee' &&
          person.teamId === crew.id &&
          person.available,
      ),
    ),
  };
}
export function availableVehicles(db: Database, area: Area, teamId?: string) {
  if (db.scenario.noVehicle) return [];
  const { staffed } = availableCrews(db, area);
  return db.vehicles.filter(
    (vehicle) =>
      vehicle.available &&
      Number.isFinite(vehicle.capacity) &&
      vehicle.capacity > 0 &&
      (!teamId || vehicle.teamId === teamId) &&
      staffed.some((team) => team.id === vehicle.teamId),
  );
}
export function routeStops(
  db: Database,
  date: string,
  teamId: string,
  vehicleId: string,
) {
  const eligible = db.tasks.filter(
    (task) =>
      task.date === date &&
      task.teamId === teamId &&
      task.vehicleId === vehicleId &&
      (activeTask(task) || task.state === 'Completed') &&
      (!task.visitId ||
        task.state !== 'Assigned' ||
        task.supervisorVerified ||
        !db.visits.some(
          (visit) =>
            visit.id === task.visitId &&
            visitState(visit, db.clock) === 'Needs verification',
        )),
  );
  const order =
    db.routes.find(
      (route) =>
        route.date === date &&
        route.teamId === teamId &&
        route.vehicleId === vehicleId,
    )?.taskIds ?? [];
  return [...eligible].sort(
    (a, b) =>
      (order.indexOf(a.id) < 0 ? Infinity : order.indexOf(a.id)) -
      (order.indexOf(b.id) < 0 ? Infinity : order.indexOf(b.id)),
  );
}
export const counts = (db: Database) => ({
  reports: db.reports.filter(
    (report) => reportStatus(db, report) !== 'Resolved',
  ).length,
  issues: db.issues.filter(
    (issue) => !issue.retired && issueStatus(db, issue) !== 'Resolved',
  ).length,
  blocked: db.tasks.filter((task) => needsAttention(db, task)).length,
  pickups: db.visits.filter((visit) => visit.log?.outcome === 'Completed')
    .length,
});
export function needsAttention(db: Database, task: Task) {
  return (
    task.state === 'Blocked' &&
    (!task.issueId ||
      db.issues.some(
        (issue) => issue.id === task.issueId && issue.taskId === task.id,
      )) &&
    (!task.visitId || db.visits.some((visit) => visit.taskId === task.id))
  );
}
export const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
export const validLength = (value: string, min: number, max: number) =>
  value.trim().length >= min && value.trim().length <= max;
export function photoError(file: Pick<File, 'type' | 'size'>) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    return 'Choose a JPEG, PNG or WebP photo.';
  if (file.size > 5 * 1024 * 1024) return 'Choose a photo up to 5 MB.';
  return '';
}
export interface ReportInput {
  category: Category | '';
  description: string;
  serviceDate: string;
  streetId: string;
  landmark: string;
  photo?: Photo;
}
export function reportErrors(
  input: ReportInput,
  clock: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.category || !categories.includes(input.category))
    errors.category = 'Choose an issue category.';
  if (!validLength(input.description, 10, 500))
    errors.description = 'Enter 10–500 characters.';
  if (
    input.category === 'Missed collection' &&
    (!isDate(input.serviceDate) || input.serviceDate > localDate(clock))
  )
    errors.serviceDate = 'Choose a service date on or before the demo date.';
  if (!streetOf(input.streetId)) errors.streetId = 'Choose a street or stop.';
  if (!validLength(input.landmark, 0, 100))
    errors.landmark = 'Use 100 characters or fewer.';
  if (input.photo && photoError(input.photo))
    errors.photo = photoError(input.photo);
  return errors;
}
