# RAMJet Galaxy

Windows gaming RAM cleaner and bloatware killer.

Made by @du2z

RAMJet Galaxy shows live memory usage, trims process working sets, and closes selected background apps. The UI is built with React, TypeScript, and Tailwind. The Windows host is Rust with WebView2.

![RAMJet Galaxy overview](previews/ramjet_galaxy_1060x690.png)

## Build

Build the frontend first so the host can embed `frontend/dist/index.html`:

```bash
cd frontend && npm install && npm run build
cd ../host && cargo build --release
```

A Windows release build produces `host/target/release/RAMJet_Pro.exe`.
