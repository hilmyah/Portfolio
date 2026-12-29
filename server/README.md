# Terminal network API

`netapi.mjs` lets the portfolio terminal run real network tools on the machine that hosts the site
and stream their output back, so they behave like they do in a normal terminal.

Every option of the tool works, except the ones in the last column.

| Command | Runs | Refused or limited |
|---|---|---|
| `ping` | system `ping` (ICMP) | `-b`, `-f`, `-I`, `-m`, `-N`; at most 20 packets and 30 seconds |
| `dig` | system `dig` | `-b`, `-f`, `-k`, `-m`, `+proxy`, `+tls-ca=file`, `+tls-certfile`, `+tls-keyfile`; `-p` only 53, 443 or 853 |
| `nslookup` | system `nslookup` | interactive mode; `-port` only 53, 443 or 853 |
| `host` | system `host` | `-m`; `-p` only 53, 443 or 853 |
| `traceroute` | system `traceroute` | `-d`, `-g`, `-i`, `-r`, `-s`, `--fwmark`; `-D`, `-M`, `-O`, `-P`, `-T` need raw sockets |
| `rdap` | system `rdap` (OpenRDAP client) | `-C`, `-K`, `-P`, `-e`, `--cache-dir`, `--bs-url`; `-s` and URLs only for servers on IANA's list |
| `whois` | built in (TCP 43, follows IANA, registry and registrar referrals) | `-p` only 43 |
| `cert` | built in (shows the certificate a TLS server presents, valid or not) | `-p` only 443, 465, 853, 993, 995 or 8443 |

Pipes (`| grep`, `head`, `tail`, `sort`, `uniq`, `wc`) are handled by the terminal in the browser, not here.

The API is optional. Without it, `dig`, `whois`, `rdap` and `ping` fall back to browser-based lookups with fewer
options, and `nslookup`, `host`, `traceroute` and `cert` report that the backend is not reachable.

## What it is not

It is not a shell. Only the commands above are accepted, each option is checked against a list, and nothing
passes through `sh`.

- Every host a tool would connect to is resolved by the API first, through public resolvers (never the
  LAN's), and the resolved address is what the tool receives. Private, loopback, link-local, CGNAT,
  multicast and IPv6 forms that embed them (IPv4-mapped, NAT64, 6to4, Teredo) are refused, so visitors
  cannot probe the LAN behind the server. A name that does not exist and a name that only points at
  private addresses get the same answer.
- `dig +trace`, `dig +nssearch` and `host -C` query the name servers a domain owner lists, which could be
  private addresses. They only run while the kernel rule below is active; the API tests that first.
- `rdap` finds the registry's server itself, in IANA's list, and `-s` accepts only servers on that list.
  Any other server could redirect it to a service on localhost.
- The unit mounts `server/resolv.conf` over `/etc/resolv.conf` for this service, so `rdap` and
  `traceroute` use public resolvers.
- The server's own IPv6 network (/64) counts as private too: its addresses are public, but they are the LAN.
  So does the public IPv4 address of the connection, looked up every 10 minutes: seen from inside, the home
  router itself answers on it.
- The systemd unit repeats the address rule in the kernel (`IPAddressDeny=`), so even a bug in the filter
  cannot reach private ranges, and it hides the home directory except this folder.
- DNS tools query `1.1.1.1` unless the visitor names another public resolver.
- Private addresses (IPv4 and IPv6) in `ping` and `traceroute` output are replaced with `[private]`.
- Only `application/json` POSTs from the site itself are accepted, so other websites cannot make their
  visitors' browsers run commands here.
- Requests only an attacker would send (shell characters in arguments, unknown commands, private targets)
  are refused with a "Nice try" message (search `bait:` in `netapi.mjs`).
- Each run has a deadline and a 96 KB output cap.
- 12 requests per minute per client, 120 per minute overall, 4 concurrent runs.

## Install (Debian, systemd, nginx)

```bash
apt install bind9-dnsutils bind9-host traceroute iputils-ping rdap
cp /home/hilmy/projects/Portfolio/server/hilmy-netapi.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now hilmy-netapi
systemd-analyze security hilmy-netapi   # exposure level should be about 1.6 (OK)
curl -s http://127.0.0.1:8787/api/health
curl -sN -X POST -H 'content-type: application/json' -d '{"cmd":"ping","args":["-c","2","1.1.1.1"]}' http://127.0.0.1:8787/api/run
```

The second `curl` should print `data: "..."` lines containing `64 bytes from 1.1.1.1`.

The complete nginx site configuration, with this proxy, caching and security headers, is in
`server/nginx/portfolio.conf`. If you keep your own configuration instead, add this inside its
`server { ... }` block, above `location /`:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_buffering off;
    proxy_read_timeout 60s;
}
```

```bash
nginx -t && systemctl reload nginx
```

After pulling changes to `netapi.mjs`, run `systemctl restart hilmy-netapi`.

`npm test` checks that private addresses and other ports are refused.

## Troubleshooting

- `ping: not installed on the server` (or `dig`, `traceroute`, `rdap`): install the package listed above.
- `rdap` works over SSH but the site shows `lookup data.iana.org on 192.168.1.1:53: ... operation not
  permitted`: the service is using the router's resolver, which the unit blocks. Copy
  `hilmy-netapi.service` again as in Install, then `systemctl daemon-reload` and
  `systemctl restart hilmy-netapi`.
- `ping` prints nothing useful or exits with a permission error: check that user `hilmy` may send ICMP with
  `su - hilmy -c "ping -c 1 1.1.1.1"` and `sysctl net.ipv4.ping_group_range`.
- The service does not start: `journalctl -u hilmy-netapi -n 20 --no-pager`.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `NETAPI_PORT` | `8787` | Listen port |
| `NETAPI_HOST` | `127.0.0.1` | Listen address |
| `NETAPI_RESOLVER` | `1.1.1.1` | Resolver used by DNS tools when none is given |

`NETAPI_BIN_DIR`, `NETAPI_WHOIS_PORT` and `NETAPI_TEST_HOSTS` exist for tests only. Leave them unset.
