# Tareas — Plataforma DDR (Rama: `Miguel-Angel-Jimenez`)

## Etapa 1 · Arquitectura, Especificación y Mockup Ejecutivo
- [x] Diseñar especificación funcional orientada a stakeholders (`docs/frontend/especificacion_funcional.md`).
- [x] Construir mockup ejecutivo interactivo autocontenido de 5 vistas (`docs/frontend/mockup/index.html`).
- [x] Diseñar arquitectura C4 completa en Markdown y Draw.io de 4 pestañas (`docs/frontend/arquitectura_c4.md` y `.drawio`).
- [x] Diseñar DAG mensual de transición de notebooks a scripts modulares en Markdown y Draw.io (`docs/frontend/dag_orquestacion.md` y `.drawio`).
- [x] Documentar estructura exacta de `manifest.json` y protocolo de rollback (`docs/frontend/contrato_manifest.md`).

## Etapa 2 · Backend FastAPI, Contratos Pydantic y Rollback Automático
- [x] Crear `app/` como módulo de aplicación separado del pipeline analítico.
- [x] Implementar lectura read-only de JSON/Parquet, verificación de rutas y SHA-256 (`app/infrastructure/artifacts.py`).
- [x] Definir modelos estrictos Pydantic v2 (`ReleaseManifest`, `ParquetArtifactSpec`, `ModelContractSpec`, `WrmsseMetricsSpec`).
- [x] Implementar rollback automático (*Last-Known-Good*) ante Parquet corrupto, esquema alterado o WRMSSE degradado.
- [x] Exponer `/api/health`, `/api/contracts`, `/api/releases/active` y `POST /api/releases/reload`.
- [x] Mapear DTOs y fallback demo etiquetado en `/api/overview`, `/api/items`, `/api/items/{item_id}` y `/api/impact`.
- [x] Cubrir contratos, operaciones y rollback con 11 tests automatizados en `app/tests/`.

## Etapa 3 · Frontend Base (React + TypeScript + Vite)
- [x] Inicializar proyecto React 19 + TypeScript + Vite + Plotly con `pnpm` (`frontend/`).
- [x] Configurar `pnpm-workspace.yaml` y `frontend/.gitignore` (excluyendo `node_modules/` y preservando `src/lib/`).
- [x] Implementar layout oscuro responsive, cliente tipado (`src/lib/api.ts`) y vista inicial `Overview`.

## Etapa 4 · Pendientes (Próximas Features)
- [ ] Activar enrutamiento completo en React y migrar las vistas del mockup (`Simulador financiero`, `Productos clave`, `Ficha de producto` con descarga CSV y `Gobernanza`) usando `react-plotly.js`.
- [ ] Configurar proxy `/api` en `frontend/vite.config.ts` y conectar lectura real de `.parquet` (vía PyArrow / DuckDB) en `OperationsService` al montar `data/`.
- [ ] Implementar los 4 scripts modulares del DAG mensual (`pipelines/step_01_preprocess.py` … `step_04_publish.py`) reutilizando `src/`.
- [ ] Añadir monitoreo MLOps (seguimiento de error móvil y detección de drift PSI por bloque).
- [ ] Empaquetar con Docker Compose y pipeline CI/CD en GitHub Actions (`ruff`, `pytest` y `pnpm build`).
