// Snapshots and service results use the same JSON data model as mock storage.
export function cloneData<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value)
    } catch {
      // Vue reactive proxies contain nested Proxies that structuredClone cannot clone.
    }
  }
  return value == null ? value : JSON.parse(JSON.stringify(value))
}

export function hasOwn(value: object, key: PropertyKey) {
  return Object.prototype.hasOwnProperty.call(value, key)
}

export function openChannel(name: string) {
  try {
    if (typeof BroadcastChannel !== 'undefined') return new BroadcastChannel(name)
  } catch {
    // Storage policies can deny channel creation.
  }
  return undefined
}
