import type { ApiAdapter } from '../contract'
import { account, backup } from './account'
import { planning } from './planning'
import { site, supply } from './operations'

export const http: ApiAdapter = { ...account, ...backup, ...planning, ...site, ...supply }
