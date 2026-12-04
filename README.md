# WRO App – Mission and route planner for robots

Created by [@xhuderlanz](https://github.com/xhuderlanz)

Web/desktop application to design and simulate robot routes on the official **World Robot Olympiad (WRO)** mats. It lets you draw the route on a canvas, automatically get the instructions (turns and moves), and export/import missions as JSON with coordinates in millimeters.

![React](https://img.shields.io/badge/React-19-61dafb?logo=react)
![Vite](https://img.shields.io/badge/Vite-7-646cff?logo=vite)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss)
![Electron](https://img.shields.io/badge/Electron-Windows-47848f?logo=electron)

---

## Features

- **Official WRO 2025/2026 mats:** Junior, Elementary, RoboSports Double Tennis and a custom mat (background image).
- **Visual route editing:** Waypoints on a canvas with dragging, per-segment reverse and robot center/tip reference.
- **Undo / Redo:** Route and initial pose history (buttons and `Ctrl+Z` / `Ctrl+Y` shortcuts), with continuous gestures grouped into a single step.
- **Automatic instruction calculation:** Turns (degrees) and moves (cm or mm) ready to transfer to the robot code.
- **Simulation (playback):** Playback of the full mission or by section, in forward or reverse direction. Keeps the final pose, allows step-by-step playback by point, an inspection scrubber and a configurable auto-pause.
- **Obstacles and collisions:** Rectangles with position, size and rotation; optional collision detection with the route (configurable margin).
- **Mission markers:** Targets and zones with shapes and labels.
- **Export and import:** Full mission, obstacles and markers in JSON with `coordSystem: "mm"` and a 2362×1143 mm mat for integration with other tools.

The application is **frontend-only**: it requires no server or database; everything runs in the browser (or in the desktop app) and persistence is handled through JSON files and `localStorage`.

---

## For end users (no Node / no npm)

### How to open

1. Download the installer `WRO-Planner-Setup-1.0.5.exe` (shared with you by whoever builds the app).
2. **Double-click** the installer.
3. If Windows SmartScreen shows a warning ("Windows protected your PC"), click **More info** → **Run anyway**. This is normal for installers without a paid digital signature.
4. When the installation finishes, open **WRO Planner** from the desktop shortcut or the Start menu.

You don't need internet, Node.js or npm. The app works completely offline (mats, drawing, export/import and `localStorage`).

### Requirements

- Windows 10 or 11 (64-bit)
- Chromium browser included in the app (Chrome does not need to be installed)

---

## How to publish / share (for whoever builds the installer)

On **your** development PC (this one does need Node/npm):

```bash
cd build_app
npm install
npm run package:windows
```

This generates the production build and the installer at:

```
build_app/release/WRO-Planner-Setup-1.0.5.exe
```

> **Note:** temporary packaging is done in `%TEMP%` to avoid OneDrive locks, and then the `.exe` is copied to `build_app/release/`.

**What you share:** only that `.exe` (USB, OneDrive, email, etc.).

**What the other person receives:** the installer; they open it with a double-click and that's it.

| Role | What they do | Tools |
|-----|----------|--------------|
| You (developer) | `npm run package:windows` once per version | Node + npm |
| End user | Double-click the `.exe` | None |

---

## Local development (unchanged)

It still works the same as before:

```bash
cd build_app
npm install
npm run dev
```

Open in the browser the URL that Vite shows (usually `http://localhost:5173`).

### Other commands

| Command | Description |
|---------|-------------|
| `npm run build` | Production build (`dist/` folder) |
| `npm run preview` | Preview the build in the browser |
| `npm run package:windows` | Build + Windows installer (NSIS) |
| `npm run lint` | Run ESLint |

---

## Project structure

```
build_app/
├── electron/                  # Desktop shell (Electron)
│   ├── main.cjs               # Main process
│   └── preload.cjs
├── src/
│   ├── wro-planner/           # WRO planner
│   │   ├── WROPlaybackPlanner.jsx   # Main component and state
│   │   ├── CanvasBoard.jsx          # Canvas (mat, route, robot)
│   │   ├── TopBar.jsx               # Top bar and controls
│   │   ├── SectionsPanel.jsx        # Sections list
│   │   ├── WaypointsPanel.jsx       # Waypoints and instructions
│   │   ├── OptionsPanel.jsx         # Settings (field, robot, grid, etc.)
│   │   └── domain/                  # Logic with no React dependencies
│   ├── App.jsx
│   └── main.jsx
├── DOCUMENTACION_TECNICA.md   # Architecture and design
├── EXPORT_IMPORT_FORMAT.md    # JSON format for integration
└── package.json
```

---

## Documentation

- **[DOCUMENTACION_TECNICA.md](build_app/DOCUMENTACION_TECNICA.md)** – Architecture, components, flows and algorithms.
- **[EXPORT_IMPORT_FORMAT.md](build_app/EXPORT_IMPORT_FORMAT.md)** – Export/import format (missions, obstacles and markers) in mm for external integration.

---

## Technologies

- **React 19** – UI and state
- **Vite (rolldown-vite)** – Build and dev server
- **Tailwind CSS 4** – Styling
- **Electron** – Windows desktop packaging (optional; the web flow with `npm run dev` is kept)
- **JavaScript (ES modules) + JSX** – No TypeScript

---

## Credits

Created by [@xhuderlanz](https://github.com/xhuderlanz) · [Repository](https://github.com/xhuderlanz/WRO-APP-VERSION-2)

---

## License

[Specify your license here, for example: MIT, GPL, or "Educational use".]

---

## Contributing

Contributions are welcome. Open an *issue* or a *pull request* if you want to suggest improvements or fixes.
