<div align="center">

# RAMJet Galaxy

**Windows Gaming RAM Cleaner & Bloatware Killer**

*made by [@du2z](https://github.com/qkci)*

[![Windows](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D4?style=flat-square&logo=windows)](https://github.com/qkci/RamJet-Cleaner)
[![Rust](https://img.shields.io/badge/Host-Rust%20%2B%20WebView2-DEA584?style=flat-square&logo=rust)](https://github.com/qkci/RamJet-Cleaner)
[![React](https://img.shields.io/badge/UI-React%20%2B%20TypeScript-61DAFB?style=flat-square&logo=react)](https://github.com/qkci/RamJet-Cleaner)

</div>

---

## Features

- **One-Click RAM Clean** — Trims working sets across idle background processes to free up memory before or during gaming sessions.
- **Game & System Protection** — Automatically protects Windows core services, WebView2, active games, and RAMJet itself so nothing important gets killed.
- **Bloatware Killer** — Scans and closes heavy background apps and overlays eating up RAM in the background.
- **Live Telemetry** — Real-time RAM usage gauge, memory history chart, and per-process breakdown inside a pitch-black galaxy UI.
- **Run as Administrator** — Launches elevated automatically so memory trimming works across all user and background processes.

## Tech Stack

- **Frontend:** React 18, TypeScript, Tailwind CSS, Vite (`vite-plugin-singlefile`)
- **Native Host:** Rust (`tao` + `wry` Windows WebView2 + `windows-sys`)

## Build from Source

### Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- [Rust](https://rustup.rs/) (stable toolchain)
- Windows 10/11 with Microsoft Edge WebView2 Runtime

### Steps

```bash
# 1. Build the single-file frontend bundle
cd frontend
npm install
npm run build

# 2. Build the Windows executable
cd ../host
cargo build --release
```

The compiled binary will be at `host/target/release/RAMJet_Pro.exe`.

## License

All rights reserved — made by **@du2z**.
