import { describe, expect, it } from 'vitest';
import {
  counts,
  localDate,
  matchedVisit,
  photoError,
  reportErrors,
  reportStatus,
  routeStops,
  scheduleState,
  visibleReport,
  type Database,
  type ReportInput,
} from '../../src/domain/model';
import { seed } from '../../src/mocks/seed';
import {
  assignTask,
  beginReview,
  blockTask,
  completeTask,
  createReport,
  saveRoute,
  saveVehicle,
  saveVisit,
  startTask,
  submitFeedback,
  undoLink,
} from '../../src/services/mock';

const draft: ReportInput = {
  category: 'Missed collection',
  description: 'The morning truck missed our street today',
  streetId: 'lotus',
  serviceDate: '2026-10-12',
  landmark: '',
};
function as(db: Database, id: string) {
  db.sessionId = id;
}

describe('report validation and service schedules', () => {
  it('enforces the trimmed description, date, street, landmark and photo boundaries', () => {
    const clock = seed().clock;
    for (const [size, accepted] of [
      [9, false],
      [10, true],
      [500, true],
      [501, false],
    ] as const) {
      expect(
        !reportErrors(
          { ...draft, description: '  ' + 'x'.repeat(size) + '  ' },
          clock,
        ).description,
      ).toBe(accepted);
    }
    expect(
      Object.keys(
        reportErrors(
          { ...draft, category: '', streetId: '', landmark: 'x'.repeat(101) },
          clock,
        ),
      ),
    ).toEqual(['category', 'streetId', 'landmark']);
    expect(
      reportErrors({ ...draft, serviceDate: '2026-10-13' }, clock).serviceDate,
    ).toBeTruthy();
    expect(
      reportErrors({ ...draft, serviceDate: '2026-02-30' }, clock).serviceDate,
    ).toBeTruthy();
    expect(photoError({ type: 'text/plain', size: 1 })).toContain('JPEG');
    expect(photoError({ type: 'image/jpeg', size: 5 * 1024 * 1024 })).toBe('');
    expect(photoError({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toBe(
      'Choose a photo up to 5 MB.',
    );
  });
  it('recognizes elapsed, completed, upcoming, open and missing windows without changing complaint status', () => {
    const db = seed();
    expect(localDate(db.clock)).toBe('2026-10-12');
    expect(db.visits.map((visit) => scheduleState(visit, db.clock))).toEqual([
      'Needs verification',
      'Recorded complete',
      'Upcoming',
    ]);
    expect(scheduleState(db.visits[2], '2026-10-12T05:45:00.000Z')).toBe(
      'Pickup window still open',
    );
    expect(
      scheduleState(matchedVisit(db, { ...draft, streetId: 'mill' }), db.clock),
    ).toBe('No schedule found');
    as(db, 'U-01');
    const dispute = createReport({ ...draft, streetId: 'park' })(db);
    as(db, 'U-05');
    beginReview(dispute.id)(db);
    expect(scheduleState(matchedVisit(db, dispute), db.clock)).toBe(
      'Recorded complete',
    );
    expect(reportStatus(db, dispute)).toBe('Assigned');
  });
});
describe('shared records', () => {
  it('links matching receipts, keeps counts consistent and completes only one complaint task', () => {
    const db = seed();
    const baseline = counts(db);
    as(db, 'U-01');
    const report = createReport(draft)(db);
    expect(report.id).toBe('R-107');
    expect(report.issueId).toBe('I-101');
    expect(counts(db).issues).toBe(baseline.issues);
    expect(visibleReport(db, db.people[0], 'R-101')).toBeUndefined();
    const task = db.tasks.find((task) => task.issueId === report.issueId)!;
    as(db, 'U-02');
    const later = createReport(draft)(db);
    expect(later.issueId).toBe(report.issueId);
    as(db, 'U-05');
    expect(assignTask('R-101', 'north', 'VAN-01')(db).id).toBe(task.id);
    expect(() => undoLink(report.id)(db)).toThrow('before dispatch');
    as(db, 'U-04');
    expect(() => startTask(task.id)(db)).toThrow('unavailable');
    as(db, 'U-03');
    expect(() => completeTask(task.id, 'Job done.')(db)).toThrow(
      'Start this task',
    );
    startTask(task.id)(db);
    expect(reportStatus(db, report)).toBe('In progress');
    completeTask(task.id, 'Internal note', undefined, 'Public note')(db);
    expect(
      db.reports.slice(0, 2).map((item) => reportStatus(db, item)),
    ).toEqual(['Resolved', 'Submitted']);
    expect(reportStatus(db, report)).toBe('Resolved');
    expect(db.visits[0].log).toBeUndefined();
    expect(db.tasks.filter((task) => task.issueId === 'I-101')).toHaveLength(1);
    expect(counts(db)).toEqual({
      ...baseline,
      reports: baseline.reports - 1,
      issues: baseline.issues - 1,
    });
    as(db, 'U-01');
    submitFeedback(report.id, 5, 'Meena’s feedback')(db);
    expect(() => submitFeedback('R-101', 1, '')(db)).toThrow();
    as(db, 'U-02');
    submitFeedback('R-101', 4, 'Arun’s feedback')(db);
    expect(report.feedback?.stars).toBe(5);
    expect(db.reports[0].feedback?.stars).toBe(4);
  });
  it('preserves a blocked task and keeps staff notes out of public updates', () => {
    const db = seed();
    as(db, 'U-03');
    startTask('T-201')(db);
    blockTask('T-201', 'Access blocked', 'Only staff should see this.')(db);
    expect(db.tasks.find((task) => task.id === 'T-201')?.note).toMatch(
      'Only staff',
    );
    expect(
      db.issues.find((issue) => issue.id === 'I-104')?.events.at(-1)?.message,
    ).toBe('The collection team reported an access problem.');
    expect(counts(db).blocked).toBe(2);
    expect(
      db.alerts.some(
        (alert) =>
          alert.recipientId === 'U-05' && alert.message.includes('T-201'),
      ),
    ).toBe(true);
    as(db, 'U-05');
    const task = assignTask('R-104', 'north', 'VAN-01', {
      reason: 'Access was restored.',
    })(db);
    expect(task.id).not.toBe('T-201');
    expect(db.tasks.find((task) => task.id === 'T-201')?.state).toBe('Blocked');
    expect(counts(db).blocked).toBe(1);
  });
  it('records a scheduled pickup only when the routine task is completed', () => {
    const db = seed();
    as(db, 'U-01');
    const report = createReport(draft)(db);
    const task = db.tasks.find((task) => task.issueId === report.issueId)!;
    as(db, 'U-03');
    startTask(task.id)(db);
    completeTask(task.id, 'Complaint cleared.')(db);
    expect(db.visits[0].log).toBeUndefined();
    as(db, 'U-04');
    startTask('T-303')(db);
    completeTask('T-303', 'Scheduled route cleared.')(db);
    expect(db.visits[2].log?.outcome).toBe('Completed');
  });
  it('rejects overlaps and unavailable active resources, preserves stops and fixes work in progress', () => {
    const db = seed();
    as(db, 'U-05');
    expect(() =>
      saveVehicle({ ...db.vehicles[0], available: false }, 'VAN-01')(db),
    ).toThrow('Reassign active work');
    expect(() =>
      saveVisit({ ...db.visits[0], start: '07:55', end: '08:05' }, 'V-301')(db),
    ).toThrow('overlaps');
    saveVisit({ ...db.visits[0], start: '12:00', end: '13:00' }, 'V-301')(db);
    expect(db.visits[0].start).toBe('12:00');
    beginReview('R-102')(db);
    const separate = assignTask('R-102', 'north', 'VAN-01')(db);
    const ids = [separate.id, 'T-201', 'T-301'];
    saveRoute('2026-10-12', 'north', 'VAN-01', ids)(db);
    expect(
      routeStops(db, '2026-10-12', 'north', 'VAN-01')
        .slice(0, 3)
        .map((task) => task.id),
    ).toEqual(ids);
    as(db, 'U-03');
    startTask(separate.id)(db);
    as(db, 'U-05');
    expect(() =>
      saveRoute('2026-10-12', 'north', 'VAN-01', [
        'T-201',
        separate.id,
        'T-301',
      ])(db),
    ).toThrow('current position');
    expect(() =>
      saveRoute('2026-10-12', 'north', 'VAN-01', ['T-201'])(db),
    ).toThrow('stops changed');
  });
});
