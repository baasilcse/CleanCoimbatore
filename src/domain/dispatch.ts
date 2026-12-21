import {
  activeTask,
  availableCrews,
  availableVehicles,
  issueStatus,
  reportIssue,
  taskFor,
  type Database,
  type Issue,
  type Report,
} from './model';

const normalize = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const compareId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// A missed visit is identified by street and service date. Other complaints
// need the same precise landmark and normalized description to auto-link.
function confidence(
  source: Report,
  other: Report,
  category: Issue['category'],
) {
  if (source.streetId !== other.streetId) return 0;
  if (category === 'Missed collection') {
    if (source.serviceDate && other.serviceDate)
      return source.serviceDate === other.serviceDate ? 2 : 0;
    return 1;
  }
  if (
    Math.abs(Date.parse(source.created) - Date.parse(other.created)) > 86400000
  )
    return 0;
  const place = normalize(source.landmark);
  const otherPlace = normalize(other.landmark);
  if (place && otherPlace && place !== otherPlace) return 0;
  const description = normalize(source.description);
  if (
    category !== 'Unsure' &&
    place &&
    place === otherPlace &&
    description.length >= 10 &&
    description === normalize(other.description)
  )
    return 2;
  return 1;
}

export function incidentMatches(db: Database, source: Report) {
  const from = reportIssue(db, source);
  const matches = new Map<
    string,
    { report: Report; issue: Issue; confidence: number }
  >();
  for (const report of db.reports) {
    const issue = reportIssue(db, report);
    if (
      issue.id === from.id ||
      issue.retired ||
      issue.category !== from.category ||
      issueStatus(db, issue) === 'Resolved'
    )
      continue;
    const score = confidence(source, report, from.category);
    if (score > (matches.get(issue.id)?.confidence ?? 0))
      matches.set(issue.id, { report, issue, confidence: score });
  }
  return [...matches.values()];
}

export function activeDispatchMatch(db: Database, source: Report) {
  return incidentMatches(db, source).find(({ issue, confidence }) => {
    const task = taskFor(db, issue);
    return confidence === 2 && task && activeTask(task);
  })?.report;
}

export function chooseCrew(db: Database, area: Issue['area']) {
  const { crews, staffed } = availableCrews(db, area);
  const vehicles = availableVehicles(db, area);
  const workloads = new Map<string, number>();
  for (const task of db.tasks) {
    if (activeTask(task))
      workloads.set(task.teamId, (workloads.get(task.teamId) ?? 0) + 1);
  }
  const workload = (teamId: string) => workloads.get(teamId) ?? 0;
  const vehicle = [...vehicles].sort(
    (a, b) =>
      workload(a.teamId) - workload(b.teamId) ||
      compareId(a.teamId, b.teamId) ||
      compareId(a.id, b.id),
  )[0];
  if (vehicle) {
    const open = workload(vehicle.teamId);
    return {
      vehicle,
      reason: `Automatic dispatch. Eligible crew with the fewest open tasks (${open} before dispatch). Ties use crew ID, then vehicle ID.`,
    };
  }
  if (!crews.length)
    return { reason: `No active crew serves the ${area} area.` };
  if (!staffed.length)
    return {
      reason: `No available worker on an active crew in the ${area} area.`,
    };
  return {
    reason: `No eligible vehicle is available for a staffed crew in the ${area} area.`,
  };
}
