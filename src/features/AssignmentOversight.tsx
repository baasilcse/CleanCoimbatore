import { useState } from 'react';
import { useStore } from '../app/store';
import {
  Dialog,
  ErrorBox,
  Field,
  fieldProps,
  Panel,
  submit,
  useAction,
} from '../components/ui';
import { activeDispatchMatch } from '../domain/dispatch';
import {
  activeTask,
  availableVehicles,
  issueStatus,
  streetLabel,
  taskFor,
  teamLabel,
  type Issue,
  type Report,
} from '../domain/model';
import {
  assignTask,
  releaseAssignment,
  revokeAssignment,
} from '../services/mock';

type Decision = 'assign' | 'replace' | 'revoke' | 'release';

export function AssignmentOversight({
  issue,
  report,
}: {
  issue: Issue;
  report: Report;
}) {
  const { db } = useStore();
  const task = taskFor(db, issue);
  const active = task && activeTask(task);
  const held = issue.dispatch?.state === 'held';
  const resolved = issueStatus(db, issue) === 'Resolved';
  const duplicate = !active && activeDispatchMatch(db, report);
  const options = availableVehicles(db, issue.area);
  const [decision, setDecision] = useState<{
    kind: Decision;
    taskId?: string;
  }>();
  const open = (kind: Decision) => setDecision({ kind, taskId: task?.id });
  return (
    <Panel title="Assignment oversight">
      <div className="stack">
        {task && (
          <dl className="meta">
            <div>
              <dt>{active ? 'Active task' : 'Latest task'}</dt>
              <dd>
                {task.id} · {task.state}
              </dd>
            </div>
            <div>
              <dt>Crew</dt>
              <dd>{teamLabel(db, task.teamId)}</dd>
            </div>
            <div>
              <dt>Vehicle</dt>
              <dd>{task.vehicleId}</dd>
            </div>
          </dl>
        )}
        <div>
          <strong>
            {issue.dispatch ? 'Reason for delay' : 'Assignment reason'}
          </strong>
          <p className="preserve">
            {issue.dispatch?.reason ??
              task?.assignmentReason ??
              (task?.state === 'Blocked'
                ? task.reason
                : task
                  ? 'Existing crew assignment.'
                  : 'No assignment recorded.')}
          </p>
        </div>
        {active ? (
          <div className="actions">
            <button
              type="button"
              className="secondary"
              onClick={() => open('replace')}
            >
              Reassign work
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => open('revoke')}
            >
              Revoke assignment
            </button>
          </div>
        ) : (
          !resolved && (
            <div className="stackTight">
              {held && (
                <p className="muted">
                  This complaint stays on hold until a supervisor releases it or
                  selects a replacement.
                </p>
              )}
              {duplicate && (
                <p className="notice">
                  Compare {duplicate.id} before dispatch. A matching incident
                  already has an active task.
                </p>
              )}
              {!options.length && !issue.dispatch && (
                <p className="notice">
                  No eligible crew and vehicle are available for this area.
                </p>
              )}
              <div className="actions">
                {held && (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => open('release')}
                  >
                    Release hold
                  </button>
                )}
                {!duplicate && options.length > 0 && (
                  <button
                    type="button"
                    className={held ? 'secondary' : 'primary'}
                    onClick={() => open('assign')}
                  >
                    {held
                      ? 'Select replacement'
                      : task?.state === 'Blocked'
                        ? 'Reassign work'
                        : 'Assign task'}
                  </button>
                )}
              </div>
            </div>
          )
        )}
      </div>
      {decision && (
        <AssignmentDialog
          report={report}
          issue={issue}
          decision={decision}
          close={() => setDecision(undefined)}
        />
      )}
    </Panel>
  );
}

function AssignmentDialog({
  report,
  issue,
  decision,
  close,
}: {
  report: Report;
  issue: Issue;
  decision: { kind: Decision; taskId?: string };
  close: () => void;
}) {
  const store = useStore();
  const action = useAction();
  const [team, setTeam] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [reason, setReason] = useState('');
  const { kind, taskId } = decision;
  const selectCrew = kind === 'assign' || kind === 'replace';
  const blocked = taskFor(store.db, issue)?.state === 'Blocked';
  const needsReason =
    kind === 'revoke' ||
    kind === 'replace' ||
    (kind === 'assign' && (issue.dispatch?.state === 'held' || blocked));
  const titles = {
    assign: 'Confirm assignment',
    replace: 'Reassign work',
    revoke: 'Revoke assignment',
    release: 'Release hold',
  };
  const actions = {
    assign: 'Confirm assignment',
    replace: 'Confirm reassignment',
    revoke: 'Confirm revocation',
    release: 'Release for dispatch',
  };
  const messages = {
    assign: 'Task assigned.',
    replace: 'Task reassigned.',
    revoke: 'Assignment revoked. The complaint is on hold.',
    release: 'Hold released.',
  };
  const options = availableVehicles(store.db, issue.area);
  function save() {
    return action.run(
      async () => {
        if (kind === 'revoke')
          return store.write(revokeAssignment(report.id, taskId!, reason));
        if (kind === 'release')
          return store.write(releaseAssignment(report.id));
        await store.write(
          assignTask(report.id, team, vehicle, {
            replace: kind === 'replace' ? taskId : undefined,
            reason,
          }),
        );
      },
      close,
      messages[kind],
    );
  }
  return (
    <Dialog title={titles[kind]} onClose={close} busy={action.busy}>
      <form noValidate className="stack" onSubmit={submit(save)}>
        <p>
          {report.id} · {streetLabel(report.streetId)}
          {taskId && ' · ' + taskId}
        </p>
        {kind === 'revoke' && (
          <p>
            The crew loses access to work on this task, and the complaint moves
            to On hold.
          </p>
        )}
        {kind === 'release' && (
          <p>
            The demo will try to dispatch this complaint. If resources are
            unavailable, it will wait for assignment.
          </p>
        )}
        {selectCrew && (
          <>
            <Field id="assignmentTeam" label="Available crew">
              <select
                id="assignmentTeam"
                value={team}
                onChange={(e) => {
                  setTeam(e.target.value);
                  setVehicle('');
                }}
              >
                <option value="">Choose a crew</option>
                {store.db.crews
                  .filter((crew) =>
                    options.some((option) => option.teamId === crew.id),
                  )
                  .map((crew) => (
                    <option key={crew.id} value={crew.id}>
                      {crew.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field id="assignmentVehicle" label="Available vehicle">
              <select
                id="assignmentVehicle"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
              >
                <option value="">Choose a vehicle</option>
                {options
                  .filter((option) => option.teamId === team)
                  .map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.id} · {option.capacity} kg
                    </option>
                  ))}
              </select>
            </Field>
          </>
        )}
        {needsReason && (
          <Field
            id="assignmentReason"
            label="Reason"
            hint="Admin only · 5–250 characters"
            error={action.fields.assignmentReason}
          >
            <textarea
              {...fieldProps(
                'assignmentReason',
                action.fields.assignmentReason,
                true,
              )}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
        )}
        <ErrorBox
          message={
            action.error ||
            (selectCrew && !options.length
              ? 'No eligible crew and vehicle are available for this area.'
              : '')
          }
        />
        <div className="actions">
          <button
            type="button"
            className="secondary"
            disabled={action.busy}
            onClick={close}
          >
            Cancel
          </button>
          <button
            className="primary"
            disabled={action.busy || (selectCrew && (!team || !vehicle))}
          >
            {action.busy ? 'Saving…' : actions[kind]}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
