# Dashboard — Monitoreo Inteligente de Erosión Costera (Buenaventura)

Tablero de control analítico **interactivo** del proyecto **Big Data — CAD612023744C-A**.
Reconstruye, como aplicación web con filtros reactivos, el dashboard de Power BI desarrollado
sobre el Data Warehouse `DW_ErosionCostera_Buenaventura` (esquema estrella, ~1.000.000 de registros).

**Autores:** Fredy Nicolás Rincón Rodríguez · Kevin David Peña Ávila · Edwin Daniel Rodríguez Cruz
Universidad de Cundinamarca — Ingeniería de Sistemas y Computación.

## Características
- **7 páginas navegables:** Resumen Ejecutivo, Análisis Temporal, Geográfico, por Sensor,
  por Dispositivo, por Usuario y Análisis Integral.
- **Filtros reactivos** (Año / Tipo de sensor / Zona): recalculan KPIs, rankings, gráficos,
  mapa, treemap y tablas en tiempo real.
- KPIs, mapa georreferenciado, series temporales, donut, treemap, scatter y matrices.

## Estructura del proyecto
```
dashboard-erosion/
├── index.html     ← estructura + estilos
├── app.js         ← motor reactivo (carga data.json, agrega y filtra)
├── data.json      ← hechos agregados zona × sensor × año × mes (~348 KB)
├── render.yaml    ← configuración de despliegue (sitio estático)
├── .gitignore
└── README.md
```

> El sitio es 100% estático y se sirve tal cual. Los gráficos usan Chart.js vía CDN.

## Publicar en Render usando GitHub (recomendado · gratis)

### Paso 1 — Subir el proyecto a GitHub
**Opción A — desde la web de GitHub (sin instalar nada):**
1. Entra a https://github.com → botón **New** → nombre `dashboard-erosion-costera` → **Create repository**.
2. En el repo vacío: **uploading an existing file** → arrastra los archivos
   (`index.html`, `app.js`, `data.json`, `render.yaml`, `README.md`, `.gitignore`).
3. **Commit changes**.

**Opción B — desde la terminal (si tienes Git):**
```bash
cd dashboard-erosion
git init
git add .
git commit -m "Dashboard erosión costera Buenaventura"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/dashboard-erosion-costera.git
git push -u origin main
```

### Paso 2 — Desplegar en Render
1. Entra a https://render.com → **Get Started** → inicia sesión **con GitHub**.
2. Autoriza a Render a ver tus repositorios.
3. Botón **New +** → **Static Site**.
4. Selecciona el repo `dashboard-erosion-costera` → **Connect**.
5. Configura:
   - **Name:** `dashboard-erosion-costera`
   - **Branch:** `main`
   - **Build Command:** *(dejar vacío)*
   - **Publish Directory:** `.`
6. **Create Static Site**.
7. En ~1 minuto obtienes una URL pública del tipo:
   `https://dashboard-erosion-costera.onrender.com`

> **Ventaja GitHub + Render:** cada vez que hagas `push` al repo, Render
> vuelve a desplegar automáticamente la versión más reciente.

### Paso 3 — Verificar
Abre la URL y comprueba: navegación entre las 7 páginas, que los segmentadores
(Año / Sensor / Zona) recalculan los datos, y que los gráficos se renderizan.
Esa URL es la que se reporta en el informe técnico del docente.

## Prueba local (opcional)
Como `app.js` carga `data.json` con `fetch`, debe servirse por HTTP (no abrir el archivo directo):
```bash
cd dashboard-erosion
python3 -m http.server 8080
# abrir http://localhost:8080
```
