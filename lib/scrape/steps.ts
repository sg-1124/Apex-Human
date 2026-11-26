/**
 * The live step log of a job, stored in `jobs.result.steps` (docs/01-prd.md §7.3).
 * Writes go one at a time, in order. The writer is passed in, so this file has no database code.
 */

export type StepItemKind = "source" | "dropped" | "done" | "failed";
export type StepItem = { title: string; meta: string; url?: string; kind: StepItemKind };
export type Step = {
  id: string;
  status: "active" | "done";
  label: string;
  detail?: string;
  items?: StepItem[];
  more?: number;
};

export const MAX_STEP_ITEMS = 8;

export type StepLog = {
  start: (id: string, label: string, detail?: string) => void;
  done: (id: string, label?: string, detail?: string) => void;
  item: (id: string, item: StepItem) => void;
  steps: () => Step[];
  /** Waits for every write so far. */
  flush: () => Promise<void>;
};

export function createStepLog(write: (steps: Step[]) => Promise<void>, initial: Step[] = []): StepLog {
  const steps: Step[] = initial.map((s) => ({ ...s }));
  let chain: Promise<void> = Promise.resolve();

  const save = () => {
    const snapshot = steps.map((s) => ({ ...s, items: s.items ? [...s.items] : undefined }));
    chain = chain.then(() => write(snapshot)).catch(() => {});
  };
  const find = (id: string) => steps.find((s) => s.id === id);

  return {
    start(id, label, detail) {
      const s = find(id);
      if (s) Object.assign(s, { status: "active", label, detail });
      else steps.push({ id, status: "active", label, ...(detail ? { detail } : {}) });
      save();
    },
    done(id, label, detail) {
      const s = find(id);
      if (!s) steps.push({ id, status: "done", label: label ?? id, ...(detail ? { detail } : {}) });
      else {
        s.status = "done";
        if (label) s.label = label;
        if (detail !== undefined) s.detail = detail;
      }
      save();
    },
    item(id, item) {
      const s = find(id);
      if (!s) return;
      const items = (s.items ??= []);
      if (items.length < MAX_STEP_ITEMS) items.push(item);
      else s.more = (s.more ?? 0) + 1;
      save();
    },
    steps: () => steps,
    flush: () => chain,
  };
}
