import {
  ArrowLeft,
  CalendarClock,
  Check,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  CircleDot,
  Clock3,
  Image,
  MapPin,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import {
  formatDate,
  formatTime,
  photoError,
  streetLabel,
  windowLabel,
  type Event,
  type Photo,
  type Visit,
} from '../domain/model';
import { useStore } from '../app/store';
import { FormError, ResourceError } from '../services/mock';
import styles from './ui.module.css';

export function Page({
  eyebrow,
  title,
  description,
  action,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className={styles.pageHeading}>
        <div>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h1 tabIndex={-1}>{title}</h1>
          {description && <p className="muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </>
  );
}
export function Panel({
  title,
  caption,
  action,
  children,
  className = '',
}: {
  title?: string;
  caption?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={title ? headingId : undefined}
      className={`${styles.panel} ${className}`}
    >
      {(title || action) && (
        <div className={styles.panelHead}>
          <div>
            {title && <h2 id={headingId}>{title}</h2>}
            {caption && <p className="muted">{caption}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
export function Badge({ value }: { value: string }) {
  const tone =
    /resolved|complete|available|verified/i.test(value) &&
    !/unavailable|unverified/i.test(value)
      ? 'green'
      : /blocked|urgent|unavailable|error|revoked/i.test(value)
        ? 'red'
        : /under review|needs verification|awaiting assignment|on hold|reassigned/i.test(
              value,
            )
          ? 'amber'
          : /assigned|upcoming|scheduled/i.test(value)
            ? 'blue'
            : /in progress|open/i.test(value)
              ? 'teal'
              : 'gray';
  const Icon =
    tone === 'green'
      ? CircleCheck
      : tone === 'red'
        ? CircleAlert
        : tone === 'amber'
          ? Clock3
          : tone === 'blue'
            ? CalendarClock
            : tone === 'teal'
              ? Play
              : CircleDot;
  return (
    <span className={`${styles.badge} ${styles[tone]}`}>
      <Icon size={14} aria-hidden="true" />
      {value}
    </span>
  );
}
export function Empty({
  title = 'Nothing here yet',
  text,
  action,
}: {
  title?: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      <span className="iconBox">
        <CircleDot size={23} aria-hidden="true" />
      </span>
      <h3>{title}</h3>
      <p className="muted">{text}</p>
      {action}
    </div>
  );
}
export function Back({
  to,
  children = 'Back',
}: {
  to: string;
  children?: ReactNode;
}) {
  return (
    <Link className={styles.back} to={to}>
      <ArrowLeft size={17} aria-hidden="true" />
      {children}
    </Link>
  );
}
export function Row({
  to,
  title,
  detail,
  end,
}: {
  to?: string;
  title: string;
  detail?: ReactNode;
  end?: ReactNode;
}) {
  const inner = (
    <>
      <span className={styles.rowText}>
        <strong>{title}</strong>
        {detail && <span className="muted small">{detail}</span>}
      </span>
      {end && <span className={styles.rowEnd}>{end}</span>}
      {to && <ChevronRight size={17} aria-hidden="true" />}
    </>
  );
  return to ? (
    <Link to={to} className={styles.row}>
      {inner}
    </Link>
  ) : (
    <div className={styles.row}>{inner}</div>
  );
}
export function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <small id={id + '-hint'}>{hint}</small>}
      {error && (
        <small className="error" role="alert" id={id + '-error'}>
          {error}
        </small>
      )}
    </div>
  );
}
export const fieldProps = (id: string, error?: string, hasHint = false) => ({
  id,
  name: id,
  'aria-invalid': error ? true : undefined,
  'aria-describedby': error
    ? id + '-error'
    : hasHint
      ? id + '-hint'
      : undefined,
});
export function focusError(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}
export function ErrorBox({
  message,
  taskId,
}: {
  message?: string;
  taskId?: string;
}) {
  if (!message) return null;
  return (
    <div className="notice errorNotice" role="alert">
      <CircleAlert size={19} aria-hidden="true" />
      <span>
        {message}
        {taskId && (
          <>
            {' '}
            <Link to={'/admin/monitoring?task=' + taskId}>
              Inspect {taskId}
            </Link>
          </>
        )}
      </span>
    </div>
  );
}
export function useAction() {
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [taskId, setTaskId] = useState<string>();
  const store = useStore();
  const clear = () => {
    setFields({});
    setError('');
    setTaskId(undefined);
  };
  async function run<T>(
    operation: () => Promise<T>,
    onSuccess?: (result: T) => void,
    message?: string,
  ) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    clear();
    try {
      const result = await operation();
      onSuccess?.(result);
      if (message) store.announce(message);
    } catch (caught) {
      if (caught instanceof FormError) {
        setFields(caught.fields);
        focusError(Object.keys(caught.fields)[0]);
      } else {
        setError(
          caught instanceof Error
            ? caught.message
            : 'We couldn’t save this change. Try again.',
        );
        if (caught instanceof ResourceError) setTaskId(caught.taskId);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  return { busy, error, fields, taskId, run, clear };
}
export function Dialog({
  title,
  children,
  onClose,
  busy,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    dialog.showModal();
    titleRef.current?.focus();
    return () => {
      dialog.close();
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const elements = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
          ),
        ];
        const first = elements.at(0);
        const last = elements.at(-1);
        if (
          event.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === titleRef.current)
        ) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      <div className={styles.dialogTitle}>
        <h2 id={titleId} tabIndex={-1} ref={titleRef}>
          {title}
        </h2>
        <button
          className="iconButton"
          aria-label="Close dialog"
          type="button"
          disabled={busy}
          onClick={onClose}
        >
          <X size={22} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Confirm({
  title,
  text,
  accept,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  accept: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{text}</p>
      <div className="actions">
        <button className="secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="primary" onClick={onConfirm}>
          {accept}
        </button>
      </div>
    </Dialog>
  );
}
export function FilterTabs<T extends string>({
  label,
  values,
  value,
  onChange,
}: {
  label: string;
  values: readonly T[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.tabs} role="group" aria-label={label}>
      {values.map((item) => (
        <button
          type="button"
          key={item}
          aria-pressed={item === value}
          onClick={() => onChange(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
export function ScheduleCard({
  visit,
  status,
}: {
  visit?: Visit;
  status: string;
}) {
  return (
    <div className={styles.schedule}>
      <span className="iconBox">
        <CalendarClock size={23} aria-hidden="true" />
      </span>
      <div>
        <strong>{visit ? streetLabel(visit.streetId) : status}</strong>
        {visit && (
          <p className="muted small">
            {formatDate(visit.date)} · {windowLabel(visit)}
            {visit.log ? ' · Recorded ' + formatTime(visit.log.at) : ''}
          </p>
        )}
      </div>
      {visit && <Badge value={status} />}
    </div>
  );
}
export function MapPlaceholder() {
  return (
    <div className={styles.mapPlaceholder}>
      <MapPin size={24} aria-hidden="true" />
      <span>Map preview unavailable</span>
    </div>
  );
}
export function Timeline({ events }: { events: Event[] }) {
  return (
    <ol className={styles.timeline}>
      {events.map((event) => (
        <li key={event.id}>
          <span className={styles.timelineIcon}>
            <Check size={14} aria-hidden="true" />
          </span>
          <div>
            {event.status && <Badge value={event.status} />}
            <p>{event.message}</p>
            <small>
              {formatDate(event.at)} · {formatTime(event.at)}
            </small>
          </div>
        </li>
      ))}
    </ol>
  );
}
export function usePhotoUrl(file?: File) {
  const [preview, setPreview] = useState<{ file: File; url: string }>();
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return preview?.file === file ? preview?.url : undefined;
}
export function PhotoView({
  photo,
  file,
  label = 'Report attachment',
}: {
  photo?: Photo;
  file?: File;
  label?: string;
}) {
  const store = useStore();
  const url = usePhotoUrl(
    file ?? (photo ? store.photoFile(photo.id) : undefined),
  );
  if (!photo) return <p className="muted small">No photo attached.</p>;
  return (
    <div className={styles.photo}>
      {url ? (
        <img src={url} alt={label} />
      ) : (
        <span className="notice">
          <Image size={18} aria-hidden="true" />
          Photo preview expired
        </span>
      )}
      <small>{photo.name}</small>
    </div>
  );
}
export function PhotoInput({
  id,
  file,
  onChange,
  error,
  onError,
}: {
  id: string;
  file?: File;
  onChange: (file?: File) => void;
  error?: string;
  onError: (error: string) => void;
}) {
  const url = usePhotoUrl(file);
  return (
    <div className={styles.field}>
      <label htmlFor={id}>Optional photo</label>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        {...fieldProps(id, error, true)}
        onChange={(event) => {
          const candidate = event.target.files?.[0];
          event.target.value = '';
          if (candidate) {
            const problem = photoError(candidate);
            onError(problem);
            if (!problem) onChange(candidate);
          }
        }}
      />
      <small id={id + '-hint'}>
        JPEG, PNG or WebP · Up to 5 MB. Choose another file to replace it.
      </small>
      {error && (
        <small id={id + '-error'} className="error" role="alert">
          {error}
        </small>
      )}
      {file && (
        <div className={styles.photo}>
          {url && <img src={url} alt="Selected photo preview" />}
          <small>{file.name}</small>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              onChange();
              onError('');
            }}
          >
            <Trash2 size={16} />
            Remove photo
          </button>
        </div>
      )}
    </div>
  );
}
export const photoMetadata = (file?: File): Photo | undefined =>
  file
    ? {
        id: crypto.randomUUID(),
        name: file.name,
        size: file.size,
        type: file.type,
      }
    : undefined;
export const submit = (callback: () => void) => (event: FormEvent) => {
  event.preventDefault();
  callback();
};
export function AddButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="primary" type="button" onClick={onClick}>
      <Plus size={19} aria-hidden="true" />
      {children}
    </button>
  );
}
