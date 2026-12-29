// The API must never connect to the LAN, nor to a port that is not on the list. Run with: npm test
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { after, before, test } from "node:test"
import { fileURLToPath } from "node:url"

const PORT = "18787"
let api

before(async () => {
  api = spawn(process.execPath, [fileURLToPath(new URL("netapi.mjs", import.meta.url))], { env: { ...process.env, NETAPI_PORT: PORT } })
  await once(api.stdout, "data") // "netapi listening on ..."
})
after(() => api.kill())

const status = async (cmd, ...args) =>
  (await fetch(`http://127.0.0.1:${PORT}/api/run`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cmd, args }) })).status

for (const [expected, ...command] of [
  [403, "cert", "192.168.1.1"],
  [403, "cert", "-p", "8443", "127.0.0.1"],
  [403, "cert", "::ffff:10.0.0.1"],
  [403, "ping", "10.0.0.1"],
  [403, "dig", "@192.168.1.1", "router.lan"],
  [400, "cert", "-p", "22", "1.1.1.1"],
  [400, "cert"],
]) {
  test(`${command.join(" ")} is refused with ${expected}`, async () => assert.equal(await status(...command), expected))
}
