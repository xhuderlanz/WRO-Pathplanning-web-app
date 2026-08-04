# Formato de exportación e importación – WRO Planner

Este documento describe los archivos JSON que la aplicación exporta e importa (misiones, obstáculos y misiones marcadores), el sistema de coordenadas y cómo una aplicación externa puede leer o generar esos datos.

---

## 1. Sistema de coordenadas y tapete

### 1.1 Referencia física

Todas las coordenadas de posición y tamaño se expresan respecto al **tapete de juego** (campo físico):

- **Dimensiones del tapete:** 2362 mm × 1143 mm (ancho × alto).
- **Origen:** Esquina superior izquierda del tapete.
- **Eje X:** hacia la derecha (0 … 2362 mm).
- **Eje Y:** hacia abajo (0 … 1143 mm).

Las unidades son **milímetros (mm)** salvo que se indique otra cosa (p. ej. en `unit` o en acciones en cm).

### 1.2 Campo `coordSystem`

En todos los formatos de exportación aparece:

- **`coordSystem: "mm"`**  
  Las posiciones y dimensiones (x, y, w, h, size) están en **milímetros** respecto al tapete 2362×1143 mm.

Si el archivo **no** tiene `coordSystem` o tiene otro valor, se considera formato **legacy** (coordenadas en píxeles de un canvas de referencia 800×387), útil solo para compatibilidad con versiones antiguas. Para aplicaciones externas se recomienda **usar siempre `coordSystem: "mm"`** y datos en mm.

---

## 2. Exportación / importación de misión (ruta completa)

**Archivo típico:** `wro_mission_YYYY-MM-DD.json`

### 2.1 Estructura global

```json
{
  "version": 2,
  "timestamp": 1234567890123,
  "coordSystem": "mm",
  "fieldKey": "double-tennis",
  "grid": { ... },
  "robot": { ... },
  "initialPose": { ... },
  "sections": [ ... ],
  "unit": "cm"
}
```

| Campo          | Tipo   | Descripción |
|----------------|--------|-------------|
| `version`      | number | Versión del formato (actual: 2). |
| `timestamp`    | number | Marca de tiempo Unix (ms) al exportar. |
| `coordSystem`  | string | `"mm"`: posiciones y tamaños en mm en el tapete. |
| `fieldKey`     | string | Preset de campo: `"junior"`, `"elementary"`, `"double-tennis"`, `"custom"`. |
| `grid`         | object | Parámetros de la cuadrícula (tamaño de celda, color, etc.). |
| `robot`        | object | Dimensiones y opciones del robot. |
| `initialPose`  | object | Pose inicial del robot en el tapete (mm y radianes). |
| `sections`     | array  | Secciones de la ruta; cada una tiene waypoints en mm. |
| `unit`         | string | Unidad de interfaz: `"cm"` o `"mm"` (afecta grid/robot en la UI). |

### 2.2 `initialPose`

Punto de partida del robot en el tapete.

```json
{
  "x": 354,
  "y": 354,
  "theta": 0
}
```

- **x, y:** Posición del centro (o eje de ruedas) en **mm** (0–2362 en X, 0–1143 en Y).
- **theta:** Orientación en **radianes** (0 = eje X positivo; ángulo en sentido antihorario).

### 2.3 `sections`

Cada elemento describe una sección de la ruta (grupo de waypoints).

```json
{
  "id": "sec_abc123",
  "name": "Sección 1",
  "points": [ ... ],
  "actions": [ ... ],
  "color": "#0ea5e9",
  "isVisible": true
}
```

| Campo       | Tipo   | Descripción |
|-------------|--------|-------------|
| `id`        | string | Identificador único de la sección. |
| `name`      | string | Nombre mostrado. |
| `points`    | array  | Waypoints de la sección (en mm). |
| `actions`   | array  | Lista de acciones (girar / avanzar) derivada de los puntos. |
| `color`     | string | Color hex para la ruta. |
| `isVisible` | boolean| Si la sección se dibuja y se usa en la ruta. |

### 2.4 Puntos de una sección (`sections[].points`)

Cada waypoint está en **mm** en el tapete.

```json
{
  "id": "wp_abc123",
  "label": "S1-A",
  "displayName": "Base",
  "x": 500,
  "y": 400,
  "reverse": false,
  "reference": "center",
  "heading": 0.7853981633974483
}
```

| Campo      | Tipo    | Descripción |
|------------|---------|-------------|
| `id`       | string  | Identificador único del punto (desde v1.0.4; se genera si falta). |
| `label`    | string  | Etiqueta automática del punto: `S{sección}-{letra}` (desde v1.0.4; se genera si falta). |
| `displayName` | string | Alias opcional del punto, mostrado como "S1-A · Base" (desde v1.0.4; opcional). |
| `x`, `y`   | number  | Posición en **mm** (rango X: 0–2362, Y: 0–1143). |
| `reverse`  | boolean | Si el tramo hasta este punto se recorre en reversa. |
| `reference`| string  | Punto de referencia del robot: `"center"` o `"tip"`. |
| `heading`  | number  | Orientación al llegar al punto, en **radianes** (opcional; se puede recalcular). |

### 2.5 Acciones de una sección (`sections[].actions`)

Secuencia de órdenes para el robot. Las distancias suelen estar en la **unidad de interfaz** (`unit`: cm o mm).

```json
[
  { "type": "rotate", "angle": 45 },
  { "type": "move", "distance": 20.5, "reference": "center" },
  { "type": "rotate", "angle": -90 },
  { "type": "move", "distance": 15, "reference": "tip" }
]
```

| Tipo     | Campos relevantes | Descripción |
|----------|-------------------|-------------|
| `rotate` | `angle` (number)  | Giro en **grados** (positivo = antihorario). |
| `move`   | `distance` (number), `reference` (string) | Avance en **cm** o **mm** según `unit`; `reference`: `"center"` o `"tip"`. |

### 2.6 `grid`

Opciones de la cuadrícula de fondo (valores por defecto orientativos).

```json
{
  "cellSize": 1,
  "pixelsPerUnit": 5,
  "lineAlpha": 0.35,
  "offsetX": 0,
  "offsetY": 0,
  "color": "#ffffff"
}
```

- `cellSize`: Tamaño de celda en la unidad actual (cm/mm).
- `offsetX`, `offsetY`: Desplazamiento del origen de la cuadrícula (en la misma unidad).

### 2.7 `robot`

Dimensiones y opciones del robot (en **cm** si `unit === "cm"`, en **mm** si `unit === "mm"`).

```json
{
  "width": 18,
  "length": 20,
  "color": "#0ea5e9",
  "imageSrc": null,
  "opacity": 1,
  "wheelOffset": 10
}
```

- **width, length:** Ancho y largo (unidad según `unit`).
- **wheelOffset:** Distancia desde el centro al eje de ruedas (misma unidad).
- **color:** Color hex.
- **imageSrc:** URL o data URL de imagen (opcional).
- **opacity:** 0–1.

### 2.8 Cómo lo usa una aplicación externa

- **Leer una misión:** Comprobar `coordSystem === "mm"`. Interpretar `initialPose.x`, `initialPose.y` y todos los `sections[].points[].x/y` como **mm** en el tapete 2362×1143. `theta` y `heading` en radianes.
- **Generar una misión:** Usar el mismo sistema: posiciones en mm (0–2362, 0–1143), ángulos en radianes en `initialPose` y opcionalmente en `heading`; incluir `coordSystem: "mm"` y `version: 2`. Las `actions` se pueden omitir si la app las recalcula a partir de los `points`.

---

## 3. Exportación / importación de obstáculos

**Archivo típico:** `obstaculos_campo.json`

### 3.1 Estructura global

```json
{
  "version": "1.0",
  "coordSystem": "mm",
  "obstacles": [ ... ]
}
```

| Campo         | Tipo   | Descripción |
|---------------|--------|-------------|
| `version`     | string | Versión del formato (actual: `"1.0"`). |
| `coordSystem` | string | `"mm"`: todas las posiciones y dimensiones en mm en el tapete 2362×1143. |
| `obstacles`   | array  | Lista de obstáculos (rectángulos). |

### 3.2 Cada obstáculo (`obstacles[]`)

```json
{
  "id": "obs_xyz789",
  "x": 1181,
  "y": 571.5,
  "w": 200,
  "h": 200,
  "color": "#f97316",
  "rotation": 0
}
```

| Campo     | Tipo   | Descripción |
|-----------|--------|-------------|
| `id`      | string | Identificador único. |
| `x`, `y`  | number | **Centro** del obstáculo en **mm** (X: 0–2362, Y: 0–1143). |
| `w`, `h`  | number | Ancho y alto en **mm**. |
| `color`   | string | Color hex. |
| `rotation`| number | Rotación en **grados** (0 = sin rotar). |

**Rangos válidos (cuando `coordSystem === "mm"`):**

- `x`: 0 … 2362 (centro del obstáculo en el ancho del tapete).
- `y`: 0 … 1143 (centro en el alto del tapete).
- `w`, `h`: positivos (dimensiones en mm). La app puede imponer un mínimo (p. ej. 10 mm).
- `rotation`: cualquier valor en grados (se normaliza internamente).

El obstáculo se dibuja como un **rectángulo centrado** en `(x, y)` con ancho `w` y alto `h`, rotado `rotation` grados en sentido antihorario.

### 3.3 Cómo lo usa una aplicación externa

**Leer obstáculos:**

1. Comprobar que el JSON tenga `obstacles` (array). Si no existe o no es array, el archivo es inválido.
2. Si `coordSystem === "mm"`: interpretar cada elemento como obstáculo en mm:
   - `obs.x`, `obs.y`: centro del rectángulo en mm (ejes del tapete 2362×1143, origen arriba-izquierda).
   - `obs.w`, `obs.h`: ancho y alto en mm.
   - `obs.rotation`: rotación en grados (0 = sin rotar).
3. Si no hay `coordSystem` o es formato legacy: los valores son **píxeles** de un canvas de referencia 800×387; para convertirlos a mm: `x_mm = x_px * 2362/800`, `y_mm = y_px * 1143/387`, `w_mm = w_px * 2362/800`, `h_mm = h_px * 1143/387`.

**Generar / escribir obstáculos:**

1. Usar siempre **`coordSystem: "mm"`** y `version: "1.0"`.
2. Cada obstáculo debe tener al menos: `id` (string único), `x`, `y`, `w`, `h` (numbers en mm), y opcionalmente `color` (hex), `rotation` (grados).
3. Posiciones y tamaños en mm respecto al tapete 2362×1143; el rectángulo es centrado en `(x, y)`.
4. La aplicación importará el archivo y convertirá internamente a píxeles según el tamaño actual del lienzo; al exportar de nuevo, volverá a guardar en mm.

---

## 4. Exportación / importación de misiones (marcadores)

**Archivo típico:** `misiones_campo.json`

Son marcadores visuales en el mapa (objetivos, zonas, etc.), sin detección de colisión.

### 4.1 Estructura global

```json
{
  "version": "1.0",
  "type": "wro-missions",
  "timestamp": 1234567890123,
  "coordSystem": "mm",
  "missions": [ ... ]
}
```

| Campo         | Tipo   | Descripción |
|---------------|--------|-------------|
| `version`     | string | Versión del formato (actual: `"1.0"`). |
| `type`        | string | Identificador del tipo de archivo: `"wro-missions"`. |
| `timestamp`   | number | Marca de tiempo Unix (ms) al exportar. |
| `coordSystem` | string | `"mm"`: posición y tamaño de cada misión en mm en el tapete 2362×1143. |
| `missions`    | array  | Lista de marcadores (objetivos, zonas, etc.). |

### 4.2 Cada misión (`missions[]`)

```json
{
  "id": "mission_abc",
  "x": 600,
  "y": 400,
  "size": 40,
  "color": "#22c55e",
  "shape": "circle",
  "label": "M1",
  "rotation": 0,
  "opacity": 0.7
}
```

| Campo    | Tipo   | Descripción |
|----------|--------|-------------|
| `id`     | string | Identificador único. |
| `x`, `y` | number | **Centro** del marcador en **mm** (0–2362, 0–1143). |
| `size`   | number | Tamaño (diámetro o lado según forma) en **mm**. |
| `color`  | string | Color hex. |
| `shape`  | string | `"circle"`, `"square"`, `"triangle"`, `"star"`, `"flag"`. |
| `label`  | string | Texto opcional. |
| `rotation` | number | Rotación en **grados**. |
| `opacity`  | number | 0–1. |

**Rangos y valores válidos (cuando `coordSystem === "mm"`):**

- `x`: 0 … 2362 (centro del marcador en el ancho del tapete).
- `y`: 0 … 1143 (centro en el alto del tapete).
- `size`: positivo, en mm (diámetro para círculo, lado para cuadrado, etc.). Por defecto en import: 40 mm si falta o no es válido.
- `shape`: uno de `"circle"`, `"square"`, `"triangle"`, `"star"`, `"flag"`. Por defecto: `"circle"`.
- `opacity`: 0–1 (se recorta al importar).
- `rotation`: cualquier valor en grados.

**Formas:** En todas, `size` define la “escala” del marcador (p. ej. diámetro del círculo o longitud del lado del cuadrado). El centro del marcador es siempre `(x, y)`.

### 4.3 Cómo lo usa una aplicación externa

**Leer misiones (marcadores):**

1. Comprobar que el JSON tenga `missions` (array). Si no existe o no es array, el archivo es inválido.
2. Si `coordSystem === "mm"`: interpretar cada elemento en mm:
   - `m.x`, `m.y`: centro del marcador en mm (tapete 2362×1143, origen arriba-izquierda).
   - `m.size`: tamaño en mm (diámetro/lado según la forma).
   - `m.shape`: forma; si no es una de las permitidas, la app usará por defecto `"circle"`.
   - Resto de campos opcionales: `id`, `color`, `label`, `rotation`, `opacity`.
3. Si no hay `coordSystem` o es formato legacy: los valores son **píxeles** de un canvas de referencia 800×387; para convertir a mm: `x_mm = x_px * 2362/800`, `y_mm = y_px * 1143/387`, `size_mm = size_px * 2362/800`.

**Generar / escribir misiones (marcadores):**

1. Usar siempre **`coordSystem: "mm"`** y `version: "1.0"`; opcionalmente `type: "wro-missions"` y `timestamp`.
2. Cada misión debe tener al menos: `x`, `y` (numbers en mm). Recomendable: `id` (string único), `size` (mm), `color` (hex), `shape` (uno de los permitidos).
3. Valores por defecto que aplica la app al importar si faltan: `size: 40`, `shape: "circle"`, `color: "#22c55e"`, `label: ""`, `rotation: 0`, `opacity: 0.7`.
4. Posiciones y `size` en mm respecto al tapete 2362×1143; el marcador está centrado en `(x, y)`.

---

## 5. Resumen para integración externa

| Archivo / tipo   | coordSystem | Unidades de posición y tamaño | Origen / rango |
|------------------|-------------|-------------------------------|----------------|
| Misión (ruta)    | `"mm"`      | mm (points, initialPose); acciones según `unit` (cm/mm) | Tapete 2362×1143 mm; origen arriba-izquierda |
| Obstáculos       | `"mm"`      | mm (x, y, w, h)               | Centro y dimensiones en tapete |
| Misiones (markers) | `"mm"`    | mm (x, y, size)               | Centro y tamaño en tapete |

- **Ángulos:** En la misión, `initialPose.theta` y `points[].heading` en **radianes**; `sections[].actions` (rotate) y `rotation` en obstáculos/misiones en **grados**.
- Siempre incluir **`coordSystem: "mm"`** al generar JSON para que la aplicación y cualquier herramienta externa interpreten los datos de forma coherente con el tapete físico.
