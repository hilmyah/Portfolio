// Backend of the portfolio terminal: runs a set of real network tools on the machine that hosts
// this site and streams their output back to the browser.
//
//   POST /api/run   {"cmd": "dig", "args": ["-x", "1.1.1.1", "+short"]}
//   GET  /api/health
//
// Commands: ping, dig, nslookup, host, traceroute, rdap (system binaries), whois and cert (built in).
// No dependencies; needs Node 18+. Listens on localhost only; nginx forwards /api/ here.
//
// This is not a shell. The callers are anonymous visitors, so:
//   - only the commands and options below are accepted; nothing goes through a shell
//   - every host a visitor names is resolved here first (through public resolvers, not the LAN's),
//     and private, loopback, link-local, CGNAT and multicast addresses are refused, so the LAN
//     cannot be probed; the public address of this connection counts as LAN too
//   - rdap finds its server itself, but only in IANA's list of registries; dig +trace, dig +nssearch
//     and host -C follow name servers chosen by the domain owner, so they only run while the
//     address rule of the systemd unit is active
//   - only JSON requests from the site itself are accepted, so other websites cannot make their
//     visitors' browsers run commands
//   - DNS tools use a public resolver unless the visitor names another public one
//   - private addresses in ping and traceroute output are masked
//   - every command has a time limit and an output size limit; requests are limited per minute
import { spawn } from "node:child_process"
import { createSocket } from "node:dgram"
import { Resolver } from "node:dns/promises"
import { createServer } from "node:http"
import { connect, isIP } from "node:net"
import { networkInterfaces } from "node:os"
import { connect as connectTls } from "node:tls"

const PORT = Number(process.env.NETAPI_PORT ?? 8787)
const HOST = process.env.NETAPI_HOST ?? "127.0.0.1"
const BIN_DIR = process.env.NETAPI_BIN_DIR ?? "" // tests point this at fake binaries
const DEFAULT_RESOLVER = process.env.NETAPI_RESOLVER ?? "1.1.1.1"
// Host names are resolved through public resolvers, not the system resolver (often the home
// router), so this API cannot be used to look up names that exist only on the LAN.
const resolver = new Resolver({ timeout: 3000, tries: 2 })
resolver.setServers([...new Set([DEFAULT_RESOLVER, "1.1.1.1", "8.8.8.8"])])
// Tests only: a whois port other than 43, and a host -> address map that skips the address filter.
// Leave both empty in production.
const WHOIS_PORT = Number(process.env.NETAPI_WHOIS_PORT ?? 43)
const TEST_HOSTS = process.env.NETAPI_TEST_HOSTS ? JSON.parse(process.env.NETAPI_TEST_HOSTS) : {}

const PER_CLIENT_PER_MINUTE = 12
const GLOBAL_PER_MINUTE = 120
const MAX_CONCURRENT = 4
const MAX_OUTPUT_BYTES = 96 * 1024
const MAX_BODY_BYTES = 4096

// bait: requests that only an attacker would send get "nice try" in the error message.
const NICE_TRY_LAN = "Nice try."
const SHELL_TRICK = /[;&|`$<>\\]|\.\.\//

class UserError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key)

// ---------------------------------------------------------------- address filter

function ipv4ToInt(ip) {
  return ip.split(".").reduce((acc, part) => acc * 256 + Number(part), 0)
}

const BLOCKED_V4 = [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
].map(([base, bits]) => ({ base: ipv4ToInt(base), size: 2 ** (32 - bits) }))

function isBlockedV4(ip) {
  const value = ipv4ToInt(ip)
  return BLOCKED_V4.some(({ base, size }) => value >= base && value < base + size)
}

/** "2002:c0a8::1" -> [0x2002, 0xc0a8, 0, 0, 0, 0, 0, 1]; a dotted IPv4 part at the end is handled too. */
function expandV6(ip) {
  let text = ip.toLowerCase().split("%")[0]
  const dotted = text.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number)
    text = `${text.slice(0, -dotted[0].length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
  }
  const [head, tail] = text.split("::")
  const left = head ? head.split(":") : []
  const right = tail ? tail.split(":") : []
  const groups = tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill("0"), ...right]
  return groups.map((g) => parseInt(g || "0", 16))
}

/** /64 networks of the server itself: public IPv6 addresses, but the devices in them are the LAN. */
const ownNetworks = () =>
  Object.values(networkInterfaces()).flat().filter((a) => a.family === "IPv6").map((a) => expandV6(a.address).slice(0, 4).join())

function isBlockedV6(ip) {
  const g = expandV6(ip)
  if (ownNetworks().includes(g.slice(0, 4).join())) return true
  const v4 = (hi, lo) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
  if (g.slice(0, 6).every((x) => x === 0)) return true // ::, ::1 and IPv4-compatible ::a.b.c.d
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return true // IPv4-mapped ::ffff:a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return true // NAT64 64:ff9b::/96 and 64:ff9b:1::/48
  if (g[0] === 0x2002) return isBlockedV4(v4(g[1], g[2])) // 6to4 carries an IPv4 address
  if (g[0] === 0x2001 && g[1] === 0) return true // Teredo 2001::/32
  if (g[0] === 0x2001 && g[1] === 0xdb8) return true // documentation 2001:db8::/32
  if (g[0] === 0x100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true // discard 100::/64
  if ((g[0] & 0xfe00) === 0xfc00) return true // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return true // link-local, former site-local
  if ((g[0] & 0xff00) === 0xff00) return true // ff00::/8 multicast
  return false
}

// The public IPv4 address of this connection counts as the LAN too: seen from inside, the home
// router itself answers on it. Home addresses change, so it is looked up every 10 minutes.
let ownAddress
async function findOwnAddress() {
  const trace = await fetch("https://1.1.1.1/cdn-cgi/trace", { signal: AbortSignal.timeout(5000) }).then((r) => r.text()).catch(() => "")
  ownAddress = trace.match(/^ip=(.+)$/m)?.[1] ?? ownAddress
}
findOwnAddress()
setInterval(findOwnAddress, 600_000).unref()

function isBlockedAddress(ip) {
  if (ip === ownAddress) return true
  const family = isIP(ip)
  if (family === 4) return isBlockedV4(ip)
  if (family === 6) return isBlockedV6(ip)
  return true
}

const HOSTNAME_RE = /^(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z0-9-]{2,63}$/
// A DNS name, type or class. The tool itself reports what is not legal; this only keeps out anything
// it could take for an option.
const DNS_WORD_RE = /^[\w*.][\w*./=-]{0,252}$/

function cleanHost(raw) {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/^\[(.*)\]$/, "$1")
    .replace(/\.$/, "")
}

async function resolvePublicDns(host) {
  const [v4, v6] = await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)])
  return [
    ...(v4.status === "fulfilled" ? v4.value.map((address) => ({ address, family: 4 })) : []),
    ...(v6.status === "fulfilled" ? v6.value.map((address) => ({ address, family: 6 })) : []),
  ]
}

/** Resolves a host that a tool will contact and returns its public { address, family }. */
async function publicTarget(raw, wantFamily = 0) {
  const host = cleanHost(raw)
  if (has(TEST_HOSTS, host)) return { host, address: TEST_HOSTS[host], family: 4 }
  let usable
  if (isIP(host)) {
    if (isBlockedAddress(host)) throw new UserError(`${host} is in a private or reserved address range. ${NICE_TRY_LAN}`, 403)
    usable = [{ address: host, family: isIP(host) }]
  } else if (HOSTNAME_RE.test(host)) {
    // Same message for names that do not exist and names that only point at private addresses, so
    // the answer does not reveal which internal names exist.
    usable = (await resolvePublicDns(host)).filter((a) => !isBlockedAddress(a.address))
    if (usable.length === 0) throw new UserError(`${host} does not resolve to a public address`, 422)
  } else {
    throw new UserError(`'${String(raw).slice(0, 80)}' is not a valid host name or IP address`)
  }
  if (wantFamily) {
    usable = usable.filter((a) => a.family === wantFamily)
    if (usable.length === 0) throw new UserError(`${host} has no IPv${wantFamily} address`, 422)
  }
  return { host, ...(usable.find((a) => a.family === 4) ?? usable[0]) }
}

function dnsName(raw) {
  if (!DNS_WORD_RE.test(raw)) throw new UserError(`'${raw.slice(0, 80)}' is not a valid domain name`)
  return raw
}

function publicIpLiteral(raw) {
  const ip = cleanHost(raw)
  if (!isIP(ip)) throw new UserError(`'${String(raw).slice(0, 80)}' is not an IP address`)
  if (isBlockedAddress(ip)) throw new UserError(`${ip} is in a private or reserved address range. ${NICE_TRY_LAN}`, 403)
  return ip
}

/** The "# host resolves to address" line that starts the output when the target was given as a name. */
const resolvedBanner = (target) => (target.host === target.address ? "" : `# ${target.host} resolves to ${target.address}\n`)

// ---------------------------------------------------------------- options
// Each table lists the options a visitor may use: null for one without a value, otherwise a function
// that checks the value. Everything else is refused. Left out on purpose are options that read or
// write files (dig -f -k, rdap -C -K -P --cache-dir), choose an interface, source or route (ping -I,
// traceroute -g -i -s), flood or broadcast (ping -f -b), or could test arbitrary ports
// (traceroute -T -M, and -p of the DNS tools outside the DNS ports).

const options = (names, check = null) => Object.fromEntries(names.split(" ").map((name) => [name, check]))

const number = (min, max) => (value, name) => {
  if (!/^\d+(\.\d+)?$/.test(value) || value < min || value > max) throw new UserError(`${name} must be a number from ${min} to ${max}`)
  return value
}
const oneOf = (...allowed) => (value, name) => {
  if (!allowed.includes(value)) throw new UserError(`${name} must be ${allowed.join(" or ")}`)
  return value
}
const text = (value, name) => {
  if (!/^[\w*./][\w*.,:=+/-]{0,199}$/.test(value)) throw new UserError(`'${value.slice(0, 80)}' is not a valid value for ${name}`)
  return value
}
const dnsPort = oneOf("53", "443", "853")

const PING = {
  ...options("-3 -4 -6 -a -A -B -C -d -D -h -H -L -n -O -q -R -U -v -V"),
  ...options("-F -p -Q", text),
  "-c": number(1, 20),
  "-e": number(0, 65535),
  "-i": number(0.2, 10),
  "-l": number(1, 3),
  "-M": oneOf("do", "dont", "want", "probe"),
  "-s": number(0, 8972),
  "-S": number(1, 1048576),
  "-t": number(1, 255),
  "-T": oneOf("tsonly", "tsandaddr"),
  "-w": number(1, 30),
  "-W": number(0, 10),
}
const TRACEROUTE = {
  ...options("-4 -6 -A -e -F -I -n -U -UL -V"),
  ...options("--as-path-lookups --back --dont-fragment --extensions --help --icmp --mtu --udp --version"),
  ...options("-f --first -m --max-hops", number(1, 30)),
  ...options("-l --flowlabel -w --wait", text),
  ...options("-N --sim-queries", number(1, 16)),
  ...options("-p --port --sport", number(1, 65535)),
  ...options("-q --queries", number(1, 5)),
  ...options("-t --tos", number(0, 255)),
  ...options("-z --sendwait", number(0, 1000)),
}
const DIG = { ...options("-4 -6 -h -r -u -v"), ...options("-c -t -y", text), "-p": dnsPort, "-q": dnsName, "-x": publicIpLiteral }
// dig's +keywords, without those that read files or fake the client address (proxy).
const DIG_KEYWORDS = (
  "aa aaflag aaonly ad additional adflag all answer authority badcookie besteffort bufsize cd cdflag class cmd co coflag " +
  "comments cookie crypto defname dns64prefix dnssec do domain edns ednsflags ednsnegotiation ednsopt expandaaaa expire " +
  "fail header-only http-plain http-plain-get http-plain-post https https-get https-post identify idn idnin idnout " +
  "ignore keepalive keepopen multiline ndots nsid nssearch onesoa opcode padding qid qr question raflag rdflag " +
  "recurse retries retry rrcomments search short showbadcookie showbadvers showsearch split stats subnet tcflag tcp " +
  "timeout tls tls-ca tls-hostname trace tries ttl ttlid ttlunits unexpected unknownformat vc yaml zflag"
).split(" ")
const HOST_TOOL = { ...options("-4 -6 -a -A -C -d -i -l -r -s -T -U -v -V -w"), ...options("-c -N -R -t -W", text), "-p": dnsPort }
const NSLOOKUP = {
  ...options("-all -d2 -nod2 -debug -nodebug -fail -nofail -recurse -norecurse -search -nosearch -vc -novc -version"),
  ...options("-class -domain -ndots -q -query -querytype -retry -timeout -type", text),
  "-port": dnsPort,
}
const RDAP = {
  ...options("-h --help -j --json -k --insecure -r --raw --text -v --verbose -V --version -w --whois"),
  ...options("-f --fetch -t --type --bs-ttl", text),
  ...options("-s --server", registryUrl),
  ...options("-T --timeout", number(1, 10)),
  "--exp": oneOf("object_tag"),
}
// Options of the whois client itself; WHOIS_FLAGS are passed on to the server (RIPE-style databases).
const WHOIS_FLAGS = { ...options("-a -b -B -c -d -F -G -K -l -L -m -M -r -R -x"), ...options("-g -i -q -s -t -T -v", text) }
// Only ports where a service speaks TLS from the first byte, so this cannot scan ports.
const CERT = { ...options("-4 -6 -c --chain --help"), ...options("-p --port", oneOf("443", "465", "853", "993", "995", "8443")) }
const WHOIS = { ...WHOIS_FLAGS, ...options("-H -I --help --no-recursion --verbose"), ...options("-h --host", text), ...options("-p --port", oneOf("43")) }

/**
 * Checks a visitor's arguments against an option table and returns them as argv, options first unless
 * inOrder is set. checkOperand(value, index, opt) handles what is not an option; it runs last, so it
 * knows every option that was given.
 */
async function checkArgs(cmd, table, args, checkOperand, inOrder = false) {
  const opt = {}
  const argv = []
  const operands = []
  const addOperand = (raw) => {
    operands.push([raw])
    if (inOrder) argv.push(operands.at(-1))
  }
  const rest = [...args]
  while (rest.length) {
    const arg = rest.shift()
    if (arg === "--") {
      rest.splice(0).forEach(addOperand)
      break
    }
    if (!/^-./.test(arg)) {
      addOperand(arg)
      continue
    }
    // Whole words (--json, --type=ip, nslookup's -type=MX) or a cluster of letters (-4nc3).
    const [word, joined] = arg.split(/=(.*)/s)
    const isWord = table[word] !== undefined && (word.length > 2 || joined !== undefined)
    let letters = isWord ? "" : arg.slice(1)
    do {
      const name = isWord ? word : `-${letters[0]}`
      letters = letters.slice(1)
      const check = table[name]
      if (check === undefined || (isWord && !check && joined !== undefined)) throw new UserError(`${cmd}: option '${arg}' is not available here`)
      if (!check) {
        opt[name] = true
        argv.push(name)
        continue
      }
      const raw = isWord ? (joined ?? rest.shift()) : letters || rest.shift()
      letters = ""
      if (!raw) throw new UserError(`${cmd}: option '${name}' needs a value`)
      opt[name] = await check(raw, name)
      argv.push(...(isWord ? [`${name}=${opt[name]}`] : [name, opt[name]]))
    } while (letters)
  }
  for (const [i, operand] of operands.entries()) operand[0] = await checkOperand(operand[0], i, opt)
  return { argv: (inOrder ? argv : [...argv, ...operands]).flat(), opt, count: operands.length }
}

/** True while the kernel refuses traffic to private addresses (IPAddressDeny= in hilmy-netapi.service). */
const lanBlocked = () =>
  new Promise((resolve) => {
    const socket = createSocket("udp4")
    socket.send("", 9, "192.168.255.254", (error) => {
      socket.close()
      resolve(error?.code === "EPERM")
    })
  })

/** For options that make a tool contact hosts chosen by a domain owner, past the address filter above. */
async function needLanBlock(what) {
  if (!(await lanBlocked())) throw new UserError(`${what} needs the address rule of hilmy-netapi.service`, 403)
}

let registries // hosts of the RDAP servers in IANA's bootstrap files, loaded on first use

/** rdap may only be pointed at registries: any other server could redirect it to a service on localhost. */
async function registryUrl(value, name) {
  let url
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`)
  } catch {
    throw new UserError(`'${value.slice(0, 80)}' is not a valid URL for ${name}`)
  }
  try {
    registries ??= new Set(
      (
        await Promise.all(
          ["dns", "ipv4", "ipv6", "asn", "object-tags"].map(async (file) => {
            const response = await fetch(`https://data.iana.org/rdap/${file}.json`, { signal: AbortSignal.timeout(8000) })
            return (await response.json()).services.flatMap((service) => service.at(-1))
          })
        )
      )
        .flat()
        .map((server) => new URL(server).host)
    )
  } catch {
    throw new UserError("rdap: IANA's list of RDAP servers could not be loaded", 422)
  }
  if (!registries.has(url.host)) throw new UserError(`rdap: ${url.host} is not on IANA's list of RDAP servers`, 403)
  return url.origin + url.pathname
}

// ---------------------------------------------------------------- command builders
// Each builder turns the visitor's arguments into { bin, argv, deadline }, or throws a UserError.
// Defaults come first in argv: a value the visitor gives later replaces them.

const familyOf = (opt) => (opt["-6"] ? 6 : opt["-4"] ? 4 : 0)
const defaultServer = (opt) => (opt["-6"] ? "2606:4700:4700::1111" : DEFAULT_RESOLVER)

/** ping and traceroute: options and one host, which is replaced by its public address. */
async function hostArgs(cmd, table, args) {
  let banner = ""
  const { argv, opt } = await checkArgs(cmd, table, args, async (raw, i, opt) => {
    if (i && cmd === "ping") throw new UserError("ping: only one host can be given")
    if (i) return number(1, 8972)(raw, "packet length")
    const target = await publicTarget(raw, familyOf(opt))
    banner = resolvedBanner(target)
    return target.address
  })
  return { argv, opt, banner }
}

/** host and nslookup: a name or address, then optionally the server to ask. */
async function nameThenServer(raw, i, opt) {
  if (i) return (await publicTarget(raw, familyOf(opt))).address
  return isIP(raw) ? publicIpLiteral(raw) : dnsName(raw)
}

/** "+noall", "+time=3" or an abbreviation dig would accept, returned in full so nothing is ambiguous. */
async function digKeyword(arg) {
  const [, no = "", typed = "", , value] = arg.match(/^\+(no)?([a-z0-9-]+)(=(.*))?$/i) ?? []
  const matches = DIG_KEYWORDS.filter((k) => k.startsWith(typed.toLowerCase()))
  const keyword = matches.find((k) => k === typed.toLowerCase()) ?? (matches.length === 1 ? matches[0] : undefined)
  if (!keyword || (keyword === "tls-ca" && value !== undefined)) throw new UserError(`dig: option '${arg}' is not available here`)
  if (!no && (keyword === "trace" || keyword === "nssearch")) await needLanBlock(`dig: +${keyword}`)
  return `+${no}${keyword}${value === undefined ? "" : `=${text(value, `+${keyword}`)}`}`
}

const builders = {
  async ping(args) {
    const { argv, opt, banner } = await hostArgs("ping", PING, args)
    const count = opt["-c"] ?? (opt["-w"] ? 20 : 4)
    const seconds = Math.min(Math.ceil(count * (opt["-i"] ?? 1)) + 4, 30)
    return { bin: "ping", argv: ["-c", String(count), "-w", String(seconds), ...argv], deadline: 35000, banner, maskPrivate: true }
  },

  async dig(args) {
    const checkOperand = async (raw, _, opt) => {
      if (raw.startsWith("@")) return `@${(await publicTarget(raw.slice(1), familyOf(opt))).address}`
      return raw.startsWith("+") ? digKeyword(raw) : dnsName(raw)
    }
    // In the visitor's order: to dig, an option belongs to the name before it.
    const { argv, opt } = await checkArgs("dig", DIG, args, checkOperand, true)
    const server = argv.some((a) => a.startsWith("@")) ? [] : [`@${defaultServer(opt)}`]
    return { bin: "dig", argv: ["+time=3", "+tries=1", ...server, ...argv], deadline: 20000 }
  },

  async nslookup(args) {
    const { argv, opt, count } = await checkArgs("nslookup", NSLOOKUP, args, nameThenServer)
    if (!count && !opt["-version"]) throw new UserError("usage: nslookup [-option[=value]] <name|ip> [server]")
    return { bin: "nslookup", argv: ["-timeout=3", "-retry=1", ...argv, ...(count === 1 ? [DEFAULT_RESOLVER] : [])], deadline: 20000 }
  },

  async host(args) {
    const { argv, opt, count } = await checkArgs("host", HOST_TOOL, args, nameThenServer)
    if (opt["-C"]) await needLanBlock("host: -C")
    return { bin: "host", argv: ["-W", "3", ...argv, ...(count === 1 ? [defaultServer(opt)] : [])], deadline: 20000 }
  },

  async traceroute(args) {
    const { argv, banner } = await hostArgs("traceroute", TRACEROUTE, args)
    return { bin: "traceroute", argv: ["-q", "1", "-w", "1", "-m", "20", ...argv], deadline: 45000, banner, maskPrivate: true }
  },

  async rdap(args) {
    const { argv, opt } = await checkArgs("rdap", RDAP, args, (raw, i) => {
      if (i) throw new UserError("rdap: only one object can be looked up")
      const name = raw.replace(/^https?:\/\//i, "").replace(/\/$/, "")
      const [ip, bits] = name.split("/")
      if (isIP(ip)) return publicIpLiteral(ip) + (bits ? `/${number(0, 128)(bits, "prefix length")}` : "")
      if (/^[\w*][\w*.-]*$/.test(name)) return name
      if (/^https?:/i.test(raw)) return registryUrl(raw, "rdap")
      throw new UserError(`'${raw.slice(0, 80)}' is not a valid domain, IP address, AS number or RDAP URL`)
    })
    // --cache-dir= turns off the disk cache: it lives in the home directory, read-only here.
    const timeout = opt["-T"] || opt["--timeout"] ? [] : ["--timeout=10"]
    return { bin: "rdap", argv: ["--cache-dir=", ...timeout, ...argv], deadline: 12000 }
  },
}

// ---------------------------------------------------------------- whois (TCP 43, no binary)

function whoisQuery(address, query, signal) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    const socket = connect({ host: address, port: WHOIS_PORT, timeout: 8000 })
    const stop = () => socket.destroy()
    signal.addEventListener("abort", stop, { once: true })
    socket.on("connect", () => socket.write(`${query}\r\n`))
    socket.on("data", (chunk) => {
      size += chunk.length
      if (size > MAX_OUTPUT_BYTES) return socket.destroy()
      chunks.push(chunk)
    })
    socket.on("timeout", () => socket.destroy(new Error("timeout")))
    socket.on("error", reject)
    socket.on("close", () => {
      signal.removeEventListener("abort", stop)
      resolve(Buffer.concat(chunks).toString("utf8"))
    })
  })
}

async function whoisPlan(args) {
  const { argv, opt, count } = await checkArgs("whois", WHOIS, args, (raw) => {
    if (!/^[\x20-\x7e]{1,200}$/.test(raw)) throw new UserError(`'${raw.slice(0, 80)}' is not a valid domain or IP address`)
    return /^[a-z]+:\/\//i.test(raw) ? cleanHost(raw) : raw
  })
  if (!count || opt["--help"]) {
    throw new UserError("usage: whois [-h server] [-p 43] [-I] [-H] [--verbose] [--no-recursion] [RIPE flags] <domain|ip|asn>")
  }
  const flags = Object.entries(opt).filter(([name]) => has(WHOIS_FLAGS, name))
  return {
    server: opt["-h"] ?? opt["--host"],
    subject: argv.slice(-count).join(" "),
    flags: flags.flatMap(([name, value]) => (value === true ? [name] : [name, value])),
    opt,
  }
}

/** Follows referrals IANA -> registry -> registrar and checks every referred host before contacting it. */
async function runWhois({ server, subject, flags, opt }, write, signal) {
  let next = server ?? "whois.iana.org"
  const visited = new Set()
  let shown = false
  for (let hop = 0; hop < 4 && next && !visited.has(next); hop++) {
    visited.add(next)
    const target = await publicTarget(next).catch((error) => {
      if (!shown) throw error
    })
    if (!target) break // many registrars no longer run a whois server; the registry's answer is already on screen
    const iana = target.host === "whois.iana.org"
    let text
    try {
      // IANA knows neither server flags nor prefix lengths.
      text = await whoisQuery(target.address, iana ? subject.replace(/\/\d+$/, "") : [...flags, subject].join(" "), signal)
    } catch {
      write(`whois: could not reach ${target.host}\n`)
      return 1
    }
    if (signal.aborted) return 130
    const referral =
      text.match(/^refer:[ \t]*(\S+)/im)?.[1] ??
      text.match(/^\s*Registrar WHOIS Server:[ \t]*(?:whois:\/\/)?(\S+)/im)?.[1] ??
      text.match(/^ReferralServer:[ \t]*(?:r?whois:\/\/)?([^\s:/]+)/im)?.[1]
    const following = !server && referral && !visited.has(cleanHost(referral)) && hop < 3 && (iana || !opt["--no-recursion"])
    // -H hides comment lines and the legal text that follows ">>> Last update".
    if (opt["-H"]) text = text.replace(/^[%#].*\n?/gm, "").replace(/^\s*>>>[\s\S]*/m, "")
    // IANA's answer is only a pointer; it is shown only when nothing follows it.
    if (opt["--verbose"] || !(iana && following)) {
      write(`# ${target.host}\n\n${text.trim()}\n\n`)
      shown = true
    }
    next = following ? cleanHost(referral) : undefined
  }
  return 0
}

// ---------------------------------------------------------------- cert (TLS, no binary)

// What is wrong with a certificate, by OpenSSL error code. Other codes are shown as they are.
const CERT_PROBLEMS = {
  CERT_HAS_EXPIRED: "expired",
  CERT_NOT_YET_VALID: "not valid yet",
  DEPTH_ZERO_SELF_SIGNED_CERT: "self-signed",
  ERR_TLS_CERT_ALTNAME_INVALID: "made for another host name",
  SELF_SIGNED_CERT_IN_CHAIN: "issuer is not a public CA",
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: "issuer is unknown",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "the server does not send its intermediate certificate",
}
const MAX_CERT_NAMES = 10

async function certPlan(args) {
  let target
  const { opt } = await checkArgs("cert", CERT, args, async (raw, i, opt) => {
    if (i) throw new UserError("cert: only one host can be given")
    target = await publicTarget(raw, familyOf(opt))
  })
  if (!target || opt["--help"]) throw new UserError("usage: cert [-p port] [--chain] <host>")
  return { ...target, port: Number(opt["-p"] ?? opt["--port"] ?? 443), chain: opt["-c"] ?? opt["--chain"] }
}

/** The certificate a connected server presented, as the text the visitor sees. */
function describeCert(socket, target) {
  const cert = socket.getPeerCertificate(true)
  // The fields come from a stranger's server: without control characters they cannot fake extra lines.
  const row = (label, value) => (value ? `${label.padEnd(14)}${String(value).replace(/[\x00-\x1f\x7f]/g, "?")}\n` : "")
  const title = ({ CN, O } = {}) => (CN && O ? `${CN} (${O})` : (CN ?? O ?? "(no name)"))
  const day = (value) => `${new Date(value).toISOString().slice(0, 16).replace("T", " ")} UTC`
  const names = cert.subjectaltname?.split(", ").map((name) => name.replace(/^(DNS|IP Address):/, "")) ?? [title(cert.subject)]
  const msLeft = new Date(cert.valid_to) - Date.now()
  const days = Math.floor(Math.abs(msLeft) / 86_400_000)
  const curve = cert.nistCurve ?? cert.asn1Curve
  const problem = socket.authorizationError

  let text = resolvedBanner(target)
  text += row("names", names.slice(0, MAX_CERT_NAMES).join(", ") + (names.length > MAX_CERT_NAMES ? ` and ${names.length - MAX_CERT_NAMES} more` : ""))
  text += row("issuer", title(cert.issuer))
  text += row("valid from", day(cert.valid_from))
  text += row("valid until", `${day(cert.valid_to)} (${msLeft < 0 ? `expired ${days} days ago` : `${days} days left`})`)
  text += row("key", curve ? `ECDSA ${curve}` : cert.modulus && `RSA ${cert.bits}`)
  text += row("protocol", socket.getProtocol())
  text += row("trusted", socket.authorized ? "yes" : `no, ${CERT_PROBLEMS[problem] ?? problem}`)
  if (!target.chain) return text
  const chain = [cert]
  // The last certificate of a complete chain is its own issuer.
  while (chain.at(-1).issuerCertificate && chain.at(-1).issuerCertificate !== chain.at(-1)) chain.push(chain.at(-1).issuerCertificate)
  return text + chain.map((c, i) => row(i ? "" : "chain", title(c.subject))).join("")
}

/** Connects with TLS and shows the certificate, also when it is not valid. */
function runCert(target, write, signal) {
  const { host, address, port } = target
  return new Promise((resolve) => {
    const socket = connectTls({ host: address, port, servername: isIP(host) ? "" : host, rejectUnauthorized: false })
    const stop = () => socket.destroy()
    const deadline = setTimeout(stop, 10_000)
    signal.addEventListener("abort", stop, { once: true })
    let text = ""
    socket.on("secureConnect", () => {
      try {
        text = describeCert(socket, target)
      } catch {
        // a certificate with fields that cannot be read
      }
      stop()
    })
    socket.on("error", () => {}) // "close" follows
    socket.on("close", () => {
      clearTimeout(deadline)
      signal.removeEventListener("abort", stop)
      write(text || `cert: no certificate from ${host} on port ${port}\n`)
      resolve(text ? 0 : 1)
    })
  })
}

// Commands that run inside this process.
const builtIn = { whois: { plan: whoisPlan, run: runWhois }, cert: { plan: certPlan, run: runCert } }

// ---------------------------------------------------------------- request limits

const hits = new Map()
let globalHits = []
let running = 0

function allow(client) {
  const now = Date.now()
  const windowStart = now - 60_000
  globalHits = globalHits.filter((t) => t > windowStart)
  const mine = (hits.get(client) ?? []).filter((t) => t > windowStart)
  if (mine.length >= PER_CLIENT_PER_MINUTE || globalHits.length >= GLOBAL_PER_MINUTE) {
    hits.set(client, mine)
    return false
  }
  mine.push(now)
  globalHits.push(now)
  hits.set(client, mine)
  return true
}

// Forget clients that have been idle for more than a minute, so the Map does not keep growing.
setInterval(() => {
  const windowStart = Date.now() - 60_000
  for (const [client, times] of hits) {
    if (times.every((t) => t <= windowStart)) hits.delete(client)
  }
}, 60_000).unref()

// ---------------------------------------------------------------- http

function sendJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  })
  res.end(payload)
}

/**
 * The visitor's address for the rate limit: the cf-connecting-ip (Cloudflare), x-real-ip (nginx) or
 * x-forwarded-for header. If that is not an IP address, the address of the connection itself.
 */
function clientOf(req) {
  const header = req.headers["cf-connecting-ip"] ?? req.headers["x-real-ip"] ?? String(req.headers["x-forwarded-for"] ?? "").split(",")[0]
  const value = String(header ?? "").trim()
  return isIP(value) ? value : (req.socket.remoteAddress ?? "unknown")
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on("data", (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new UserError("request too large", 413))
        req.destroy()
      } else chunks.push(chunk)
    })
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")))
    req.on("error", reject)
  })
}

// Every run of hex digits, dots and colons is a candidate; only private IPv4/IPv6 addresses are replaced.
const ADDRESS_LIKE = /[0-9a-f.:]{2,}(?:%[\w.-]+)?/gi
function maskPrivateAddresses(text) {
  return text.replace(ADDRESS_LIKE, (token) => {
    const ip = [token, token.replace(/[.:]+$/, "")].find((t) => isIP(t)) // "192.168.1.1:" counts too
    return ip && isBlockedAddress(ip) ? `[private]${token.slice(ip.length)}` : token
  })
}

/** Output is sent as server-sent events, so it passes through nginx and Cloudflare without being buffered. */
function openStream(res) {
  res.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-store, no-transform",
    "x-accel-buffering": "no",
    "x-content-type-options": "nosniff",
  })
  res.flushHeaders() // the browser gives up after 15 s without them, and some tools stay silent longer
  let sent = 0
  return {
    write(text) {
      if (!text || sent >= MAX_OUTPUT_BYTES || res.writableEnded) return
      const room = MAX_OUTPUT_BYTES - sent
      const piece = text.length > room ? `${text.slice(0, room)}\n[output truncated]\n` : text
      sent += piece.length
      res.write(`data: ${JSON.stringify(piece)}\n\n`)
    },
    end(code) {
      if (res.writableEnded) return
      res.write(`event: done\ndata: ${JSON.stringify({ code })}\n\n`)
      res.end()
    },
  }
}

/** Runs a binary without a shell, streams stdout/stderr, and kills it when it exceeds the time limit. */
function runBinary(plan, stream, signal) {
  return new Promise((resolve) => {
    const child = spawn(BIN_DIR ? `${BIN_DIR}/${plan.bin}` : plan.bin, plan.argv, {
      stdio: ["ignore", "pipe", "pipe"],
      env: { PATH: process.env.PATH ?? "/usr/bin:/bin", LC_ALL: "C" },
    })
    const timer = setTimeout(() => child.kill("SIGKILL"), plan.deadline)
    const emit = (chunk) => {
      const text = String(chunk).replaceAll("\x07", "") // ping -a rings the terminal bell
      stream.write(plan.maskPrivate ? maskPrivateAddresses(text) : text)
    }
    signal.addEventListener("abort", () => child.kill("SIGKILL"), { once: true })
    child.stdout.on("data", emit)
    child.stderr.on("data", emit)
    child.on("error", (error) => {
      clearTimeout(timer)
      stream.write(error.code === "ENOENT" ? `${plan.bin}: not installed on the server\n` : `${plan.bin}: could not be started\n`)
      stream.end(127)
      resolve()
    })
    child.on("close", (code, killedBy) => {
      clearTimeout(timer)
      if (killedBy === "SIGKILL" && !signal.aborted) stream.write(`\n${plan.bin}: stopped after ${Math.round(plan.deadline / 1000)} s\n`)
      stream.end(code ?? 137)
      resolve()
    })
  })
}

async function handleRun(req, res) {
  // Pages on other sites can only send "simple" requests without a CORS preflight, and this API
  // does not answer preflights. Requiring JSON means other websites cannot trigger commands from
  // their visitors' browsers.
  const contentType = String(req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase()
  if (contentType !== "application/json") return sendJson(res, 415, { error: "expected an application/json body" })
  const fetchSite = req.headers["sec-fetch-site"]
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return sendJson(res, 403, { error: "cross-site requests are not allowed" })
  let body
  try {
    body = JSON.parse(await readBody(req))
  } catch (error) {
    return sendJson(res, error instanceof UserError ? error.status : 400, { error: error instanceof UserError ? error.message : "invalid JSON body" })
  }
  const cmd = String(body?.cmd ?? "").toLowerCase()
  const args = body?.args
  if (!has(builtIn, cmd) && !has(builders, cmd)) return sendJson(res, 404, { error: `${cmd.slice(0, 40) || "command"}: not available on this server. Nice try.` })
  if (!Array.isArray(args) || args.length > 32 || args.some((a) => typeof a !== "string" || a.length > 255 || /[\0\r\n]/.test(a))) {
    return sendJson(res, 400, { error: "invalid arguments" })
  }
  if (args.some((a) => SHELL_TRICK.test(a))) {
    return sendJson(res, 400, { error: "Nice try." })
  }
  if (!allow(clientOf(req))) return sendJson(res, 429, { error: "too many requests, try again in a minute" })
  if (running >= MAX_CONCURRENT) return sendJson(res, 503, { error: "server is busy, try again in a few seconds" })

  const abort = new AbortController()
  res.on("close", () => abort.abort())

  running += 1
  try {
    if (has(builtIn, cmd)) {
      const plan = await builtIn[cmd].plan(args) // before the stream opens, so usage errors come back as JSON
      const stream = openStream(res)
      try {
        stream.end(await builtIn[cmd].run(plan, stream.write, abort.signal))
      } catch (error) {
        stream.write(`${cmd}: ${error instanceof UserError ? error.message : "lookup failed"}\n`)
        stream.end(1)
      }
      return
    }

    const plan = await builders[cmd](args)
    const stream = openStream(res)
    if (plan.banner) stream.write(plan.banner)
    await runBinary(plan, stream, abort.signal)
  } catch (error) {
    if (res.headersSent) return res.end()
    if (error instanceof UserError) return sendJson(res, error.status, { error: error.message })
    sendJson(res, 500, { error: "internal error" })
  } finally {
    running -= 1
  }
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost")
  if (url.pathname === "/api/health" && req.method === "GET") {
    return sendJson(res, 200, { ok: true, commands: [...Object.keys(builtIn), ...Object.keys(builders)].sort() })
  }
  if (url.pathname === "/api/run") {
    if (req.method !== "POST") return sendJson(res, 405, { error: "method not allowed" })
    return handleRun(req, res).catch(() => {
      if (!res.headersSent) sendJson(res, 500, { error: "internal error" })
      else res.end()
    })
  }
  sendJson(res, 404, { error: "not found. Nice try, though." })
})

server.requestTimeout = 60_000
server.listen(PORT, HOST, () => {
  console.log(`netapi listening on http://${HOST}:${PORT}`)
})
