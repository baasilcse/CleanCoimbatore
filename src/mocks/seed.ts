import {
  demoStart,
  scenarioDefault,
  type Database,
  type Event,
  type Issue,
  type Report,
  type Status,
  type Task,
  type Visit,
} from '../domain/model';

const day = '2026-10-12';
const time = (value: string) =>
  new Date(day + 'T' + value + ':00+05:30').toISOString();
const event = (
  entityId: string,
  at: string,
  status: Status,
  message: string,
): Event => ({
  id: entityId + '-' + status,
  entityId,
  at: time(at),
  actor: 'Demo records',
  status,
  message,
});

export function seed(): Database {
  const reports: Report[] = [
    {
      id: 'R-101',
      citizenId: 'U-02',
      issueId: 'I-101',
      category: 'Missed collection',
      description:
        'The scheduled morning truck did not collect the waste on Lotus Street.',
      streetId: 'lotus',
      landmark: 'Street entrance',
      created: time('09:10'),
      serviceDate: day,
    },
    {
      id: 'R-102',
      citizenId: 'U-01',
      issueId: 'I-102',
      category: 'Illegal dumping',
      description:
        'Several bags were left by the empty lot near the street entrance.',
      streetId: 'lotus',
      landmark: 'Empty lot',
      created: time('09:25'),
    },
    {
      id: 'R-103',
      citizenId: 'U-01',
      issueId: 'I-103',
      category: 'Overflowing bin',
      description:
        'The public bin by the park was full and spilling onto the pavement.',
      streetId: 'park',
      landmark: 'Park gate',
      created: time('07:10'),
    },
    {
      id: 'R-104',
      citizenId: 'U-02',
      issueId: 'I-104',
      category: 'Accumulated waste',
      description: 'Waste has gathered near the path across from the park.',
      streetId: 'park',
      landmark: 'Footpath',
      created: time('09:05'),
    },
    {
      id: 'R-105',
      citizenId: 'U-02',
      issueId: 'I-105',
      category: 'Overflowing bin',
      description:
        'The roadside bin is overflowing beside the Cedar Lane stop.',
      streetId: 'cedar',
      landmark: '',
      created: time('09:15'),
    },
    {
      id: 'R-106',
      citizenId: 'U-01',
      issueId: 'I-106',
      category: 'Accumulated waste',
      description:
        'Bagged waste is piling up near the turnaround on Mill Street.',
      streetId: 'mill',
      landmark: '',
      created: time('09:20'),
    },
  ];
  const issues: Issue[] = reports.map((report, index) => ({
    id: report.issueId,
    category: report.category,
    priority: index === 4 ? 'Urgent' : 'Normal',
    area: index === 4 ? 'East' : index === 5 ? 'South' : 'North',
    reviewed: index !== 1,
    taskId: [undefined, undefined, 'T-200', 'T-201', 'T-202', 'T-203'][index],
    events: [
      {
        id: report.id + '-submitted',
        entityId: report.issueId,
        at: report.created,
        actor: 'Resident',
        status: 'Submitted',
        message: 'Report received.',
      },
    ],
  }));
  for (const [index, at] of [
    [0, '09:30'],
    [2, '07:20'],
    [3, '09:35'],
    [4, '09:37'],
    [5, '09:39'],
  ] as const) {
    issues[index].events.push(
      event(
        issues[index].id,
        at,
        'Under review',
        'A supervisor began reviewing the issue.',
      ),
    );
  }
  for (const [index, at] of [
    [2, '07:30'],
    [3, '09:45'],
    [4, '09:48'],
    [5, '09:50'],
  ] as const) {
    issues[index].events.push(
      event(
        issues[index].id,
        at,
        'Assigned',
        'A collection team was assigned.',
      ),
    );
  }
  issues[2].events.push(
    event('I-103', '07:40', 'In progress', 'The collection team started work.'),
    event(
      'I-103',
      '08:05',
      'Resolved',
      'The bin was emptied and the pavement cleared.',
    ),
  );
  issues[4].events.push(
    event('I-105', '10:00', 'In progress', 'The collection team started work.'),
  );
  issues[5].events.push(
    event('I-106', '10:05', 'In progress', 'The collection team started work.'),
    event(
      'I-106',
      '10:15',
      'Under review',
      'The collection team reported an access problem.',
    ),
  );
  const visits: Visit[] = [
    {
      id: 'V-301',
      streetId: 'lotus',
      date: day,
      start: '07:00',
      end: '08:00',
      teamId: 'north',
      vehicleId: 'VAN-01',
      taskId: 'T-301',
    },
    {
      id: 'V-302',
      streetId: 'park',
      date: day,
      start: '08:00',
      end: '09:00',
      teamId: 'north',
      vehicleId: 'VAN-01',
      taskId: 'T-302',
      log: { at: time('08:40'), outcome: 'Completed' },
    },
    {
      id: 'V-303',
      streetId: 'lake',
      date: day,
      start: '11:00',
      end: '12:00',
      teamId: 'south',
      vehicleId: 'VAN-02',
      taskId: 'T-303',
    },
  ];
  const tasks: Task[] = [
    {
      id: 'T-200',
      issueId: 'I-103',
      streetId: 'park',
      date: day,
      teamId: 'north',
      vehicleId: 'VAN-01',
      state: 'Completed',
      assigned: time('07:30'),
      started: time('07:40'),
      finished: time('08:05'),
      note: 'The bin was emptied and the pavement cleared.',
    },
    {
      id: 'T-201',
      issueId: 'I-104',
      streetId: 'park',
      date: day,
      teamId: 'north',
      vehicleId: 'VAN-01',
      state: 'Assigned',
      assigned: time('09:45'),
      instructions:
        'Collect waste from the footpath and leave the park entrance clear.',
    },
    {
      id: 'T-202',
      issueId: 'I-105',
      streetId: 'cedar',
      date: day,
      teamId: 'east',
      vehicleId: 'VAN-04',
      state: 'In progress',
      assigned: time('09:48'),
      started: time('10:00'),
      instructions: 'Check the roadside bin at the signed stop.',
    },
    {
      id: 'T-203',
      issueId: 'I-106',
      streetId: 'mill',
      date: day,
      teamId: 'south',
      vehicleId: 'VAN-02',
      state: 'Blocked',
      assigned: time('09:50'),
      started: time('10:05'),
      finished: time('10:15'),
      note: 'The gate was locked and the vehicle could not enter.',
      reason: 'Access blocked',
    },
    ...visits.map(
      (visit): Task => ({
        id: visit.taskId,
        visitId: visit.id,
        streetId: visit.streetId,
        date: visit.date,
        teamId: visit.teamId,
        vehicleId: visit.vehicleId,
        state: visit.log ? 'Completed' : 'Assigned',
        assigned: time('06:00'),
        finished: visit.log?.at,
        note: visit.log ? 'Scheduled collection completed.' : undefined,
        instructions:
          'Collect the regularly scheduled waste along this street.',
      }),
    ),
  ];
  return {
    version: 1,
    clock: demoStart,
    sessionId: null,
    settings: { name: 'CleanCoimbatore', area: 'North' },
    scenario: { ...scenarioDefault },
    people: [
      {
        id: 'U-01',
        name: 'Meena',
        role: 'citizen',
        area: 'North',
        alerts: true,
      },
      {
        id: 'U-02',
        name: 'Arun',
        role: 'citizen',
        area: 'North',
        alerts: true,
      },
      {
        id: 'U-03',
        name: 'Ravi',
        role: 'employee',
        area: 'North',
        teamId: 'north',
        alerts: true,
        available: true,
      },
      {
        id: 'U-04',
        name: 'Nila',
        role: 'employee',
        area: 'South',
        teamId: 'south',
        alerts: true,
        available: true,
      },
      { id: 'U-05', name: 'Priya', role: 'admin', area: 'North', alerts: true },
      {
        id: 'U-06',
        name: 'Dev',
        role: 'employee',
        area: 'East',
        teamId: 'east',
        alerts: true,
        available: true,
      },
    ],
    crews: [
      { id: 'north', name: 'North crew', area: 'North', available: true },
      { id: 'south', name: 'South crew', area: 'South', available: true },
      { id: 'east', name: 'East crew', area: 'East', available: true },
    ],
    vehicles: [
      { id: 'VAN-01', teamId: 'north', capacity: 800, available: true },
      { id: 'VAN-02', teamId: 'south', capacity: 600, available: true },
      { id: 'VAN-03', teamId: 'north', capacity: 500, available: false },
      { id: 'VAN-04', teamId: 'east', capacity: 700, available: true },
    ],
    reports,
    issues,
    visits,
    tasks,
    routes: [],
    alerts: [
      {
        id: 'N-1',
        recipientId: 'U-01',
        read: false,
        at: time('08:05'),
        message: 'R-103 was resolved on Park Lane.',
        to: '/citizen/reports/R-103',
      },
      {
        id: 'N-2',
        recipientId: 'U-02',
        read: true,
        at: time('09:30'),
        message: 'R-101 is under review.',
        to: '/citizen/reports/R-101',
      },
      {
        id: 'N-3',
        recipientId: 'U-03',
        read: false,
        at: time('09:45'),
        message: 'New assignment T-201 on Park Lane.',
        to: '/employee/tasks/T-201',
      },
      {
        id: 'N-4',
        recipientId: 'U-05',
        read: false,
        at: time('10:15'),
        message: 'T-203 is blocked on Mill Street.',
        to: '/admin/complaints/R-106',
      },
    ],
  };
}
