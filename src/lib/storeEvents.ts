type StoreListener = () => void;

const listeners = new Set<StoreListener>();

export function subscribeStoreUpdates(listener: StoreListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyStoreUpdated(): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener();
    } catch {
      // Ignore individual subscriber errors
    }
  }
}
