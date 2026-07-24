export interface Revision<T> {
  value: T
  revision: number
}

export interface HistoryState<T> {
  current: Revision<T>
  past: Revision<T>[]
  future: Revision<T>[]
  nextRevision: number
  savedRevision: number
}

export function createHistory<T>(initialValue: T): HistoryState<T> {
  return {
    current: { value: initialValue, revision: 0 },
    past: [],
    future: [],
    nextRevision: 1,
    savedRevision: 0,
  }
}

export function pushHistory<T>(
  history: HistoryState<T>,
  value: T,
): HistoryState<T> {
  return {
    ...history,
    current: { value, revision: history.nextRevision },
    past: [...history.past, history.current],
    future: [],
    nextRevision: history.nextRevision + 1,
  }
}

export function undoHistory<T>(
  history: HistoryState<T>,
): HistoryState<T> {
  const previous = history.past.at(-1)
  if (!previous) {
    return history
  }
  return {
    ...history,
    current: previous,
    past: history.past.slice(0, -1),
    future: [...history.future, history.current],
  }
}

export function redoHistory<T>(
  history: HistoryState<T>,
): HistoryState<T> {
  const next = history.future.at(-1)
  if (!next) {
    return history
  }
  return {
    ...history,
    current: next,
    past: [...history.past, history.current],
    future: history.future.slice(0, -1),
  }
}
