# Changelog

## 1.0.5

### Deshacer / Rehacer
- Historial atómico de ruta y pose inicial (`sections` + `initialPose`), hasta 50 pasos.
- Botones **Deshacer** / **Rehacer** en la barra de herramientas (también en menú móvil).
- Atajos: `Ctrl+Z`, `Ctrl+Y` y `Ctrl+Shift+Z` (no interceptan el undo nativo dentro de inputs).
- Un arrastre, dibujo continuo o borrado sostenido cuenta como **un solo paso**.
- Edición numérica (GIRO/MOV, pose) se confirma al salir del campo (`blur`/Enter).
- Importar misión o cambiar unidad limpia el historial para evitar estados incompatibles.
- Undo/Redo detiene la reproducción y restaura una pose coherente.

### Técnico
- Nuevos módulos `domain/missionHistory.js` y `hooks/useMissionHistory.js` con transacciones.
- Instrumentación de canvas, paneles de secciones y opciones.

## 1.0.4

### Etiquetas de puntos
- Los puntos ahora tienen etiquetas automáticas S1-A, S1-B, S2-A, etc. (sección-letra)
- Soporte opcional para alias/nombres personalizados de puntos
- Campos estables `id`, `label`, `displayName` en todos los puntos

### Tramos en acciones
- Cada acción muestra el tramo de ruta correspondiente
- Primer punto: "Inicio → S1-A"
- Puntos subsecuentes: "S1-A → S1-B"
- Entre secciones: "S1-C → S2-A"
- Acciones GIRO y MOV del mismo destino comparten el mismo chip de tramo

### Interfaz
- Scrubber muestra etiquetas de puntos (Inicio, S1-A, S1-B) en lugar de números
- Nodos en canvas etiquetados con S1-A (no números 1,2,3)
- Orden mejorado de controles: Reproducir → Control → Punto → Velocidad
- Nueva opción de tamaño de letra global (Pequeño/Normal/Grande/Muy grande)

### Técnico
- Nuevo módulo `waypointLabels.js` con lógica de generación de etiquetas
- Nuevo módulo `appPreferencesStorage.js` para persistencia de preferencias
- Compatibilidad con JSON v2: campos opcionales id, label, displayName
- Normalización automática al importar misiones antiguas

## 1.0.3

- El scrubber punto a punto se movió a la barra de herramientas, junto al control de velocidad (ya no cubre el mapa).
- Números de secuencia de movimientos/giros más grandes y legibles en el panel de secciones.

## 1.0.2

### Reproducción inspeccionable
- Al terminar una misión/sección el robot **permanece en la pose final** (ya no salta al origen).
- Botón **■** vuelve explícitamente a la pose inicial.
- Controles **punto anterior / siguiente**.
- **Scrubber** para inspeccionar la pose en cada punto.
- Opción global y por waypoint: **pausa automática al llegar**.
- Overlay de canvas muestra acción y punto actuales.

### Técnico
- Nuevo timeline puro (`playbackTimeline.js`) y contrato de fases: idle | running | paused | finished | scrubbing.
- Vitest + tests de timeline y pathCalculator.
