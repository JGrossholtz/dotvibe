// One invocation per process. Project data arrives on stdin, never as code.
async function main() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  const handle = require(process.argv[2])
  const result = await handle(JSON.parse(Buffer.concat(chunks).toString()))
  process.stdout.write(JSON.stringify({ result: result ?? {} }))
}

main().catch(error => {
  process.stdout.write(JSON.stringify({ error: error.message || 'Plugin failed.' }))
})
