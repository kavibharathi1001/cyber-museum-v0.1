# The 3D Cyber Museum

> **An interactive, walkable 3D cybersecurity museum built with Next.js 15, TypeScript, Tailwind CSS, and Three.js — curating 50 years of cryptography, historic breaches, unsolved cyber mysteries, interactive attack-pattern visualizers, and foundational research papers.**


#Live
https://cyber-museum-v0-1.vercel.app/

https://sites.google.com/d/1uPgg_GYHpRg-6DwB0dRkVNAimoorc7AC/p/1pPPxHV__FaxH9inbEY9K-ko15Uk6F0LN/edit


---

## Overview

Most cybersecurity resources are flat walls of text or scattered PDFs. **The 3D Cyber Museum** reimagines cybersecurity history and defense engineering as a physical, studio-lit architectural exhibition inspired by the **National Cryptologic Museum**, the **International Spy Museum**, and **Ars Electronica Deep Space**.

Visitors spawn inside a domed **Central Rotunda** beneath **The Cyber Aegis & Living Cipher Crest**, explore four color-coded gallery wings in first-person 3D, click any glass vitrine to read full museum-grade curatorial stories, flip live defensive toggles to watch 3D sculptures react in real time, and earn a downloadable **Cyber Archivist Clearance Certificate**.

---

## Architectural Wings & Curated Collection (39 Entries)

| Wing | Location | Accent | Curated Focus | Count |
| :--- | :--- | :--- | :--- | :---: |
| **Central Rotunda** | Atrium (`0, 0`) | Cyan / Brass | **The Cyber Aegis & Living Cipher Crest**, clickable 3D Reception Directory Kiosk, EVE-style Docent Bot, Glass Dome Oculus | Hub |
| **Hall of Innovations** | North Wing (`z < 0`) | `#06b6d4` | Diffie-Hellman (1976), RSA (1978), PGP (1991), Onion Routing / Tor (1996), Zero Trust NIST SP 800-207 (2020), Post-Quantum ML-KEM FIPS 203 (2024) | 6 |
| **The Breach Vault** | East Wing (`x > 0`) | `#f43f5e` | Proximity Laser Gate + Morris Worm (1988), ILOVEYOU (2000), Stuxnet (2010), Target POS (2013), Bangladesh Bank SWIFT Heist (2016), WannaCry (2017), NotPetya (2017), Equifax (2017), SolarWinds SUNBURST (2020), Log4Shell (2021) | 10 |
| **Unsolved Mysteries** | West Wing (`x < 0`) | `#a855f7` | Moonlight Maze (1996), Satoshi Nakamoto (2008), Cicada 3301 & *Liber Primus* (2012), The Shadow Brokers (2016), Bangladesh Bank Unrecovered $66M Trail (2016) | 5 |
| **Pattern Lab, Archive & Labs** | South Wing (`z > 0`) | `#10b981` | AI Prompt Injection Centerpiece (`EX-12`), 6 Interactive Attack Patterns (`PT-01`–`PT-06`), 7 Landmark Research Papers (`RP-01`–`RP-07`), 4 Hands-On Awareness Labs (`LAB-01`–`LAB-04`) | 18 |

---

## Key Features

### Studio-Lit 3D Museum Architecture & Sculptures
- **Pixar-Style 3D Craft & Studio Reflections**: Procedural `PMREMGenerator` environment reflections, three-point studio lighting (Hemisphere + Warm Key + Cool Rim), soft radial contact shadows beneath every pedestal and floating sculpture, and glossy beveled `THREE.ExtrudeGeometry` hero emblems.
- **Unique Physical Identity per Exhibit**: Every artifact has its own animated 3D model—including Erlenmeyer laboratory flasks (`EX-02`), a brass-and-obsidian master padlock (`EX-13`), a 3-layer crystal onion bulb (`EX-03`), titanium centrifuge rotors (`EX-04`), a sculpted beveled heart (`EX-15`), a stealth radar owl (`MY-01`), a winged Cicada crest (`MY-03`), a golden-pin CPU die (`PT-04`), an AI Companion Bot (`EX-12`), and emerald-and-brass archival tomes (`RP-01`–`RP-07`).
- **Organic Micro-Animations**: Expressive blinking and velocity-based squash-and-stretch on the EVE-style Docent Bot, elastic scale-bounce and rising spark bursts when clicking vitrines or flipping defensive toggles, and a proximity laser gate guarding the Breach Vault.
- **Gallery Lighting Modes**: Toggle live between **Vault Night** (dramatic dark exhibition lighting) and **Archival Daylight** (bright architectural slate gallery mode).

### Interactive Curatorial & Visitor Systems
- **3-Tab Museum Guide Reader**: Every exhibit opens a glassmorphic drawer with **Guide Story** (full multi-paragraph narrative), **Technical Anatomy** (step-by-step defensive breakdown), and **Timeline & IOCs** (chronological milestones, CVE/MITRE identifiers, and primary source links).
- **Web Speech API Audio Guide & Web Audio Ambience**: Listen to spoken narration of any exhibit's story and toggle procedural museum soundscapes.
- **Live 2D Floorplan Radar (`M`)**: Real-time minimap displaying your live position, heading arrow, visited emerald passport rings, and click-to-fly exhibit dots.
- **Chronology Timeline Scrubber (`1976 → 2025`)**: Jump chronologically across 12 defining eras in cybersecurity history.
- **Hands-On Codebreaker Terminal**: Interactive rotor-shift cipher station inspired by the National Cryptologic Museum.
- **Undercover Analyst Mission & Certification Quiz**: Track 5 cross-wing field objectives, complete the 5-question Debriefing Quiz, and download a high-resolution **Cyber Archivist Clearance Certificate PNG** or **3D Museum Snapshot PNG**.
- **Persistent Visitor Passport**: Automatically tracks visited exhibits (`Visited X/39`) via `localStorage`.

---

## Controls & Keyboard Shortcuts

| Action | Control / Shortcut |
| :--- | :--- |
| **Walk Galleries** | `W` `A` `S` `D` or `Arrow Keys` (or on-screen mobile D-pad) |
| **Look Around** | Click + Drag on the 3D viewport |
| **Inspect Exhibit / Open Directory** | Click any glass vitrine or the Rotunda Reception Desk |
| **360° Exhibit Orbit** | Click **Orbit** inside the Exhibit Drawer header |
| **Toggle Floorplan Radar** | `M` |
| **Search 39-Entry Archive** | `/` |
| **Visitor Controls Guide** | `?` |
| **Close Open Drawer / Modal** | `Esc` |

---

## Tech Stack

- **Framework**: Next.js 15 (App Router) + React 19
- **Language**: TypeScript 5.7
- **3D Engine**: Three.js (`WebGLRenderer`, `PMREMGenerator`, `ExtrudeGeometry`, `CanvasTexture`, `Raycaster`)
- **Styling**: Tailwind CSS 3.4 + Google Fonts (`Space Grotesk`, `Inter`, `JetBrains Mono`)
- **Icons**: Lucide (`lucide`)
- **Audio & Narration**: Browser Web Audio API + Web Speech Synthesis API

---

## Project Structure

```text
cyber-museum-nextjs/
├── package.json
├── next.config.ts
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.mjs
├── README.md
└── src/
    ├── app/
    │   ├── layout.tsx                   # Root metadata & Google Fonts
    │   ├── globals.css                  # Tailwind directives & glassmorphic UI styles
    │   └── page.tsx                     # Dynamic client-only entry point (ssr: false)
    ├── components/
    │   ├── CyberMuseumExperience.tsx    # React client wrapper with lifecycle cleanup
    │   └── museumShellHtml.ts           # Semantic HUD, Drawer, Radar & Modal templates
    ├── data/
    │   └── museumData.ts                # Typed MUSEUM_ITEMS (39 entries) & WING_TELEPORTS
    └── lib/
        └── initMuseumEngine.ts          # Full Three.js scene, sculptures, physics & UI engine
```

---

## Getting Started

### Prerequisites
- **Node.js** `18.18+` (or `20+` LTS)
- **npm** `9+`

### Local Development
```bash
# 1. Unzip or clone the repository
cd cyber-museum-nextjs

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Open [http://localhost:3000](https://www.google.com/search?q=http%3A%2F%2Flocalhost%3A3000) in your browser.

### Production Build & Deployment
```bash
npm run build
npm start
```

This project is zero-backend and static/client-ready — deploy directly to **Vercel** by importing the repository and using the default Next.js build settings.

---

## Educational & Defensive Ethics Note

All breach case studies, attack-pattern visualizers, and awareness labs inside **The 3D Cyber Museum** are strictly **educational, historical, and defensive**. Technical descriptions focus on verified historical mechanisms, public advisories (NIST, CISA, MITRE ATT&CK, OWASP), and architectural mitigations — containing no functional exploit code or live attack payloads.

---

## Primary Sources & References

Curatorial narratives and technical identifiers are grounded in primary publications including **NIST** (SP 800-207, FIPS 203), **CISA** (AA21-356A), **MITRE ATT&CK & ATLAS**, **OWASP Top 10 for LLM Applications (2025)**, **IEEE Transactions on Information Theory**, **Communications of the ACM**, and **USENIX Security**.
