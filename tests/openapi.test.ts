import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { z } from 'zod'
import { routes } from '../src/services/adapters/api/routes'

const source = readFileSync(new URL('../docs/openapi.yaml', import.meta.url), 'utf8')
const document: unknown = parse(source, { uniqueKeys: true })
const record = z.record(z.string(), z.unknown())
const ref = z.object({ $ref: z.string().startsWith('#/components/') })
const parameter = z.object({
  name: z.string(),
  in: z.enum(['path', 'header', 'query']),
  required: z.boolean(),
  schema: record,
})
const content = z.record(z.string(), z.object({ schema: record }))
const security = z.array(z.record(z.string(), z.array(z.string())))
const response = z.object({
  description: z.string().min(1),
  content: content.optional(),
  headers: record.optional(),
})
const operation = z.object({
  operationId: z.string().min(1),
  security: security.optional(),
  parameters: z.array(z.union([ref, parameter])).default([]),
  requestBody: z.object({ required: z.literal(true), content }).optional(),
  responses: z.record(z.string(), z.union([ref, response])),
})
const api = z
  .object({
    openapi: z.string().regex(/^3\.1\.\d+$/),
    info: z.object({ title: z.string().min(1), version: z.string().min(1) }),
    security,
    paths: z.record(z.string().startsWith('/'), z.record(z.string(), operation)),
    components: z.object({
      parameters: z.record(z.string(), parameter),
      responses: z.record(z.string(), response),
      securitySchemes: z.record(z.string(), record),
      schemas: z.record(z.string(), record),
    }),
  })
  .parse(document)

function resolve(pointer: string) {
  if (!pointer.startsWith('#/components/')) throw new Error('Expected internal reference ' + pointer)
  let current = document
  for (const token of pointer.slice(2).split('/')) {
    const key = decodeURIComponent(token).replace(/~1/g, '/').replace(/~0/g, '~')
    if (!current || typeof current !== 'object' || !Object.hasOwn(current, key))
      throw new Error('Broken OpenAPI reference ' + pointer)
    current = (current as Record<string, unknown>)[key]
  }
  return record.parse(current)
}

function validateTree(node: unknown) {
  if (!node || typeof node !== 'object') return
  if ('$ref' in node) resolve(ref.parse(node).$ref)
  if ('type' in node && !('in' in node || 'scheme' in node)) {
    const types = Array.isArray(node.type) ? node.type : [node.type]
    for (const type of types) {
      // A properties map can also contain a field named "type".
      if (type && typeof type === 'object') continue
      expect(['object', 'array', 'string', 'integer', 'number', 'null', 'boolean']).toContain(type)
      if (type === 'array') expect(node).toHaveProperty('items')
    }
  }
  if ('pattern' in node && typeof node.pattern === 'string') new RegExp(node.pattern, 'u')
  if ('properties' in node && 'required' in node && Array.isArray(node.required)) {
    const keys = Object.keys(record.parse(node.properties))
    expect(keys).toEqual(expect.arrayContaining(node.required))
    expect(new Set(node.required).size).toBe(node.required.length)
  }
  for (const [key, child] of Object.entries(node)) {
    if (['oneOf', 'allOf', 'anyOf', 'enum', 'prefixItems'].includes(key))
      expect(Array.isArray(child) && child.length > 0, key).toBe(true)
    validateTree(child)
  }
}

const operations = Object.entries(api.paths).flatMap(([path, item]) =>
  Object.entries(item).map(([method, op]) => ({
    path,
    method,
    ...op,
    parameters: op.parameters.map((p) => ('$ref' in p ? parameter.parse(resolve(p.$ref)) : p)),
  })),
)

describe('OpenAPI 3.1 contract', () => {
  it('resolves every internal reference and checks schema structure', () => {
    validateTree(document)
    expect(api.components.schemas.DecimalString).toMatchObject({
      type: 'string',
      pattern: expect.any(String),
    })
    expect(api.components.schemas.RialAmount).toMatchObject({
      type: 'integer',
      maximum: Number.MAX_SAFE_INTEGER,
    })
  })

  it('matches adapter operations exactly with unique IDs and complete path bindings', () => {
    const registry = Object.fromEntries(
      operations.map(({ operationId, method, path }) => [operationId, [method, path]]),
    )
    expect(Object.keys(registry)).toHaveLength(operations.length)
    expect(registry).toEqual(routes)
    for (const op of operations) {
      const params = op.parameters
      const pathParameters = params.filter((p) => p.in === 'path')
      expect(
        pathParameters.every((p) => p.required),
        op.operationId,
      ).toBe(true)
      const names = pathParameters.map((p) => p.name)
      expect(names.sort(), op.operationId).toEqual(
        [...op.path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]).sort(),
      )
      expect(new Set(params.map((p) => p.in + '.' + p.name)).size, op.operationId).toBe(params.length)
    }
  })

  it('protects business operations with bearer auth and uses a cookie only for refresh and logout', () => {
    expect(api.components.securitySchemes.bearer).toMatchObject({ type: 'http', scheme: 'bearer' })
    expect(api.components.securitySchemes.refreshCookie).toMatchObject({
      type: 'apiKey',
      in: 'cookie',
      name: 'mehregan_refresh',
    })
    for (const op of operations) {
      const cookie = ['refresh', 'logout'].includes(op.operationId)
      const anonymous = ['login', 'requestPasswordReset'].includes(op.operationId)
      expect(op.security ?? api.security, op.operationId).toEqual(
        anonymous ? [] : cookie ? [{ refreshCookie: [] }] : [{ bearer: [] }],
      )
      if (cookie || op.operationId === 'login') {
        const success = response.parse(op.responses['200'] ?? op.responses['204'])
        expect(success.headers?.['Set-Cookie']).toMatchObject({
          description: expect.stringMatching(/HttpOnly.*Secure.*SameSite/),
        })
      }
    }
    expect(api.components.schemas.Token).toMatchObject({
      required: ['accessToken'],
      additionalProperties: false,
    })
  })

  it('keeps passwords write-only and excludes private account data from public schemas and snapshots', () => {
    expect(source).not.toMatch(/passwordHash|passwordSalt|refreshToken|Mehregan@1405|\/demo\/|data:image/i)
    expect(api.components.schemas.User).toMatchObject({
      additionalProperties: false,
      required: expect.arrayContaining(['id', 'fullName', 'roleIds']),
    })
    for (const [name, schema] of Object.entries(api.components.schemas)) {
      if (!schema.properties) continue
      for (const [key, field] of Object.entries(record.parse(schema.properties))) {
        if (!['password', 'newPassword', 'currentPassword'].includes(key)) continue
        expect(['Login', 'PasswordChange', 'PasswordReset', 'CreateUserInput']).toContain(name)
        expect(field).toMatchObject({ writeOnly: true })
      }
    }
  })

  it('requires replay and concurrency guards for transactional operations', () => {
    const reads = [
      'login',
      'logout',
      'refresh',
      'requestPasswordReset',
      'parseWbs',
      'exportBoq',
      'exportCatalogBoq', 'previewCatalogSetup', 'previewCatalogBoq',
      'parseBoq',
      'previewOptimization',
      'checkConsumption',
      'reviewVariance',
      'exportStatementsExcel',
      'pollEvents',
      'importSnapshot',
    ]
    const versioned = [
      'saveCatalogSetup', 'publishCatalogSetup', 'updateCatalogGate',
      'importWbs',
      'parseBoq',
      'createProject',
      'publishProject',
      'saveGantt',
      'previewOptimization',
      'publishSchedule',
      'referPurchase',
      'saveOrder',
      'receivePurchase',
      'reviewReport',
      'resolveVariance',
      'recordAsBuilt',
      'upsertStatementDeduction',
      'finalizeStatements',
    ]
    for (const op of operations) {
      const headers = op.parameters.filter((p) => p.in === 'header')
      if (op.method !== 'get' && !reads.includes(op.operationId))
        expect(headers, op.operationId).toContainEqual(
          expect.objectContaining({ name: 'Idempotency-Key', required: true }),
        )
      if (versioned.includes(op.operationId))
        expect(headers, op.operationId).toContainEqual(
          expect.objectContaining({ name: 'If-Match', required: true }),
        )
      if (['saveDraft', 'submitReport'].includes(op.operationId))
        expect(headers, op.operationId).toContainEqual(
          expect.objectContaining({ name: 'If-Match', required: false }),
        )
    }
  })

  it('requires a revision-bound BOQ dry run and matrix metadata on every draft submission', () => {
    const matrix = { required: expect.arrayContaining(['selectionHash', 'matrixRevision']) }
    for (const id of ['createProject', 'publishProject', 'exportBoq']) {
      const op = operations.find((entry) => entry.operationId === id)!
      expect(op.requestBody?.content['application/json']?.schema, id).toMatchObject(matrix)
    }
    const preview = operations.find((entry) => entry.operationId === 'parseBoq')!
    expect(preview.parameters).toContainEqual({
      name: 'dryRun',
      in: 'query',
      required: true,
      schema: { type: 'boolean', const: true },
    })
    expect(preview.parameters.some((p) => p.name === 'Idempotency-Key')).toBe(false)
    expect(preview.requestBody?.content['multipart/form-data']?.schema).toMatchObject({
      required: ['file', 'project'],
      properties: {
        project: {
          type: 'string',
          contentMediaType: 'application/json',
          contentSchema: { $ref: '#/components/schemas/Project', ...matrix },
        },
      },
    })
    expect(response.parse(preview.responses['200']).content?.['application/json']?.schema).toEqual({
      type: 'array',
      items: { $ref: '#/components/schemas/BoqChange' },
    })
  })

  it('keeps template and sparse execution identities separate and legacy projects readable', () => {
    const schemas = api.components.schemas
    expect(schemas.Project).toMatchObject({
      properties: {
        selectionHash: { type: 'string', pattern: '^[a-f0-9]{64}$' },
        matrixRevision: { type: 'integer', minimum: 1 },
        boq: { items: { $ref: '#/components/schemas/BoqLine' } },
        boqOverrides: { items: { $ref: '#/components/schemas/BoqOverride' } },
      },
    })
    for (const key of ['selectionHash', 'matrixRevision', 'boqOverrides'])
      expect(schemas.Project?.required).not.toContain(key)
    expect(schemas.UnitSpace).toMatchObject({
      properties: { sortOrder: { type: 'integer', minimum: 0 }, wbsItemIds: { uniqueItems: true } },
    })
    expect(schemas.BoqLine?.required).toEqual(['unitTypeId', 'spaceId', 'wbsItemId', 'quantity'])
    expect(schemas.BoqOverride).toMatchObject({
      required: ['floorId', 'unitId', 'spaceId', 'wbsItemId', 'quantity'],
      properties: { quantity: { $ref: '#/components/schemas/Quantity' } },
    })
    expect(schemas.SetupVersion).toMatchObject({ minimum: 1, maximum: 8 })
    expect(schemas.Snapshot).toMatchObject({
      properties: { version: { const: 1 }, setupVersion: { $ref: '#/components/schemas/SetupVersion' } },
    })
  })

  it('defines typed success payloads, multipart imports, binary workbooks and Persian error responses', () => {
    const xlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    expect(api.components.schemas.ApiError).toMatchObject({
      required: ['code', 'message'],
      properties: { fieldErrors: expect.any(Object), details: expect.any(Object) },
    })
    expect(api.components.responses.Failure?.content?.['application/json']?.schema).toEqual({
      $ref: '#/components/schemas/ApiError',
    })
    for (const op of operations) {
      const binary = ['exportWbs', 'exportBoq', 'exportStatementsExcel', 'exportCatalogBoq'].includes(op.operationId)
      const multipart = ['parseWbs', 'parseBoq', 'uploadMedia', 'previewCatalogBoq'].includes(op.operationId)
      if (multipart || op.requestBody)
        expect(
          op.requestBody?.content[multipart ? 'multipart/form-data' : 'application/json'],
          op.operationId,
        ).toBeDefined()
      if (op.responses['204']) expect(op.responses['204']).not.toHaveProperty('content')
      else
        expect(
          response.parse(op.responses[op.operationId === 'createCatalogProject' ? '201' : '200']).content?.[binary ? xlsx : 'application/json'],
          op.operationId,
        ).toBeDefined()
      for (const code of ['400', '401', '403', '404', '409', '422', '429', '5XX'])
        expect(op.responses[code], op.operationId).toEqual({ $ref: '#/components/responses/Failure' })
    }
  })
})
