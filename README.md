# WRO App – Planificador de misiones y rutas para robots

Creado por [@xhuderlanz](https://github.com/xhuderlanz)

Aplicación web/escritorio para diseñar y simular rutas de robots sobre tapetes oficiales de la **World Robot Olympiad (WRO)**. Permite dibujar la ruta en un lienzo, obtener automáticamente las instrucciones (giros y avances) y exportar/importar misiones en JSON con coordenadas en milímetros.

![React](https://img.shields.io/badge/React-19-61dafb?logo=react)
![Vite](https://img.shields.io/badge/Vite-7-646cff?logo=vite)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss)
![Electron](https://img.shields.io/badge/Electron-Windows-47848f?logo=electron)

---

## Características

- **Tapetes oficiales WRO 2025/2026:** Junior, Elementary, RoboSports Double Tennis y tapete personalizado (imagen de fondo).
- **Edición visual de la ruta:** Waypoints en un canvas con arrastre, reversa por tramo y referencia centro/punta del robot.
- **Deshacer / Rehacer:** Historial de ruta y pose inicial (botones y atajos `Ctrl+Z` / `Ctrl+Y`), con gestos continuos agrupados en un solo paso.
- **Cálculo automático de instrucciones:** Giros (grados) y avances (cm o mm) listos para trasladar al código del robot.
- **Simulación (playback):** Reproducción de la misión completa o por sección, en sentido normal o inverso. Conserva la pose final, permite paso a paso por punto, scrubber de inspección y pausa automática configurable.
- **Obstáculos y colisiones:** Rectángulos con posición, tamaño y rotación; detección opcional de colisión con la ruta (margen configurable).
- **Marcadores de misión:** Objetivos y zonas con formas y etiquetas.
- **Exportación e importación:** Misión completa, obstáculos y marcadores en JSON con `coordSystem: "mm"` y tapete 2362×1143 mm para integración con otras herramientas.

La aplicación es **frontend-only**: no requiere servidor ni base de datos; todo se ejecuta en el navegador (o en la app de escritorio) y la persistencia se hace mediante archivos JSON y `localStorage`.

---

## Para usuarios finales (sin Node / sin npm)

### Cómo abrir

1. Descarga el instalador `WRO-Planner-Setup-1.0.5.exe` (te lo comparte quien genera la app).
2. Haz **doble clic** en el instalador.
3. Si Windows SmartScreen muestra una advertencia (“Windows protegió tu PC”), pulsa **Más información** → **Ejecutar de todas formas**. Esto es normal en instaladores sin firma digital de pago.
4. Al terminar la instalación, abre **WRO Planner** desde el acceso directo del escritorio o el menú Inicio.

No necesitas internet, Node.js ni npm. La app funciona completamente offline (tapetes, dibujo, export/import y `localStorage`).

### Requisitos

- Windows 10 o 11 (64 bits)
- Navegador Chromium incluido en la app (no hace falta Chrome instalado)

---

## Cómo publicar / compartir (quién genera el instalador)

En **tu** PC de desarrollo (sí necesita Node/npm):

```bash
cd build_app
npm install
npm run package:windows
```

Eso genera el build de producción y el instalador en:

```
build_app/release/WRO-Planner-Setup-1.0.5.exe
```

> **Nota:** el empaquetado temporal se hace en `%TEMP%` para evitar bloqueos de OneDrive y luego se copia el `.exe` a `build_app/release/`.

**Qué compartes:** solo ese `.exe` (USB, OneDrive, correo, etc.).

**Qué recibe la otra persona:** el instalador; lo abre con doble clic y ya.

| Rol | Qué hace | Herramientas |
|-----|----------|--------------|
| Tú (desarrollador) | `npm run package:windows` una vez por versión | Node + npm |
| Usuario final | Doble clic en el `.exe` | Ninguna |

---

## Desarrollo local (sin cambios)

Sigue funcionando igual que antes:

```bash
cd build_app
npm install
npm run dev
```

Abre en el navegador la URL que muestre Vite (normalmente `http://localhost:5173`).

### Otros comandos

| Comando | Descripción |
|---------|-------------|
| `npm run build` | Build de producción (carpeta `dist/`) |
| `npm run preview` | Vista previa del build en el navegador |
| `npm run package:windows` | Build + instalador Windows (NSIS) |
| `npm run lint` | Ejecutar ESLint |

---

## Estructura del proyecto

```
build_app/
├── electron/                  # Shell de escritorio (Electron)
│   ├── main.cjs               # Proceso principal
│   └── preload.cjs
├── src/
│   ├── wro-planner/           # Planificador WRO
│   │   ├── WROPlaybackPlanner.jsx   # Componente principal y estado
│   │   ├── CanvasBoard.jsx          # Lienzo (tapete, ruta, robot)
│   │   ├── TopBar.jsx               # Barra superior y controles
│   │   ├── SectionsPanel.jsx        # Lista de secciones
│   │   ├── WaypointsPanel.jsx       # Waypoints e instrucciones
│   │   ├── OptionsPanel.jsx         # Configuración (campo, robot, grid, etc.)
│   │   └── domain/                  # Lógica sin dependencias de React
│   ├── App.jsx
│   └── main.jsx
├── DOCUMENTACION_TECNICA.md   # Arquitectura y diseño
├── EXPORT_IMPORT_FORMAT.md    # Formato JSON para integración
└── package.json
```

---

## Documentación

- **[DOCUMENTACION_TECNICA.md](build_app/DOCUMENTACION_TECNICA.md)** – Arquitectura, componentes, flujos y algoritmos.
- **[EXPORT_IMPORT_FORMAT.md](build_app/EXPORT_IMPORT_FORMAT.md)** – Formato de exportación/importación (misiones, obstáculos y marcadores) en mm para integración externa.

---

## Tecnologías

- **React 19** – Interfaz y estado
- **Vite (rolldown-vite)** – Build y dev server
- **Tailwind CSS 4** – Estilos
- **Electron** – Empaquetado de escritorio Windows (opcional; el flujo web con `npm run dev` se mantiene)
- **JavaScript (ES modules) + JSX** – Sin TypeScript

---

## Créditos

Creado por [@xhuderlanz](https://github.com/xhuderlanz) · [Repositorio](https://github.com/xhuderlanz/WRO-APP-VERSION-2)

---

## Licencia

[Indica aquí tu licencia, por ejemplo: MIT, GPL, o "Uso educativo".]

---

## Contribuciones

Las contribuciones son bienvenidas. Abre un *issue* o un *pull request* si quieres proponer mejoras o correcciones.
