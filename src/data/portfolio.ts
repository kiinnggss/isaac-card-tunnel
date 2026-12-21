export type CardVisualKind =
  | "image"
  | "frameread"
  | "crystal"
  | "antigravity"
  | "cisco"
  | "ccna";

export interface TunnelProject {
  id: string;
  slot: string; // "01" .. "09"
  shortName: string; // Shown in the right-hand index rail
  title: string; // Large serif display title
  subtitle: string; // Category · Work XX
  tagline: string; // Italic serif one-liner
  summary: string;
  year: string;
  role: string;
  category: string;
  liveUrl: string;
  repoUrl: string;
  liveLabel: string;
  /** Bright editorial paper palette for every gallery spread */
  cardBg: string;
  cardInk: string;
  cardMuted: string;
  cardAccent: string;
  cardBorder: string;
  visualKind: CardVisualKind;
  imageSrc?: string;
  imageAlt?: string;
  metrics: { label: string; value: string; detail: string }[];
  tags: string[];
  highlights: string[];
  topology: string[];
}

export interface ExperienceItem {
  period: string;
  dates: string;
  role: string;
  organization: string;
  location: string;
  summary: string;
  tags: string[];
}

export const PROFILE = {
  brand: "Isaac Gbodimowo",
  monogram: "IG",
  role: "Software Engineer & Network Systems Specialist",
  location: "Lagos, Nigeria",
  email: "isaacgbodimowo@gmail.com",
  github: "https://github.com/kiinnggss",
  softwarePortfolio: "https://kiinnggss.github.io/isaac-portfolio/",
  netopsPortfolio: "https://kiinnggss.github.io/isaac-netops-portfolio/",
  resumePdf: "./Gbodimowo_Isaac_Resume.pdf",
  bio: "Computer Science graduate (Babcock University) building offline-first Progressive Web Apps, full-stack web architectures, and resilient Cisco enterprise networks. Currently serving in IT and network infrastructure support across switching, wireless radios, and endpoint diagnostics.",
  portrait: "./images/isaac-portrait.webp",
  workspace: "./images/isaac-workspace.webp",
  graduation: "./images/isaac-graduation.webp",
};

export const CRANE_BEATS = [
  {
    counter: "01 / 03",
    title: "Every card is a system.",
    caption: "Ten production builds, one curved gallery.",
  },
  {
    counter: "03 / 03",
    title: "Pull one off the wall.",
    caption: "At the floor, a project lifts out and comes forward to meet you.",
  },
] as const;

export const TUNNEL_PROJECTS: TunnelProject[] = [
  {
    id: "isaac-netops-portfolio",
    slot: "01",
    shortName: "NetOps Portfolio",
    title: "NetOps Portfolio",
    subtitle: "Hardware & NetOps · Work 01",
    tagline: "Interactive Cisco HSRP failover lab, hardware diagnostics, and agentic cursor build.",
    summary:
      "A monochrome, hairline-grid infrastructure portfolio focused on hardware diagnostics, Cisco switching, structured cabling, wireless radios, and fault-tolerant network topologies. Features four multiplayer agent cursors (net-agent, hw-diag, topo-bot, cable-ops) assembling the interface on load plus a live Cisco HSRP node inspector for Core-R1, Core-R2, Cat2960-SW1, Radio-AP01, and UPS-Rack01.",
    year: "2026",
    role: "Creator & Infrastructure Engineer",
    category: "Hardware & Network Infrastructure",
    liveUrl: "https://kiinnggss.github.io/isaac-netops-portfolio/",
    repoUrl: "https://github.com/kiinnggss/isaac-netops-portfolio",
    liveLabel: "Open NetOps Portfolio",
    cardBg: "#EFEAE1",
    cardInk: "#15181C",
    cardMuted: "#58606A",
    cardAccent: "#C2410C",
    cardBorder: "rgba(21, 24, 28, 0.14)",
    visualKind: "image",
    imageSrc: "./images/netops-portfolio.webp",
    imageAlt: "Gbodimowo Isaac Hardware and Network Infrastructure Portfolio preview",
    metrics: [
      { label: "HSRP Lab", value: "5 Nodes", detail: "Live Core-R1/R2 failover & IOS inspector" },
      { label: "Agent Build", value: "4 Cursors", detail: "DOM-tracked multiplayer layout assembly" },
      { label: "Field Scope", value: "L1 - L3", detail: "Cisco switching, radios, cabling & UPS" },
    ],
    tags: ["React 19", "TypeScript", "Framer Motion", "Tailwind v4", "Cisco IOS", "HSRP Failover"],
    highlights: [
      "Monochrome hairline-grid interface inspired by Framer MCP with a two-pane dark network node inspector.",
      "Interactive Cisco HSRP failover lab letting visitors inspect live IOS configs on Core-R1, Core-R2, Cat2960-SW1, Radio-AP01, and UPS-Rack01.",
      "Four tiny 9x11px agent cursors (net-agent, hw-diag, topo-bot, cable-ops) with Skip, Replay, and Cursors On/Off controls.",
    ],
    topology: [
      "Core & Distribution: Dual HSRP routers (Core-R1 / Core-R2) with simulated primary gateway failover.",
      "Access & Wireless: Catalyst 2960 switching, Radio-AP01 links, structured RJ45 runs, and UPS-Rack01 diagnostics.",
      "Frontend Engine: React 19 + Framer Motion hairline UI deployed via GitHub Pages.",
    ],
  },
  {
    id: "frameread",
    slot: "02",
    shortName: "FrameRead",
    title: "FrameRead",
    subtitle: "Offline PWA · Work 02",
    tagline: "Direct EPUB and PDF engines with a spoiler-safe Living Story Bible.",
    summary:
      "An offline-first Progressive Web App e-reader for .epub and .pdf books built for Android mobile and desktop with zero backend. Combines continuous-scroll epubjs rendering and high-DPI pdfjs-dist TextLayer alignment with single-tap Entity X-Ray, dual-deck vibe-matched audiobook soundtracks, local folder auto-sync, and offline Web Share Target intake.",
    year: "2026",
    role: "Creator & Systems Architect",
    category: "Progressive Web App",
    liveUrl: "https://kiinnggss.github.io/frameread/",
    repoUrl: "https://github.com/kiinnggss/frameread",
    liveLabel: "Open FrameRead",
    cardBg: "#F4EFE6",
    cardInk: "#181614",
    cardMuted: "#665E53",
    cardAccent: "#9A6F2E",
    cardBorder: "rgba(24, 22, 20, 0.14)",
    visualKind: "frameread",
    metrics: [
      { label: "Offline Core", value: "100% Local", detail: "IndexedDB blobs, notes & Story Bible" },
      { label: "Story Audio", value: "Dual-Deck", detail: "6 streamed mood loops + Studio TTS" },
      { label: "Entity X-Ray", value: "Ch. 1..N", detail: "Spoiler-safe character lookup" },
    ],
    tags: ["React 18", "TypeScript", "Vite PWA", "epubjs", "pdfjs-dist", "IndexedDB", "Compromise NLP"],
    highlights: [
      "Direct epubjs continuous-scroll controller and high-DPI pdfjs-dist renderer with Paper, Sepia, and OLED Obsidian themes.",
      "Living Story Bible annotating characters and places across Chapters 1..N without spoiling unread passages.",
      "Dual-deck HTMLAudioElement mood mixer with 3.2-second crossfades, speech auto-ducking, and lock-screen Media Session controls.",
      "Persistent FileSystemDirectoryHandle folder sync and offline Service Worker POST /share-target capture.",
    ],
    topology: [
      "Client Shell: Brass-gold editorial React + Tailwind PWA with zero-flash theme boot script.",
      "Document Engines: Direct epubjs iframe controller, pdfjs-dist TextLayer engine, and local RAG Story Bible.",
      "Audio Layer: Dual-deck 64 kbps MP3 mood loops paired with Studio cloud TTS and Web Speech fallback.",
    ],
  },
  {
    id: "car-pull",
    slot: "03",
    shortName: "CAR PULL",
    title: "CAR PULL",
    subtitle: "Lagos Transit · Work 03",
    tagline: "Corridor-clustered commuter ridesharing built for Lagos arterial highways.",
    summary:
      "A peer-to-peer commuter ridesharing architecture tailored to Lagos traffic corridors including Third Mainland Bridge, Ikorodu Road, and Lekki-Epe Expressway. Clusters commuters by geospatial polygons, calculates automated route-split pricing, and streamlines driver pickups with a one-tap cockpit.",
    year: "2026",
    role: "Full-Stack Architect",
    category: "Distributed Web Architecture",
    liveUrl: "https://kiinnggss.github.io/car-pull/",
    repoUrl: "https://github.com/kiinnggss/car-pull",
    liveLabel: "Open CAR PULL",
    cardBg: "#EFEAE0",
    cardInk: "#171816",
    cardMuted: "#5E625A",
    cardAccent: "#4D7C0F",
    cardBorder: "rgba(23, 24, 22, 0.14)",
    visualKind: "image",
    imageSrc: "./images/car-pull.webp",
    imageAlt: "CAR PULL commuter ridesharing interface preview",
    metrics: [
      { label: "Corridor Match", value: "<45ms", detail: "Sub-second spatial polygon index" },
      { label: "Fare Heuristic", value: "4-Tier", detail: "Distance + peak congestion index" },
      { label: "Occupancy", value: "3.2x", detail: "Commuter seat efficiency gain" },
    ],
    tags: ["Next.js", "TypeScript", "Tailwind CSS", "PostgreSQL", "Geospatial Indexing", "Zustand"],
    highlights: [
      "Real-time corridor matching connecting drivers and verified passengers along shared arterial highways.",
      "Automated route-split pricing factoring distance intervals and peak Lagos congestion windows.",
      "Volt-Obsidian mobile cockpit with morning/evening presets, 5-minute arrival alerts, and escrow boarding.",
    ],
    topology: [
      "Client Layer: Mobile-first Next.js client with low-bandwidth offline caching.",
      "Spatial Engine: Bounding-box corridor intersection matching driver paths with pickup clusters.",
      "Persistence: PostgreSQL with spatial indices and idempotent reservation transactions.",
    ],
  },
  {
    id: "crystal",
    slot: "04",
    shortName: "Crystal Vault",
    title: "Crystal Vault",
    subtitle: "Media Telemetry · Work 04",
    tagline: "Frosted telemetry gauges, HTTP 206 streaming, and a device-isolated PIN vault.",
    summary:
      "A mobile-first video extraction and private media management PWA pairing a FastAPI backend with Server-Sent Events telemetry, parallel 8-worker downloads, HTTP 206 byte-range scrubbing, IndexedDB local vault storage, and tokenized M3U playlists for external VLC playback.",
    year: "2026",
    role: "Full-Stack Engineer",
    category: "Media Streaming & PWA",
    liveUrl: "https://video-downloader-7e07c.containers.snapdeploy.app",
    repoUrl: "https://github.com/kiinnggss/video-downloader",
    liveLabel: "Open Crystal",
    cardBg: "#F2EDE4",
    cardInk: "#181A1D",
    cardMuted: "#5D636C",
    cardAccent: "#3F6212",
    cardBorder: "rgba(24, 26, 29, 0.14)",
    visualKind: "crystal",
    metrics: [
      { label: "Live Telemetry", value: "<50ms", detail: "Real-time SSE speedometer stream" },
      { label: "Streaming", value: "HTTP 206", detail: "Byte-range seekable media playback" },
      { label: "Test Suite", value: "61 Tests", detail: "100% backend and vault pass rate" },
    ],
    tags: ["FastAPI", "React 19", "Python 3.12", "SSE", "HTTP 206", "IndexedDB", "yt-dlp"],
    highlights: [
      "Hardware-isolated device PIN vault allowing each client to secure and import local media independently.",
      "Direct stream piping and parallel 8-worker chunk downloads with pause, byte-level resume, and clean cancel.",
      "Tokenized M3U playlist export for desktop and mobile VLC and MX Player streaming.",
    ],
    topology: [
      "Client Layer: React 19 Bento telemetry interface with IndexedDB offline vault persistence.",
      "Streaming Gateway: FastAPI ASGI server handling SSE telemetry and RFC 7233 partial content.",
      "Worker Engine: Thread-isolated extraction workers with curl_cffi TLS impersonation.",
    ],
  },
  {
    id: "sabbath-light",
    slot: "05",
    shortName: "Sabbath Light",
    title: "Sabbath Light",
    subtitle: "Worship & Study · Work 05",
    tagline: "695 offline piano-rendered hymns, six Bible translations, and Sabbath School.",
    summary:
      "An offline-capable React 19 PWA uniting the 1985 Seventh-day Adventist Hymnal (#1-920) with on-device Salamander Grand Piano and Church Organ MIDI synthesis, three-edition Sabbath School quarterlies, a six-translation Bible reader, and IndexedDB study notes with JSON export.",
    year: "2026",
    role: "Creator & Audio Engineer",
    category: "Digital Publishing PWA",
    liveUrl: "https://kiinnggss.github.io/sabbath-light/",
    repoUrl: "https://github.com/kiinnggss/sabbath-light",
    liveLabel: "Open Sabbath Light",
    cardBg: "#F3EDE2",
    cardInk: "#1A1815",
    cardMuted: "#686055",
    cardAccent: "#A16207",
    cardBorder: "rgba(26, 24, 21, 0.14)",
    visualKind: "image",
    imageSrc: "./images/sabbath-light.webp",
    imageAlt: "Sabbath Light tactile hymnal and Bible study interface",
    metrics: [
      { label: "Offline Audio", value: "695 MIDIs", detail: "On-device PCM WAV piano synthesis" },
      { label: "Bible Reader", value: "6 Versions", detail: "Bulk IndexedDB sync + compare" },
      { label: "Study Notes", value: "Local + JSON", detail: "1-tap verse and hymn jump-back" },
    ],
    tags: ["React 19", "TypeScript", "Tailwind v4", "Workbox", "Web Audio API", "@tonejs/midi"],
    highlights: [
      "On-device Float32Array PCM mixer rendering 695 SATB MIDI tracks through Salamander Grand Piano and Organ samples.",
      "Zero-backend background auto-sync caching the default Bible, active Sabbath School quarter, and all 695 MIDIs.",
      "11 light and dark themes, custom 5x7 SVG dot-matrix hymn badge, and searchable cross-book study notes.",
    ],
    topology: [
      "Client Shell: Tactile React 19 interface with 6 typography presets and persistent theme tokens.",
      "Offline Layer: Workbox precaching + IndexedDB stores for bulk Bible chapters and study notes.",
      "Audio Engine: 24 kHz stereo WAV synthesis with 45 Hz high-pass filtering and LRU Blob cache.",
    ],
  },
  {
    id: "narc-website",
    slot: "06",
    shortName: "NARC Portal",
    title: "NARC Portal",
    subtitle: "Civic Web · Work 06",
    tagline: "Zero-build ceremonial portal with Nigerian state validation and Sheets intake.",
    summary:
      "A zero-backend informational and free recruitment website for the Nigerian Action Rangers Corps hosted on GitHub Pages. Built with semantic HTML5, ceremonial forest-green and gold CSS, a keyboard-navigable gallery lightbox, and a Google Apps Script intake bridge.",
    year: "2026",
    role: "Lead Designer & Developer",
    category: "Static Web Architecture",
    liveUrl: "https://kiinnggss.github.io/narc-website/",
    repoUrl: "https://github.com/kiinnggss/narc-website",
    liveLabel: "Open NARC Portal",
    cardBg: "#ECE8DF",
    cardInk: "#16201B",
    cardMuted: "#55615A",
    cardAccent: "#166534",
    cardBorder: "rgba(22, 32, 27, 0.14)",
    visualKind: "image",
    imageSrc: "./images/narc-website.webp",
    imageAlt: "Nigerian Action Rangers Corps ceremonial web portal",
    metrics: [
      { label: "Hosting Cost", value: "$0 / mo", detail: "Pure GitHub Pages edge delivery" },
      { label: "JS Overhead", value: "0 KB", detail: "Zero external framework dependencies" },
      { label: "Intake Scope", value: "36 + FCT", detail: "Full Nigerian state & phone validation" },
    ],
    tags: ["HTML5", "CSS3", "Vanilla JS", "GitHub Pages", "Google Apps Script", "Google Sheets"],
    highlights: [
      "Ceremonial forest-green, gold, and crimson palette drawn directly from the official corps emblem.",
      "Google Apps Script bridge with formula-injection neutralization and plain-text leading-zero phone formatting.",
      "Keyboard-accessible gallery lightbox supporting Escape and arrow-key traversal.",
    ],
    topology: [
      "Static Delivery: GitHub Pages serving semantic HTML5, CSS3, and compressed photography.",
      "Serverless Intake: Apps Script Web App writing validated submissions straight to Google Sheets.",
    ],
  },
  {
    id: "antigravity-mobile",
    slot: "07",
    shortName: "Antigravity Voice",
    title: "Antigravity Voice",
    subtitle: "AI Systems · Work 07",
    tagline: "Zero-build voice PWA and FastAPI supervisor for hands-free workstation control.",
    summary:
      "A mobile-first voice controller and streaming supervisor enabling continuous interaction with a Linux AI workstation from a phone. Combines Web Speech dictation, synthesized spoken replies, a live terminal drawer, HMAC SHA-256 auth, and one-scan Cloudflare Quick Tunnels.",
    year: "2026",
    role: "Systems Engineer",
    category: "Distributed AI Systems",
    liveUrl: "https://github.com/kiinnggss/joyboy_sys",
    repoUrl: "https://github.com/kiinnggss/joyboy_sys",
    liveLabel: "View Repository",
    cardBg: "#F1EDE5",
    cardInk: "#171921",
    cardMuted: "#5B6170",
    cardAccent: "#1D4ED8",
    cardBorder: "rgba(23, 25, 33, 0.14)",
    visualKind: "antigravity",
    metrics: [
      { label: "Stream Latency", value: "<15ms", detail: "SSE token delivery to mobile" },
      { label: "Test Suite", value: "66 Tests", detail: "100% unit and E2E pass rate" },
      { label: "Bundle Size", value: "0 KB", detail: "Zero-build vanilla PWA shell" },
    ],
    tags: ["FastAPI", "Python 3.12", "Asyncio", "SSE", "Web Speech API", "Cloudflare Tunnel", "HMAC"],
    highlights: [
      "Asynchronous subprocess supervisor with stream-json parsing and concurrent stderr draining to prevent pipe deadlocks.",
      "Regex speech sanitizer converting code fences, markdown, and URLs into clean spoken sentences.",
      "Constant-time PIN auth, HMAC SHA-256 signed sessions, and automated QR code tunnel onboarding.",
    ],
    topology: [
      "Mobile PWA: Vanilla Web Speech client with slide-up terminal drawer and bounded DOM pruning.",
      "Edge Gateway: Cloudflare Quick Tunnel terminating HTTPS to local FastAPI ASGI server.",
      "Supervisor: Asyncio process controller managing CLI streaming and graceful shutdown.",
    ],
  },
  {
    id: "cisco-defense",
    slot: "08",
    shortName: "Cisco Defense",
    title: "Cisco Defense",
    subtitle: "Enterprise NetOps · Work 08",
    tagline: "Three-tier multi-VLAN topology with HSRP v2 failover and extended ACLs.",
    summary:
      "A fault-tolerant enterprise infrastructure modeled in Cisco Packet Tracer to CCNA 200-301 standards. Implements Core-Distribution-Access segmentation, 802.1Q Router-on-a-Stick, HSRP v2 dual-gateway redundancy, dynamic NAT overload (PAT), sticky MAC port security, and server-farm ACLs.",
    year: "2025",
    role: "Network Architect",
    category: "Enterprise Networking",
    liveUrl: "https://github.com/kiinnggss/ccna-interactive-hub",
    repoUrl: "https://github.com/kiinnggss/ccna-interactive-hub",
    liveLabel: "View Topology",
    cardBg: "#EEEAE1",
    cardInk: "#151D27",
    cardMuted: "#566372",
    cardAccent: "#0369A1",
    cardBorder: "rgba(21, 29, 39, 0.14)",
    visualKind: "cisco",
    metrics: [
      { label: "Segmentation", value: "100%", detail: "Isolated VLAN 10 / 20 / 30 domains" },
      { label: "HSRP Failover", value: "<3.0s", detail: "Active/Standby preempt convergence" },
      { label: "Port Defense", value: "Sticky MAC", detail: "Auto-shutdown on rogue endpoints" },
    ],
    tags: ["Cisco IOS", "CCNA 200-301", "HSRP v2", "802.1Q VLAN", "NAT / PAT", "Extended ACLs"],
    highlights: [
      "Dual Cisco 2911 ISR gateways running HSRP v2 with MD5 authentication and priority 110/100 preemption.",
      "Extended IPv4 ACLs restricting SSH and HTTPS access to internal server subnets while logging violations.",
      "Catalyst 2960 access switches enforcing sticky MAC port security and DHCP relay forwarding.",
    ],
    topology: [
      "Access Layer: Catalyst 2960 switches with 802.1Q trunks and sticky MAC enforcement.",
      "Distribution Layer: Dual 2911 ISR routers sharing virtual gateway 192.168.10.1.",
      "WAN Edge: Dynamic NAT overload translating internal private subnets to public serial space.",
    ],
  },
  {
    id: "ccna-workbench",
    slot: "09",
    shortName: "CCNA Workbench",
    title: "CCNA Workbench",
    subtitle: "Packet Tracer & Academy · Work 09",
    tagline: "Full browser Cisco Packet Tracer fused with an interactive CCNA 200-301 v1.1 academy.",
    summary:
      "An offline-first Progressive Web App combining a full Cisco Packet Tracer workspace (31 routers, switches, hubs, wireless APs, ASA firewalls, PCs, laptops, printers, and servers across 10 cable types with Realtime & 7-layer OSI Simulation Mode) with an interactive academic CCNA 200-301 v1.1 curriculum and 60-question weighted mock exam.",
    year: "2026",
    role: "Creator & Network Systems Engineer",
    category: "Network Simulation & Learning PWA",
    liveUrl: "https://kiinnggss.github.io/ccna-workbench/",
    repoUrl: "https://github.com/kiinnggss/ccna-workbench",
    liveLabel: "Open CCNA Workbench",
    cardBg: "#F3EFE7",
    cardInk: "#171A1E",
    cardMuted: "#5E6670",
    cardAccent: "#1D4ED8",
    cardBorder: "rgba(23, 26, 30, 0.14)",
    visualKind: "ccna",
    metrics: [
      { label: "Packet Tracer", value: "31 Devices", detail: "Routers, switches, printers, PCs & 10 cables" },
      { label: "Simulation", value: "7-Layer OSI", detail: "Live ARP, ICMP, DHCP, HTTP & PDU inspector" },
      { label: "Blueprint", value: "200-301 v1.1", detail: "9 guided labs, mastery checks & 60-Q mock" },
    ],
    tags: ["React 18", "TypeScript", "Cisco Packet Tracer", "IOS CLI", "OSI Simulation", "Offline PWA"],
    highlights: [
      "Complete Cisco Packet Tracer device and cable selection tray with 1:1 drag-and-drop, Physical power switches, pluggable modules, Desktop IP Config/CMD/Console Terminal/Web Browser, and Server DHCP/DNS/HTTP services.",
      "Realtime and Simulation modes with Capture/Forward stepping, animated PDU envelopes, protocol filters, and a 7-layer OSI Inbound/Outbound PDU inspector.",
      "Academic CCNA 200-301 v1.1 course with inline Mastery Checkpoints and one-tap links that launch straight into matching guided Packet Tracer labs.",
    ],
    topology: [
      "Packet Tracer Engine: Multi-hop L1-L7 path tracing, cable pinout physics, VLAN isolation, ARP caching, and DHCP DORA leases.",
      "Cisco IOS Engine: 10 stateful CLI modes supporting VLANs, 802.1Q trunks, Rapid PVST+ v1.1 guards, OSPFv2, NAT/PAT, and Extended ACLs.",
      "Offline PWA: Zero-backend Vite + Workbox static deployment on GitHub Pages.",
    ],
  },
  {
    id: "isaac-profile",
    slot: "10",
    shortName: "About Isaac",
    title: "Isaac Gbodimowo",
    subtitle: "Profile & Resume · Work 10",
    tagline: "Software engineering meets physical-layer infrastructure in Lagos, Nigeria.",
    summary:
      "B.Sc. Computer Science graduate from Babcock University combining full-stack TypeScript and Python systems with hands-on Cisco switching, wireless radios, structured cabling, and hardware diagnostics at Tosett Agro Allied Industry.",
    year: "2021 - 2026",
    role: "Software & NetOps Engineer",
    category: "Profile & Credentials",
    liveUrl: "https://kiinnggss.github.io/isaac-portfolio/",
    repoUrl: "https://github.com/kiinnggss",
    liveLabel: "Open Main Portfolio",
    cardBg: "#EFE9DC",
    cardInk: "#181512",
    cardMuted: "#625B51",
    cardAccent: "#9A6B2F",
    cardBorder: "rgba(24, 21, 18, 0.14)",
    visualKind: "image",
    imageSrc: "./images/isaac-portrait.webp",
    imageAlt: "Official portrait of Gbodimowo Isaac",
    metrics: [
      { label: "Degree", value: "B.Sc. CS", detail: "Babcock University (2021 - 2025)" },
      { label: "Current Role", value: "NYSC IT", detail: "Tosett Agro Allied Infrastructure" },
      { label: "Location", value: "Lagos", detail: "Available for remote & hybrid roles" },
    ],
    tags: ["TypeScript", "React / Next.js", "Python / FastAPI", "Cisco IOS", "Structured Cabling", "PWA"],
    highlights: [
      "IT & Network Infrastructure Support (NYSC) at Tosett Agro Allied: Cisco switches, wireless radios, UPS, printers, and RJ45 cabling.",
      "Computer Science & Programming Instructor at Edkints International School: Python, algorithms, and debugging labs.",
      "Web Developer Intern at Hoffenheim Tech: production client portals, REST APIs, and technical handover.",
    ],
    topology: [
      "Software Portfolio: https://kiinnggss.github.io/isaac-portfolio/",
      "NetOps Portfolio: https://kiinnggss.github.io/isaac-netops-portfolio/",
      "Direct Contact: isaacgbodimowo@gmail.com",
    ],
  },
];

export const EXPERIENCE: ExperienceItem[] = [
  {
    period: "NYSC · Infrastructure",
    dates: "2026 - Present",
    role: "IT & Network Infrastructure Support",
    organization: "Tosett Agro Allied Industry",
    location: "Ogun State, Nigeria",
    summary:
      "Commissioned Cisco switches, network hubs, and wireless radios; terminated RJ45 structured cabling; diagnosed desktops, printers, and UPS units.",
    tags: ["Cisco Switching", "Wireless Radios", "RJ45 Cabling", "Hardware Diagnostics"],
  },
  {
    period: "Instruction",
    dates: "2025",
    role: "Computer Science & Programming Instructor",
    organization: "Edkints International School",
    location: "Lagos, Nigeria",
    summary:
      "Taught Python programming, algorithmic problem-solving, structured debugging, and computer hardware fundamentals.",
    tags: ["Python", "Algorithms", "Curriculum Design"],
  },
  {
    period: "Industry",
    dates: "2023",
    role: "Web Developer Intern",
    organization: "Hoffenheim Tech",
    location: "Lagos, Nigeria",
    summary:
      "Built client web portals, REST API integrations, sanitized intake pipelines, and responsive component systems.",
    tags: ["React", "Next.js", "Node.js", "REST APIs"],
  },
  {
    period: "Education",
    dates: "2021 - 2025",
    role: "B.Sc. in Computer Science",
    organization: "Babcock University",
    location: "Ogun / Lagos, Nigeria",
    summary:
      "Core training across operating systems, data structures, relational databases, and practical Cisco networking labs.",
    tags: ["Computer Science", "Networking", "Databases"],
  },
];
