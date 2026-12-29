// All portfolio content is in this file: profile, songs, tools, projects, social links and the list
// of terminal commands. Components and the terminal only read from here.
//
// Images are in src/assets/ and imported below; the build adds a hash to their names, so browsers
// may keep them for a year. To change an image, just overwrite its file. Tool icons are in
// src/assets/tools/, and TOOLS only needs their file names.
//
// Domain and social links are in src/site.ts (also read at build time). The structured data for
// search engines is generated from this file at build time (src/prerender.tsx). The summary for AI
// in public/llms.txt is still written by hand: update it when the profile or the projects change.
import albumArt from "@/assets/img/album1.svg"
import photo from "@/assets/me.webp"

export { SITE_DOMAIN, SITE_URL, SITES, SOCIALS } from "@/site"
export type { Social } from "@/site"

export type Profile = {
  name: string
  /** User name used on several accounts (GitHub, LinkedIn). */
  handle: string
  role: string
  tagline: string
  photo: { src: string; width: number; height: number; alt: string }
}

export type Song = {
  id: number
  title: string
  artist: string
  src: string
  albumArt: string
  /** Empty: the music player shows its default quote. */
  lyric?: string
}

/** icon: file name in src/assets/tools/ without .svg. */
export type Tool = { name: string; icon: string }

export type Project = {
  id: string
  folder: string
  name: string
  description: string
  tags: string[]
  tech: string[]
  /** Screenshot of the project. Empty: the general drawing is shown. */
  thumbnail?: string
  role?: string
  status?: string
  repo?: string
  demo?: string
}

export type CommandGroup = "network" | "shell"

export type TerminalCommand = {
  command: string
  description: string
  group: CommandGroup
  usage?: string
  examples?: string[]
}

export const PROFILE: Profile = {
  name: "Hilmy Adhyandra Hamzah",
  handle: "hilmyah",
  role: "Infrastructure & Systems",
  tagline: "Linux • Self-hosting • Networking • Automation",
  photo: {
    src: photo,
    width: 420,
    height: 540,
    alt: "Hilmy Adhyandra Hamzah",
  },
}

export const ABOUT = {
  bio: "I build and manage self-hosted infrastructure that is stable, efficient, and practical. I focus on open-source solutions and system management that simplify daily life. Less overhead, more control.",
  /** Parts of the bio that get a highlighter stroke. */
  marked: ["self-hosted infrastructure", "open-source solutions"],
  motto: "embrace open-source, operate cost-effectively, maintain efficiently.",
}

export const SONGS: Song[] = [
  {
    id: 1,
    title: "Growtopia Theme",
    artist: "Cory Mollenhour",
    src: "/audio/theme.mp3",
    albumArt,
    lyric: "",
  },
]

export const TOOLS: Tool[] = [
  { name: "Linux", icon: "linux" },
  { name: "Bash", icon: "bash" },
  { name: "Debian", icon: "debian" },
  { name: "Kali Linux", icon: "kalilinux" },
  { name: "Windows", icon: "windows" },
  { name: "VS Code", icon: "vscode" },
  { name: "Git", icon: "git" },
  { name: "GitHub", icon: "github" },
  { name: "Docker", icon: "docker" },
  { name: "MySQL", icon: "mysql" },
  { name: "MariaDB", icon: "mariadb" },
  { name: "MongoDB", icon: "mongo" },
  { name: "Apache", icon: "apache" },
  { name: "Nginx", icon: "nginx" },
  { name: "VirtualBox", icon: "virtualbox" },
  { name: "VMware", icon: "vmware" },
  { name: "MikroTik", icon: "mikrotik" },
  { name: "Plesk", icon: "plesk" },
  { name: "Cloudflare", icon: "cloudflare" },
]

export const PROJECTS: Project[] = [
  {
    id: "1",
    folder: "Infrastructure",
    name: "Bedrock Server",
    description:
      "Minecraft Bedrock server setup for Debian and Ubuntu, exposed through a Playit.gg tunnel so it needs no static IP or port forwarding. Ships a one-command installer, a management CLI for start, stop, backup and restore, automatic binary updates, and a systemd service.",
    tags: ["linux", "self-hosting", "automation"],
    tech: ["Debian", "Bash", "systemd", "Playit.gg"],
    role: "Infrastructure",
    status: "Active",
    repo: "https://github.com/hilmyah/bedrock-server",
  },
  {
    id: "2",
    folder: "Infrastructure",
    name: "Jarchive Infrastructure",
    description:
      "Docker Compose setup that runs the Jarchive platform on a single host: a React and Vite frontend served by Nginx, a Node.js and Express backend, and MongoDB.",
    tags: ["docker", "infrastructure"],
    tech: ["Docker", "Docker Compose", "Nginx", "MongoDB"],
    repo: "https://github.com/siJarchive/jarchive-infrastructure",
  },
  {
    id: "3",
    folder: "Security",
    name: "Sijacrypt",
    description:
      "File encryption tool (MFCIPHER) that compresses and encrypts any file type with Ternary Huffman Coding and a ternary stream cipher, using an output alphabet of three characters. Implemented in C, Go, Python and Rust with interoperable output, plus a CustomTkinter GUI.",
    tags: ["security", "cryptography"],
    tech: ["Python", "C", "Go", "Rust"],
    repo: "https://github.com/hilmyah/sijacrypt",
  },
  {
    id: "4",
    folder: "IoT",
    name: "Growmate",
    description:
      "Smart irrigation system on a WEMOS D1 Mini (ESP8266) that waters plants based on soil moisture readings, with an LCD display, a web dashboard, Blynk integration and OTA firmware updates.",
    tags: ["iot", "automation"],
    tech: ["ESP8266", "C++", "Arduino", "Blynk"],
    repo: "https://github.com/hilmyah/Growmate",
  },
  {
    id: "5",
    folder: "IoT",
    name: "Growbot",
    description:
      "WhatsApp and Telegram gateway for Growmate, built with Node.js and Express. Lets users monitor soil moisture and control watering through chat commands.",
    tags: ["iot", "automation"],
    tech: ["Node.js", "Express", "Telegram Bot API", "Fonnte"],
    repo: "https://github.com/hilmyah/Growbot",
  },
]

// Terminal prompt (visitor@hilmyah:~$), also used by the 404 message on the main page.
export const PROMPT_USER = "visitor"
export const PROMPT_HOST = "hilmyah"

export const TERMINAL_COMMANDS: TerminalCommand[] = [
  { command: "ping", group: "network", description: "Ping a host", usage: "ping [options] <host>", examples: ["ping -c 3 github.com", "ping -M do -s 1472 1.1.1.1", "ping -h"] },
  { command: "dig", group: "network", description: "Query DNS records", usage: "dig [@server] [options] <name> [type] [+options]", examples: ["dig hilmy.net NS +short", "dig -x 1.1.1.1 @8.8.8.8", "dig +trace hilmy.net", "dig -h"] },
  { command: "nslookup", group: "network", description: "Query DNS records", usage: "nslookup [-option[=value]] <name|ip> [server]", examples: ["nslookup -type=NS hilmy.net", "nslookup -debug hilmy.net 8.8.8.8"] },
  { command: "host", group: "network", description: "Query DNS records", usage: "host [options] <name|ip> [server]", examples: ["host -t NS hilmy.net", "host -C hilmy.net", "host"] },
  { command: "whois", group: "network", description: "Look up domain or IP registration", usage: "whois [-h server] [-H] [--verbose] [--no-recursion] <domain|ip|asn>", examples: ['whois hilmy.net | grep -i "name server"', "whois -h whois.radb.net AS13335"] },
  { command: "rdap", group: "network", description: "Look up domain, IP or AS number registration", usage: "rdap [options] <domain|ip|asn>", examples: ["rdap -w hilmy.net", "rdap --json AS13335", "rdap -h"] },
  { command: "cert", group: "network", description: "Show the TLS certificate of a host", usage: "cert [-p port] [--chain] <host>", examples: ["cert hilmy.net", "cert --chain github.com", "cert -p 993 imap.gmail.com"] },
  { command: "traceroute", group: "network", description: "Trace the route to a host", usage: "traceroute [options] <host> [packet length]", examples: ["traceroute -m 15 1.1.1.1", "traceroute -I -A github.com", "traceroute --help"] },
  { command: "myip", group: "network", description: "Show your public IP" },

  { command: "help", group: "shell", description: "List commands, or explain one", usage: "help [command]", examples: ["help dig"] },
  { command: "theme", group: "shell", description: "Switch light or dark theme", usage: "theme [dark|light]" },
  { command: "clear", group: "shell", description: "Clear the screen" },
]
