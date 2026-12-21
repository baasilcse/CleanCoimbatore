import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  type ReactNode,
} from 'react';
import { seed } from '../mocks/seed';
import type { Database, Persona, Photo, Scenario } from '../domain/model';
import {
  requireRule,
  retryPendingAssignments,
  saveError,
  type MockService,
} from '../services/mock';

const key = 'waste.ui.v1';
const sessionKey = 'waste.ui.session';
type Snapshot = { db: Database; storage: 'ok' | 'temporary' | 'corrupt' };
function saveSession(id: string | null, resetId?: string) {
  try {
    sessionStorage.setItem(sessionKey, JSON.stringify({ id, resetId }));
  } catch {
    /* Keep the active persona in memory when tab storage is blocked. */
  }
}
function restoreSession(): Snapshot {
  const snapshot = restore();
  try {
    const raw = sessionStorage.getItem(sessionKey);
    if (raw) {
      const { id, resetId } = JSON.parse(raw);
      snapshot.db.sessionId =
        resetId === snapshot.db.resetId &&
        snapshot.db.people.some((person) => person.id === id)
          ? id
          : null;
    }
  } catch {
    /* The demo can start without a persisted persona. */
  }
  return snapshot;
}
function restore(): Snapshot {
  let raw: string | null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return { db: seed(), storage: 'temporary' };
  }
  if (!raw) return { db: seed(), storage: 'ok' };
  try {
    const db = JSON.parse(raw) as Database;
    const seeded = seed();
    const arrayKeys = [
      'people',
      'crews',
      'vehicles',
      'reports',
      'issues',
      'visits',
      'tasks',
      'routes',
      'alerts',
    ] as const;
    if (
      db.version !== 1 ||
      typeof db.clock !== 'string' ||
      Number.isNaN(Date.parse(db.clock)) ||
      typeof db.settings?.name !== 'string' ||
      !['North', 'East', 'South'].includes(db.settings.area) ||
      !Object.keys(seeded.scenario).every(
        (flag) => typeof db.scenario?.[flag as keyof Scenario] === 'boolean',
      ) ||
      !arrayKeys.every(
        (name) =>
          Array.isArray(db[name]) &&
          db[name].every((record) => record && typeof record.id === 'string'),
      ) ||
      !db.issues.every((issue) => Array.isArray(issue.events)) ||
      !db.reports.every(
        (report) =>
          db.issues.some((issue) => issue.id === report.issueId) &&
          typeof report.created === 'string',
      ) ||
      (db.sessionId !== null &&
        !db.people.some((person) => person.id === db.sessionId))
    )
      throw new Error();
    return { db, storage: 'ok' };
  } catch {
    return { db: seed(), storage: 'corrupt' };
  }
}
function persist(snapshot: Snapshot, db: Database): Snapshot {
  if (snapshot.storage === 'corrupt') return { ...snapshot, db };
  try {
    localStorage.setItem(key, JSON.stringify({ ...db, sessionId: null }));
    return { db, storage: 'ok' };
  } catch {
    return { db, storage: 'temporary' };
  }
}
type Store = MockService &
  Snapshot & {
    person?: Persona;
    session: (id: string | null) => void;
    scenario: (scenario: Partial<Scenario>) => Promise<void>;
    advanceClock: (minutes: number) => void;
    savePhoto: (photo: Photo, file?: File) => void;
    photoFile: (id: string) => File | undefined;
    flash: string;
    announce: (message: string) => void;
  };
const StoreContext = createContext<Store | undefined>(undefined);
export function Provider({ children }: { children: ReactNode }) {
  const [snapshot, replace] = useReducer(
    (_: Snapshot, next: Snapshot) => next,
    undefined,
    restoreSession,
  );
  const [flash, announce] = useReducer((_: string, next: string) => next, '');
  const current = useRef(snapshot);
  const photos = useRef(new Map<string, File>());
  const generation = useRef(0);
  const read = useCallback(async () => {
    if (current.current.db.scenario.slow)
      await new Promise((resolve) => setTimeout(resolve, 550));
    return current.current.db;
  }, []);
  const publish = useCallback((next: Snapshot) => {
    current.current = next;
    replace(next);
  }, []);
  const refresh = useCallback(() => {
    if (current.current.storage !== 'ok') return current.current;
    const latest = restore();
    latest.db.sessionId = null;
    const sessionId = current.current.db.sessionId;
    if (latest.db.resetId !== current.current.db.resetId) {
      generation.current++;
      photos.current.clear();
      saveSession(null, latest.db.resetId);
    } else if (latest.db.people.some((person) => person.id === sessionId)) {
      latest.db.sessionId = sessionId;
    }
    return latest;
  }, []);
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (
        event.storageArea === localStorage &&
        (event.key === key || event.key === null)
      )
        publish(refresh());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [publish, refresh]);
  const update = (db: Database) => publish(persist(current.current, db));
  // A stale screen must validate against the current shared record under the
  // same lock as revocation and reassignment.
  const locked = <T,>(action: () => T): Promise<T> =>
    navigator.locks
      ? navigator.locks.request(key, action)
      : Promise.resolve().then(action);
  const value: Store = {
    ...snapshot,
    flash,
    announce,
    person: snapshot.db.people.find(
      (person) => person.id === snapshot.db.sessionId,
    ),
    read,
    async write(change) {
      const token = generation.current;
      await new Promise((resolve) =>
        setTimeout(resolve, current.current.db.scenario.slow ? 700 : 60),
      );
      return locked(() => {
        const latest = refresh();
        requireRule(
          token === generation.current,
          'The demo account changed. Please reopen this action.',
        );
        const db = structuredClone(latest.db);
        if (db.scenario.fail) {
          db.scenario.fail = false;
          update(db);
          throw new Error(saveError);
        }
        db.clock = new Date(Date.parse(db.clock) + 60000).toISOString();
        const result = change(db);
        if (db.sessionId !== latest.db.sessionId) {
          generation.current++;
          saveSession(db.sessionId, db.resetId);
        }
        update(db);
        return result;
      });
    },
    session(id) {
      generation.current++;
      announce('');
      const latest = refresh();
      saveSession(id, latest.db.resetId);
      publish({ ...latest, db: { ...latest.db, sessionId: id } });
    },
    scenario(scenario) {
      return locked(() => {
        const db = structuredClone(refresh().db);
        const wasUnavailable = db.scenario.noVehicle;
        db.scenario = { ...db.scenario, ...scenario };
        db.clock = new Date(Date.parse(db.clock) + 60000).toISOString();
        if (wasUnavailable && !db.scenario.noVehicle)
          retryPendingAssignments(db);
        update(db);
      });
    },
    advanceClock(minutes) {
      void locked(() => {
        const db = refresh().db;
        if (
          !db.people.some(
            (person) => person.role === 'admin' && person.id === db.sessionId,
          ) ||
          !Number.isInteger(minutes) ||
          minutes < 1 ||
          minutes > 1440
        )
          return;
        update({
          ...db,
          clock: new Date(Date.parse(db.clock) + minutes * 60000).toISOString(),
        });
      });
    },
    resetDemo() {
      return locked(() => {
        generation.current++;
        photos.current.clear();
        const db = { ...seed(), resetId: crypto.randomUUID() };
        saveSession(null, db.resetId);
        publish(persist({ db, storage: 'ok' }, db));
        announce('Demo restored to its original records.');
      });
    },
    savePhoto(photo, file) {
      if (file) photos.current.set(photo.id, file);
    },
    photoFile(id) {
      return photos.current.get(id);
    },
  };
  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}
export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('Demo store is unavailable.');
  return store;
}
