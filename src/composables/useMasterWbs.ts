import { computed, ref } from 'vue'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useAuth } from '../stores/auth'
import { useUi } from '../stores/ui'
import { useDomain, domainQuery } from '../services'
import { isActivity } from '../engines/wbsRules'
import type { WbsLibrary, Discipline } from '../types/wbs'
import { searchKey } from '../utils/persian'

export function useMasterWbs() {
  const auth = useAuth(),
    ui = useUi(),
    cache = useQueryClient()
  const items = useDomain('wbs'),
    edges = useDomain('links'),
    stock = useDomain('items')
  const ready = computed(() => !!(items.data.value && edges.data.value && stock.data.value))
  const library = computed<WbsLibrary>(() => ({ wbs: items.data.value ?? [], links: edges.data.value ?? [] }))
  const inventory = computed(
    () => stock.data.value?.filter((i) => i.projectId === auth.actor.projectId) ?? [],
  )
  const chapters = computed(() => library.value.wbs.filter((i) => i.kind === 'group'))
  const activities = computed(() => library.value.wbs.filter(isActivity))
  const search = ref(''),
    filter = ref<Discipline | 'همه'>('همه')
  const tree = computed(() => {
    const key = searchKey(search.value)
    return chapters.value
      .filter((c) => filter.value === 'همه' || filter.value === c.discipline)
      .map((chapter) => ({
        chapter,
        children: activities.value.filter(
          (a) =>
            a.parentId === chapter.id &&
            [
              chapter.name,
              chapter.code,
              a.name,
              a.code,
              a.specialty,
              ...a.productivity.baseCrew.map((c) => c.trade),
            ].some((s) => searchKey(s).includes(key)),
        ),
      }))
      .filter(
        (row) =>
          row.children.length ||
          !key ||
          searchKey(row.chapter.name).includes(key) ||
          searchKey(row.chapter.code).includes(key),
      )
  })
  const access = computed(() => ({
    read: auth.can('wbs.read'),
    create: auth.can('wbs.create'),
    update: auth.can('wbs.update'),
    delete: auth.can('wbs.delete'),
  }))
  const { mutateAsync, isPending: busy } = useMutation({
    mutationFn: (operation: () => Promise<unknown>) => operation(),
    onSuccess: async () => {
      await Promise.all(
        (['wbs', 'links'] as const).map((key) =>
          cache.invalidateQueries({ queryKey: domainQuery(key).queryKey }),
        ),
      )
    },
  })
  const failure = ref('')
  async function persist(operation: () => Promise<unknown>, message: string) {
    if (busy.value) return false
    failure.value = ''
    try {
      await mutateAsync(operation)
      ui.notify(message)
      return true
    } catch (e) {
      failure.value = (e as Error).message
      return false
    }
  }
  return {
    auth,
    library,
    inventory,
    chapters,
    activities,
    search,
    filter,
    tree,
    access,
    busy,
    failure,
    persist,
    ready,
  }
}
export type MasterWbs = ReturnType<typeof useMasterWbs>
