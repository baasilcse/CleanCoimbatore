import { describe, expect, it } from 'vitest';
import { chooseCrew } from '../../src/domain/dispatch';
import {
  activeTask,
  reportIssue,
  reportStatus,
  taskFor,
  type ReportInput,
} from '../../src/domain/model';
import { seed } from '../../src/mocks/seed';
import {
  assignTask,
  completeTask,
  createReport,
  releaseAssignment,
  retryPendingAssignments,
  revokeAssignment,
  saveEmployee,
  saveVehicle,
  startTask,
} from '../../src/services/mock';

const missed: ReportInput = {
  category: 'Missed collection',
  description: 'The morning truck missed our street today',
  streetId: 'lotus',
  serviceDate: '2026-10-12',
  landmark: '',
};

describe('automatic crew assignment', () => {
  it('chooses the least loaded eligible crew, using stable crew and vehicle IDs to break ties', () => {
    const db = seed();
    for (const teamId of ['beta', 'alpha']) {
      db.crews.push({
        id: teamId,
        name: teamId,
        area: 'North',
        available: true,
      });
      db.people.push({
        id: teamId,
        name: teamId,
        role: 'employee',
        teamId,
        area: 'North',
        alerts: true,
        available: true,
      });
      db.vehicles.push(
        { id: teamId + '-V2', teamId, capacity: 600, available: true },
        { id: teamId + '-V1', teamId, capacity: 600, available: true },
      );
    }
    db.sessionId = 'U-01';
    const first = createReport(missed)(db);
    expect(taskFor(db, reportIssue(db, first))).toMatchObject({
      teamId: 'alpha',
      vehicleId: 'alpha-V1',
    });
    const second = createReport({ ...missed, serviceDate: '2026-10-11' })(db);
    expect(taskFor(db, reportIssue(db, second))).toMatchObject({
      teamId: 'beta',
    });
    expect(second.issueId).not.toBe(first.issueId);
    expect(chooseCrew(db, 'South').vehicle?.id).toBe('VAN-02');
  });
  it('deduplicates a submission token and flags ambiguous reports without merging or dispatching', () => {
    const db = seed();
    db.sessionId = 'U-01';
    const first = createReport(missed, 'same-form')(db);
    expect(createReport(missed, 'same-form')(db)).toBe(first);
    db.sessionId = 'U-02';
    const second = createReport(missed, 'same-form')(db);
    expect(second.id).not.toBe(first.id);
    expect(second.issueId).toBe(first.issueId);
    const related = createReport({
      ...missed,
      category: 'Illegal dumping',
      description: 'I saw some bags near an alley.',
    })(db);
    expect(reportStatus(db, related)).toBe('Under review');
    expect(reportIssue(db, related).dispatch?.reason).toContain('R-102');
    expect(taskFor(db, reportIssue(db, related))).toBeUndefined();
    const separate = createReport({
      ...missed,
      category: 'Illegal dumping',
      landmark: 'Bus stop',
      description: 'Boxes were dumped by the bus stop.',
    })(db);
    // The unresolved ambiguous report has no landmark, so it also needs comparison.
    expect(reportStatus(db, separate)).toBe('Under review');
    expect(separate.issueId).not.toBe(first.issueId);
  });
  it('retries when staffing and then a vehicle become available, creating one task', () => {
    const db = seed();
    db.people = db.people.filter((person) => person.teamId !== 'south');
    db.vehicles.find((item) => item.id === 'VAN-02')!.available = false;
    db.sessionId = 'U-01';
    const report = createReport({ ...missed, streetId: 'lake' })(db);
    const issue = reportIssue(db, report);
    expect(reportStatus(db, report)).toBe('Awaiting assignment');
    expect(issue.dispatch?.reason).toContain('No available worker');
    db.sessionId = 'U-05';
    saveEmployee({
      name: 'Test employee',
      area: 'South',
      teamId: 'south',
      available: true,
    })(db);
    expect(issue.dispatch?.reason).toContain('No eligible vehicle');
    saveVehicle({
      id: 'VAN-05',
      teamId: 'south',
      available: true,
      capacity: 400,
    })(db);
    retryPendingAssignments(db);
    expect(reportStatus(db, report)).toBe('Assigned');
    expect(db.tasks.filter((task) => task.issueId === issue.id)).toHaveLength(
      1,
    );
    expect(taskFor(db, issue)?.vehicleId).toBe('VAN-05');
  });
  it('keeps held work out of automatic retry and retires replaced task IDs', () => {
    const db = seed();
    db.sessionId = 'U-01';
    const report = createReport(missed)(db);
    const issue = reportIssue(db, report);
    const original = taskFor(db, issue)!;
    db.sessionId = 'U-03';
    startTask(original.id)(db);
    db.sessionId = 'U-05';
    expect(() => revokeAssignment(report.id, original.id, '')(db)).toThrow(
      'Enter a reason',
    );
    revokeAssignment(report.id, original.id, 'Internal permit check')(db);
    retryPendingAssignments(db);
    expect(reportStatus(db, report)).toBe('On hold');
    expect(issue.events.at(-1)?.message).not.toContain('permit');
    db.sessionId = 'U-02';
    expect(createReport(missed)(db).issueId).toBe(issue.id);
    expect(taskFor(db, issue)).toBe(original);
    db.sessionId = 'U-03';
    expect(() => completeTask(original.id, 'Finished work.')(db)).toThrow(
      'assignment changed',
    );
    db.sessionId = 'U-05';
    releaseAssignment(report.id)(db);
    const released = taskFor(db, issue)!;
    expect(released.id).not.toBe(original.id);
    expect(original.state).toBe('Revoked');
    saveVehicle(
      {
        ...db.vehicles.find((vehicle) => vehicle.id === 'VAN-03')!,
        available: true,
      },
      'VAN-03',
    )(db);
    const replacement = assignTask(report.id, 'north', 'VAN-03', {
      replace: released.id,
      reason: 'Vehicle replacement',
    })(db);
    expect(released.state).toBe('Reassigned');
    expect(
      db.tasks.filter((task) => task.issueId === issue.id && activeTask(task)),
    ).toEqual([replacement]);
    db.sessionId = 'U-03';
    expect(() => startTask(released.id)(db)).toThrow('assignment changed');
  });
});
