# Documento técnico – WRO App

## 1. Introducción

### 1.1 Contexto del problema

En competencias como la World Robot Olympiad (WRO), los equipos deben programar un robot para recorrer un tapete de dimensiones fijas, cumplir misiones en posiciones concretas y, en muchos casos, evitar obstáculos. Diseñar la ruta a mano (calculando ángulos y distancias) es propenso a errores y dificulta iterar rápido. Además, no siempre se dispone de una representación visual del tapete oficial ni de una forma estándar de guardar o intercambiar misiones entre equipos o con el robot.

### 1.2 Motivación del proyecto

El proyecto nace de la necesidad de disponer de una herramienta única que permita: visualizar el tapete oficial WRO, dibujar la ruta de forma intuitiva, obtener automáticamente la secuencia de órdenes (giros y avances) que el robot debe ejecutar, simular el recorrido en pantalla y exportar/importar misiones en un formato en milímetros para poder reutilizarlas en código o en otras aplicaciones.

### 1.3 Resumen de qué hace el proyecto

WRO App es una aplicación web que funciona como **planificador de misiones y rutas** para robots en tapetes WRO. El usuario elige un tapete (Junior, Elementary o RoboSports Double Tennis 2025, o uno personalizado), define la pose inicial del robot y dibuja la ruta colocando waypoints en un lienzo. La aplicación calcula en tiempo real los giros y desplazamientos entre puntos, permite reproducir la ruta (playback) en pantalla, opcionalmente define obstáculos y marcadores de misión, y exporta/importa misiones, obstáculos y marcadores en JSON con coordenadas en milímetros respecto al tapete estándar (2362×1143 mm).

---

## 2. Definición del proyecto

### 2.1 Descripción general del sistema

El sistema es una **aplicación de una sola página (SPA)** que se ejecuta en el navegador. No requiere servidor propio ni base de datos: toda la lógica de planificación, cálculo de ruta y detección de colisiones se ejecuta en el cliente. Los datos se persisten mediante exportación a archivos JSON y se pueden reutilizar en otras herramientas o en el código del robot.

### 2.2 Alcance

**Incluye:**

- Visualización de tapetes oficiales WRO 2025 (Junior, Elementary, RoboSports Double Tennis) y tapete personalizado (imagen de fondo).
- Edición de la pose inicial del robot (posición y orientación).
- Creación y edición de rutas por secciones y waypoints (dibujo en canvas, arrastre de puntos, reversa por tramo, referencia centro/punta del robot).
- Cálculo automático de instrucciones (giro en grados, avance en cm o mm) y generación de acciones de playback.
- Reproducción (playback) de la misión completa o por sección, en sentido normal e inverso.
- Obstáculos rectangulares (posición, tamaño, rotación) y detección de colisión opcional con la ruta (con margen configurable).
- Marcadores de misión (objetivos/zona) con formas y etiquetas, sin detección de colisión.
- Exportación e importación de: (1) misión completa (ruta, grid, robot, pose inicial, secciones), (2) obstáculos, (3) marcadores de misión; formato JSON con `coordSystem: "mm"` y tapete 2362×1143 mm.
- Unidades configurables (cm o mm), cuadrícula, zoom y pan, regla, atajos de teclado y panel de instrucciones/waypoints.

**Queda fuera:**

- Control real del robot (no hay comunicación con hardware).
- Planificación automática de ruta (evitación de obstáculos por algoritmo); la ruta la define el usuario y la app solo advierte colisiones si está activada la opción.
- Servidor, autenticación y almacenamiento en la nube.
- Soporte para tapetes o reglamentos de otras temporadas distintas a 2025, salvo que se añadan como presets.

### 2.3 Objetivos específicos y requisitos principales

- Permitir diseñar una ruta completa sobre el tapete en mm y obtener la secuencia de órdenes (giro/avance) lista para trasladar al código del robot.
- Mantener una única fuente de verdad (secciones y waypoints en mm) y recalcular toda la ruta de forma determinista al editar (arquitectura "rubber-band").
- Soportar formato de exportación/importación documentado (versión 2 para misiones, coordenadas en mm) para integración con aplicaciones externas.
- Ofrecer playback fiel a la ruta actual y detenerlo automáticamente si la ruta cambia.
- Opcionalmente evitar o advertir rutas que crucen obstáculos (detección de colisión con margen configurable).

---

## 3. Arquitectura y componentes

### 3.1 Arquitectura general

La aplicación es **frontend-only** y se estructura en:

- **Capa de presentación:** componentes React (TopBar, CanvasBoard, SectionsPanel, WaypointsPanel, OptionsPanel, modales).
- **Componente orquestador:** `WROPlaybackPlanner`, que mantiene el estado (campo, secciones, pose inicial, obstáculos, misiones, opciones de visualización y reproducción) y delega el cálculo de ruta a módulos sin estado.
- **Capa de dominio:** módulos en `domain/` (constantes, geometría, pathCalculator, sections_stable, collision, playback, misiones, configuración del robot) que no dependen de React.
- **Datos:** estado en memoria; persistencia vía exportación/importación de JSON al sistema de archivos del usuario.

```mermaid
flowchart LR
  subgraph ui [Interfaz]
    TopBar[TopBar]
    Canvas[CanvasBoard]
    Sections[SectionsPanel]
    Waypoints[WaypointsPanel]
    Options[OptionsPanel]
  end
  subgraph core [Núcleo]
    WRO[WROPlaybackPlanner]
  end
  subgraph domain [Dominio]
    Constants[constants]
    Geometry[geometry]
    PathCalc[pathCalculator]
    SectionsStable[sections_stable]
    Collision[collision]
    Playback[playback]
  end
  TopBar --> WRO
  Canvas --> WRO
  Sections --> WRO
  Waypoints --> WRO
  Options --> WRO
  WRO --> Constants
  WRO --> Geometry
  WRO --> PathCalc
  WRO --> SectionsStable
  WRO --> Collision
  WRO --> Playback
```

### 3.2 Descripción de componentes

- **WROPlaybackPlanner:** Contiene el estado global (campo, grid, robot, secciones, pose inicial, obstáculos, misiones, modo de dibujo, zoom, etc.). Convierte secciones (en mm) a píxeles según el tamaño del canvas, llama al calculador de ruta (pathCalculator) y al hook de playback, y sincroniza una ref con la ruta actual para evitar clausuras obsoletas al iniciar la reproducción.
- **CanvasBoard:** Lienzo que dibuja el tapete, la cuadrícula, obstáculos, marcadores de misión, la ruta (segmentos) y el robot (pose actual o ghost). Gestiona interacción: dibujo de waypoints, arrastre de puntos y de la pose inicial, edición de obstáculos y misiones, regla, zoom/pan. Recibe los segmentos de ruta ya calculados y no modifica la lógica de cálculo.
- **TopBar:** Barra superior con controles de modo dibujo/edición, snap 45°, reproducción (misión/sección, normal/inversa, pausa, parar), regla, zoom, opciones rápidas y menú (obstáculos y misiones: añadir, exportar, importar).
- **SectionsPanel:** Lista de secciones (añadir, eliminar, expandir, visibilidad), exportar/importar misión completa y acceso a opciones.
- **WaypointsPanel:** Lista de waypoints de la sección seleccionada e instrucciones (giro/avance) derivadas; permite editar acciones manualmente (las waypoints se recalculan a partir de las acciones).
- **OptionsPanel:** Configuración de campo (preset, imagen de fondo), robot (dimensiones, imagen), cuadrícula, unidad (cm/mm), origen, regla, guía del cursor, velocidad de playback, etc.
- **Módulos de dominio:**
  - **constants:** Dimensiones del tapete (MAT_MM 2362×1143), presets de campo, valores por defecto de grid y robot, conversión mm↔px.
  - **geometry:** Normalización de ángulos, punto de referencia (centro/punta), poses después de acciones, construcción de polilíneas desde acciones y viceversa.
  - **pathCalculator:** Cálculo stateless de instrucciones (TURN/MOVE) y segmentos de trayectoria a partir de waypoints y pose inicial; generación de acciones de playback; aplanado de secciones a lista de waypoints.
  - **sections_stable:** Recalcular secciones a partir de puntos (y recalcular secciones siguientes de forma estable) para mantener coherencia al editar.
  - **collision:** Punto dentro de obstáculo, intersección segmento-obstáculo, colisión de "línea gruesa" (robot) con obstáculos (método de triple línea).
  - **playback:** Hook `usePlayback` que anima la pose del robot ejecutando una lista de acciones (rotate/move) con velocidad configurable.
  - **missions:** Formas y colores de marcadores, dibujo, hit-test y export/import de misiones (marcadores).
  - **robotConfigStorage:** Carga/guardado de dimensiones del robot en localStorage.

### 3.3 Comunicación e intercambio de información

- El estado vive en `WROPlaybackPlanner` (React state). Los paneles y el canvas reciben props y callbacks para leer y actualizar ese estado.
- Las coordenadas de ruta se almacenan en **mm** (tapete 2362×1143). Para pintar y para el pathCalculator se convierten a píxeles según el tamaño actual del canvas; así la escala se mantiene al redimensionar.
- Cada cambio en secciones (añadir/borrar/editar puntos o acciones) dispara un `useMemo` que recalcula `routeData` (waypoints aplanados, instrucciones, segmentos, acciones de playback). Una ref (`routeDataRef`) se actualiza con ese resultado para que los handlers de "iniciar misión/sección" usen siempre la ruta más reciente y no una clausura antigua.
- El playback recibe la lista de acciones y la pose inicial; no lee las secciones directamente. Si la ruta cambia, un `useEffect` detecta el cambio y detiene el playback.
- Exportación/importación: se lee/escribe JSON con `coordSystem: "mm"`; en importación, si el archivo viene en píxeles (formato legacy), se convierte a mm con las dimensiones del canvas de referencia documentadas.

---

## 4. Funcionamiento paso a paso

### 4.1 Flujo general

1. El usuario abre la aplicación; se carga el tapete por defecto (p. ej. Junior 2025) y una sección vacía.
2. Opcionalmente cambia el campo, ajusta la pose inicial (arrastrando el robot en el canvas o en opciones) y configura dimensiones del robot.
3. En modo dibujo, hace clic (o arrastra) en el canvas para añadir waypoints a la sección actual; la aplicación recalcula al vuelo las instrucciones y los segmentos.
4. Puede crear más secciones, reordenar waypoints (arrastrando), marcar tramos en reversa, cambiar referencia centro/punta y editar instrucciones en el panel de waypoints (las posiciones se recalculan a partir de las acciones).
5. Opcionalmente añade obstáculos y marcadores de misión; si la detección de colisiones está activa, se comprueba la ruta frente a obstáculos (con margen).
6. Reproduce la misión completa o solo la sección actual (normal o inversa) para verificar la trayectoria; si edita la ruta, el playback se detiene.
7. Exporta la misión (y/o obstáculos y marcadores) a JSON para guardar o intercambiar; más tarde puede importar el mismo archivo para continuar editando o usarlo en otra herramienta.

### 4.2 Casos de uso principales

**Diseñar una misión desde cero:** El usuario selecciona el tapete, coloca la pose inicial y va pinchando en el canvas para definir la ruta. La app muestra en tiempo real la polilínea, las instrucciones en cm/mm (giro, avance) y permite reproducir. Si necesita un tramo en reversa, activa "reversa" y añade el siguiente punto, o marca el waypoint ya creado como reversa. Puede dividir la ruta en secciones para reproducir solo un tramo o organizar la lógica.

**Reutilizar una misión guardada:** El usuario importa un JSON de misión (coordSystem mm). La app carga campo, grid, robot, pose inicial y secciones. Puede modificar waypoints o acciones y volver a exportar.

**Comprobar colisiones:** El usuario coloca obstáculos en el canvas (rectángulos con o sin rotación) y activa "evitar colisiones" con un margen (p. ej. 1,5 unidades). Al dibujar o mover waypoints, la app comprueba si el segmento (considerando el ancho del robot) cruza algún obstáculo inflado; puede usarse como guía para ajustar la ruta.

**Integración externa:** Una herramienta o script genera un JSON de misión con `version: 2`, `coordSystem: "mm"`, pose y puntos en mm (0–2362 en x, 0–1143 en y). La app importa el archivo y muestra la ruta; el usuario puede refinar en la UI y reexportar. Las acciones pueden omitirse en el JSON; la app las recalcula a partir de los puntos.

### 4.3 Algoritmos clave (en lenguaje claro)

- **Cálculo de ruta (pathCalculator):** Para cada waypoint se considera la pose actual del "robot virtual". Se calcula el vector al punto y la orientación objetivo (si el tramo es reversa, se suma π al ángulo). El giro es el menor ángulo entre la orientación actual y la objetivo (entre -180° y 180°). El avance es la distancia en línea recta. Se actualiza la pose virtual y se repite para el siguiente waypoint. Todo es determinista y sin estado interno.
- **Recalculo de secciones (sections_stable):** Cuando el usuario edita los puntos de una sección, se recalculan las acciones (ángulos y distancias) de esa sección. Las secciones siguientes dependen de la pose de salida de la anterior; por tanto, se recalculan en cascada sus puntos y acciones para mantener continuidad.
- **Detección de colisión:** Para un segmento de ruta se considera el "cuerpo" del robot (ancho). Se comprueba si el segmento central o los dos bordes (triple línea) intersectan algún obstáculo; los obstáculos pueden inflarse con un margen (padding). Se usa intersección segmento–segmento con rectángulos (rotados) para las aristas del obstáculo.
- **Playback:** Se parte de la pose inicial y se aplican secuencialmente las acciones (rotate: actualizar theta; move: actualizar x, y según theta y distancia). La pose resultante se pasa al componente que dibuja el robot; la velocidad de reproducción escala el tiempo de cada acción.

---

## 5. Detalles técnicos relevantes

### 5.1 Tecnologías y herramientas

- **React 19** y **React DOM:** interfaz de usuario y gestión de estado.
- **Vite (rolldown-vite):** empaquetado y servidor de desarrollo.
- **Tailwind CSS 4:** estilos y diseño adaptable.
- **JavaScript (ES modules) y JSX:** sin TypeScript en el código analizado.

Se eligió React por componente reutilizable y estado predecible; Vite por rapidez de build; Tailwind para una UI consistente sin escribir CSS a mano. No hay backend para simplificar despliegue y privacidad (todo corre en el navegador).

### 5.2 Diseño de datos

- **Misión (ruta):** Objeto con `version`, `timestamp`, `coordSystem: "mm"`, `fieldKey`, `grid`, `robot`, `initialPose` (x, y, theta en mm y radianes), `sections` (cada una: id, name, points[], actions[], color, isVisible), `unit` (cm/mm). Los puntos tienen x, y en mm; reverse, reference, heading opcional.
- **Obstáculos:** Array de objetos con id, x, y (centro en mm), w, h (mm), color, rotation (grados).
- **Marcadores de misión:** Array con id, x, y, size, color, shape, label, rotation, opacity (centro y tamaño en mm).
- **Tapete:** 2362 mm × 1143 mm; origen arriba-izquierda; X hacia la derecha, Y hacia abajo. Ángulos: radianes en pose/heading; grados en acciones de giro y en rotation de obstáculos/marcadores.

No hay base de datos; la persistencia es por archivos JSON descargados/subidos.

### 5.3 Rendimiento, seguridad y fiabilidad

- El recálculo de la ruta es en un `useMemo` que depende de secciones (en px), pose inicial (px) y píxeles por unidad; así se evita recalcular en cada frame. El uso de ref para la ruta actual evita que el playback use datos viejos.
- La aplicación no envía datos a servidores propios; los archivos se procesan en el cliente. Cualquier riesgo viene de archivos JSON importados (por ejemplo, tamaños enormes); no se ha implementado sanitización específica más allá del parseo JSON.
- La detección de colisiones es opcional; si está activa, solo se usa para feedback visual o advertencia, no para modificar automáticamente la ruta.

---

## 6. Escenarios de uso y ejemplos

**Escenario 1 – Preparación para una prueba en pista:** Un equipo tiene el tapete Junior 2025 en la mesa. Abre WRO App, selecciona "RoboMission Junior 2025", coloca el robot en la casilla de salida y dibuja la ruta hasta el primer objetivo, luego un tramo en reversa para dejar un objeto. Revisa las instrucciones en el panel (p. ej. "Girar 45°", "Avanzar 20 cm") y las copia o exporta la misión para generar código en su entorno. Después reproduce la misión en pantalla para verificar antes de probar en el robot.

**Escenario 2 – Compartir configuración de obstáculos:** El organizador del concurso define en la app los obstáculos oficiales del tapete y exporta `obstaculos_campo.json`. Los equipos importan ese archivo en su copia de WRO App y diseñan sus rutas evitando esas zonas (con la opción de colisión activa y margen adecuado).

**Escenario 3 – Integración con un generador de código:** Un script externo lee un JSON de misión (mm), traduce las acciones a las primitivas del robot (p. ej. SPIKE Prime o EV3) y genera el programa. WRO App se usa como editor visual estándar y como fuente de verdad de la geometría de la misión.

**Beneficios:** Menos errores de cálculo manual; iteración rápida; formato común en mm para intercambio; simulación antes de probar en robot; soporte oficial para tapetes WRO 2025.

---

## 7. Limitaciones y trabajo futuro

**Limitaciones actuales:** No hay control del robot ni planificación automática que evite obstáculos; la ruta la define íntegramente el usuario. El formato y los presets están orientados a WRO 2025/2026. La detección de colisiones no reordena ni modifica la ruta por sí sola. El historial de deshacer/rehacer cubre ruta y pose inicial, no obstáculos, marcadores ni preferencias visuales.

**Mejoras planificadas o posibles:** Soporte para más temporadas o tapetes; planificación automática (por ejemplo A* o variantes) con evitación de obstáculos; exportación directa a código (p. ej. Python para LEGO Education); modo "solo lectura" para jurado; y optimización para pantallas táctiles o tablets.

---

## 8. Conclusión

WRO App es una herramienta web de planificación de misiones y rutas para robots en tapetes WRO. Resuelve el problema de diseñar y verificar rutas de forma visual, obtener instrucciones en unidades reales (cm/mm) y compartir misiones en un formato estándar (JSON en mm). Está dirigida a equipos, docentes y organizadores de la WRO, y permite integrar con herramientas externas mediante el formato de exportación documentado. Como próximos pasos se recomienda seguir la documentación de formato ([EXPORT_IMPORT_FORMAT.md](EXPORT_IMPORT_FORMAT.md)) para cualquier integración y valorar las mejoras descritas en limitaciones y trabajo futuro según las necesidades de los usuarios.

---

*Documento generado a partir del análisis del código del proyecto WRO-APP-VERSION-2. Los datos técnicos corresponden al estado actual del repositorio (presets WRO 2025, tapete 2362×1143 mm, formato de misión versión 2).*
