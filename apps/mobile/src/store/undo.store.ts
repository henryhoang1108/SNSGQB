import { create } from "zustand";

/**
 * Undo and redo for destructive actions (delete post, delete comment, recall/hide message, hide conversation,
 * and local edits such as removing a question or an option from a draft).
 * The item disappears at once, but the request is only sent after a short grace period. Undo inside
 * that window simply cancels the request, so nothing ever has to be restored on the server.
 */
export const UNDO_WINDOW_MS = 5000;

export type UndoAction = {
  /** What is being hidden, e.g. "post:12", "comment:7", "message:31", "conversation:4". */
  key: string;
  /** Shown in the bar: "Đã xóa bài viết". */
  label: string;
  /** Sends the real request. Resolve true when it succeeded. */
  commit: () => Promise<boolean>;
  /** Called after the user undoes, e.g. to scroll back or restore local state. */
  onUndo?: () => void;
  /** Called when the user redoes after an undo, e.g. to remove the local item again. */
  onRedo?: () => void;
  /** Called when the request failed, with the item shown again. */
  onFail?: () => void;
};
type Pending = UndoAction & { id: number; deadline: number };
type State = {
  /** The action that can still be undone; only one at a time, like a mail app. */
  pending: Pending | null;
  /** The action just undone, which can be redone for a few seconds. */
  undone: Pending | null;
  /** Items hidden from lists: waiting for the grace period or for the request to finish. */
  hidden: Record<string, true>;
};

export const useUndoStore = create<State>(() => ({ pending: null, undone: null, hidden: {} }));
let seq = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let redoTimer: ReturnType<typeof setTimeout> | null = null;

function clearRedo() {
  if (redoTimer) { clearTimeout(redoTimer); redoTimer = null; }
  if (useUndoStore.getState().undone) useUndoStore.setState({ undone: null });
}

function show(key: string, value: boolean) {
  useUndoStore.setState(state => {
    const hidden = { ...state.hidden };
    if (value) hidden[key] = true; else delete hidden[key];
    return { hidden };
  });
}

function send(action: Pending) {
  // Keep the item hidden until the request settles, so it does not flash back in before the list refreshes.
  void action.commit().then(ok => ok, () => false).then(ok => {
    show(action.key, false);
    if (!ok) action.onFail?.();
  });
}

/** Hide the item now and send the request when the undo window closes. */
export function scheduleUndoable(action: UndoAction, windowMs = UNDO_WINDOW_MS) {
  flushUndo(); // A second destructive action makes the first one final.
  clearRedo();
  seq += 1;
  const pending: Pending = { ...action, id: seq, deadline: Date.now() + windowMs };
  show(action.key, true);
  useUndoStore.setState({ pending });
  timer = setTimeout(() => { if (useUndoStore.getState().pending?.id === pending.id) flushUndo(); }, windowMs);
}

/** Send the pending request now (window closed, app went to the background, or another action came). */
export function flushUndo() {
  if (timer) { clearTimeout(timer); timer = null; }
  const pending = useUndoStore.getState().pending;
  if (!pending) return;
  useUndoStore.setState({ pending: null });
  send(pending);
}

/** Dismiss the bar immediately: finalizes a pending action or clears the redo prompt. */
export function dismissUndo() {
  if (useUndoStore.getState().pending) flushUndo();
  clearRedo();
}

/** Cancel the pending request and show the item again. Returns false when there was nothing to undo. */
export function undoPending(windowMs = UNDO_WINDOW_MS) {
  const pending = useUndoStore.getState().pending;
  if (!pending) return false;
  if (timer) { clearTimeout(timer); timer = null; }
  seq += 1;
  const undone: Pending = { ...pending, id: seq, deadline: Date.now() + windowMs };
  useUndoStore.setState({ pending: null, undone });
  show(pending.key, false);
  pending.onUndo?.();
  // "Làm lại" stays available for the same short window.
  redoTimer = setTimeout(() => { if (useUndoStore.getState().undone?.id === undone.id) clearRedo(); }, windowMs);
  return true;
}

/** Redo the action just undone: it is hidden again and gets a fresh undo window. */
export function redoUndone(windowMs = UNDO_WINDOW_MS) {
  const undone = useUndoStore.getState().undone;
  if (!undone) return false;
  clearRedo();
  const { id: _id, deadline: _deadline, ...action } = undone;
  action.onRedo?.();
  scheduleUndoable(action, windowMs);
  return true;
}

let localSeq = 0;
/** Undo for a change already made on this device (e.g. a question removed from a draft): nothing is sent. */
export function scheduleLocalUndo(action: { label: string; undo: () => void; redo: () => void }) {
  localSeq += 1;
  scheduleUndoable({ key: `local:${localSeq}`, label: action.label, commit: async () => true, onUndo: action.undo, onRedo: action.redo });
}

/** Drop everything without sending, e.g. on sign-out: the request would go out under no account. */
export function discardUndo() {
  if (timer) { clearTimeout(timer); timer = null; }
  if (redoTimer) { clearTimeout(redoTimer); redoTimer = null; }
  useUndoStore.setState({ pending: null, undone: null, hidden: {} });
}

/** True while the item is waiting to be deleted/hidden: lists skip it. */
export function useUndoHidden(key: string | null | undefined) {
  return useUndoStore(state => !!key && !!state.hidden[key]);
}
