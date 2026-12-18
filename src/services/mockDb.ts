import { seedData, type DemoData } from './seedData'
const key = 'mehregan.demo.v1'
function restore(): DemoData {
  try {
    const raw = globalThis.localStorage?.getItem(key)
    if (raw) {
      const data = JSON.parse(raw)
      if (data?.projects?.length && data.users?.length && data.roles?.length) return data
    }
  } catch {
    /* Storage may be disabled. */
  }
  return seedData()
}
let state = restore()
function commit(next: DemoData) {
  state = next
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(state))
  } catch {
    /* In-memory fallback */
  }
}
export async function resetDemoData() {
  commit(seedData())
}
export async function read<K extends keyof DemoData>(domain: K): Promise<DemoData[K]> {
  return structuredClone(state[domain])
}
export async function save<K extends keyof DemoData>(domain: K, value: DemoData[K]) {
  commit({ ...state, [domain]: JSON.parse(JSON.stringify(value)) })
  return read(domain)
}
