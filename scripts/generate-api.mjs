import { copyFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createClient } from '@hey-api/openapi-ts'

const root = new URL('../', import.meta.url)
const schemaOutput = new URL('.generated-api/@typespec/json-schema/', root)
const openApiOutput = new URL('.generated-api/@typespec/openapi3/openapi.yaml', root)
const openApiDocument = new URL('docs/api/openapi.yaml', root)
const serverOutput = new URL('backend/generated/', root)
const clientOutput = new URL('src/api/generated/', root)

await mkdir(new URL('.', openApiDocument), { recursive: true })
await copyFile(openApiOutput, openApiDocument)

const input = fileURLToPath(openApiDocument)

await createClient({
  input,
  output: fileURLToPath(clientOutput),
  plugins: ['@hey-api/typescript', '@hey-api/client-fetch', '@hey-api/sdk'],
})

await createClient({
  input,
  output: { path: fileURLToPath(serverOutput), module: { extension: '.js' } },
  plugins: ['@hey-api/typescript'],
})

for (const schema of ['CreateCallType.json', 'CreateBooking.json']) {
  await copyFile(new URL(schema, schemaOutput), new URL(schema, serverOutput))
}
