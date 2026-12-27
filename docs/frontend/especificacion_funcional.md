# Propuesta funcional · DDR Reposición Inteligente

> **Audiencia:** Dirección de Operaciones, Abastecimiento y Finanzas (con anexo técnico al final para Tecnología / Ciencia de Datos).  
> **Prototipo interactivo:** [mockup/index.html](mockup/index.html) (disponible también en `http://127.0.0.1:8765/`).

---

## 1. Resumen para la dirección

En retail, equivocarse al pedir inventario cuesta doble: **si falta producto en góndola se pierden ventas; si sobra, queda capital inmovilizado en bodega**. Hoy muchas decisiones se toman repitiendo las ventas del mismo mes del año anterior más un colchón amplio de seguridad.

**DDR Reposición Inteligente** reemplaza esa práctica por un panel ejecutivo y operativo enfocado en los **517 productos estrella** (que por sí solos concentran el **52,2 % de la facturación** en 10 tiendas):

| Indicador (año completo evaluado) | Método actual *(año anterior)* | Con DDR *(renovado cada 28 días)* | Beneficio para el negocio |
|---|---:|---:|---|
| **Error promedio sobre ventas** | 18,4 % | **9,3 %** | **Se reduce a la mitad** |
| **Sobrestock necesario al 95 % de disponibilidad** | $4,23 millones | **$0,95 millones** | **Libera $3,28 millones (−77,5 %)** |
| **Productos clave que mejoran** | — | **490 de 517** | **95 % del portafolio priorizado** |
| **Excepciones detectadas a tiempo** | Sin alertas | **22 alertas preventivas** | **Control humano antes de comprar** |

**Recomendación:** operar con pronóstico **renovado cada 28 días** (un plan anual fijo pierde $2,27 millones de ahorro frente a actualizar mes a mes).

---

## 2. Las 4 vistas de la aplicación (qué decisión resuelve cada una)

```mermaid
flowchart LR
    R["1. Resumen ejecutivo<br/>¿Cuánto ahorramos hoy?"] --> S["2. Simulador financiero<br/>¿Qué disponibilidad fijamos?"]
    R --> P["3. Productos clave (517)<br/>¿Cuáles requieren atención?"]
    P --> F["Ficha de producto<br/>Demanda real vs. pedido sugerido"]
    R --> G["4. Cómo funciona y aval<br/>¿Por qué confiar en estas cifras?"]
```

### Vista 1 · Resumen ejecutivo
Pensada para la lectura en 60 segundos de un comité directivo:
- **Tarjeta de recomendación superior** con el titular financiero ($3,28 M liberados).
- **4 indicadores de negocio** (Capital liberado, Error promedio, Cobertura de mejora y Alertas preventivas) que permiten entrar con un clic a su detalle.
- **Comparativa visual por perfil de producto** (*Estables*, *Moderados* y *Variables*), mostrando que el mayor salto se logra en los productos variables (el error baja de 27,3 % a 11,5 %).
- **Bandeja de alertas prioritarias** para acceder directo a los 22 productos que conviene revisar antes de emitir orden de compra.
- **Foco Pareto y caso real de quiebre de stock** (`FOODS_3_655`), explicando cómo se recupera la demanda oculta cuando las tiendas se quedan sin inventario.

### Vista 2 · Simulador financiero
Permite a Finanzas y Operaciones acordar juntos la política de inventario:
- **Deslizador de disponibilidad en góndola** (`85 %` a `99 %`, por defecto `95 %`) y filtro por perfil de producto.
- Recalcula en tiempo real: **demanda anual**, **venta no atendida**, **sobrestock requerido** y **capital liberado frente al método actual**.
- **Curva de equilibrio** (*Venta perdida vs. Inventario sobrante*) y tabla comparativa directa entre *Pronóstico mensual*, *Plan anual fijo* y *Método actual*.
- **Caja de transparencia ejecutiva** con los supuestos del cálculo y la propuesta de piloto operativo.

### Vista 3 · Productos clave y Ficha de producto
Pensada para jefes de abastecimiento y compradores:
- **Listado operativo** con filtros en lenguaje de negocio (*Estables*, *Moderados*, *Variables*), buscador por código, filtro `Solo alertas para revisión` y columna de **Acción recomendada** (*Reposición automática* vs. *Revisar antes de pedir*).
- **Ficha individual al hacer clic en cualquier producto:**
  - Resumen en español claro del estado del producto (alerta o comportamiento saludable).
  - Gráfica interactiva de ciclos de 28 días comparando **Demanda real (sin quiebres)**, **Venta registrada en caja**, **Pronóstico mensual** y **Año anterior**, señalando con círculo hueco los ciclos donde hubo quiebre de stock corregido.
  - Tabla por ciclo lista para **descargar en CSV/Excel** y navegación secuencial (`Anterior` / `Siguiente`).

### Vista 4 · Cómo funciona y aval metodológico
Pensada para despejar dudas de credibilidad en una reunión directiva sin abrumar con tecnicismos:
- **Proceso en 4 pasos simples:** Auditoría de datos → Foco Pareto (517 productos) → Rescate de quiebres tienda por tienda → Prueba honesta en un año real.
- **Controles de rigor** (sin fuga de información del futuro, reglas selladas, un solo modelo fácil de mantener, control humano en excepciones).
- **Hoja de ruta de adopción** (Hoy: tablero ejecutivo → Fase 2: piloto con stock real y tiempos de entrega → Fase 3: despliegue por tienda y resto del catálogo).
- **Sección desplegable de Ficha técnica** (oculta por defecto para directivos; abierta a un clic si asiste Tecnología o Analítica).

---

## 3. Anexo técnico (para Ingeniería y Ciencia de Datos)

### Por qué hoy no funcionaban los botones en `frontend/src/App.tsx`
1. Los botones del menú lateral (`Artículos`, `Impacto financiero`, `Linaje y contratos`) y `"Ver contratos"` del banner no tienen `onClick` ni estado de navegación (`active: true` fijo en Overview).
2. Solo está implementada la pantalla de Overview y [frontend/src/lib/api.ts](../../frontend/src/lib/api.ts) únicamente expone `getOverview` y `getItems`.

### Mapeo de vistas a artefactos del pipeline DDR (solo lectura)

| Vista ejecutiva | Endpoint REST | Artefactos de Jose (Constitución 7.1.0) |
|---|---|---|
| **Resumen ejecutivo** | `GET /api/overview` | `nb05_test/manifest.json`, `nb05_test/metrics.parquet`, `nb06_impact/readings.parquet` |
| **Simulador financiero** | `GET /api/impact?segment=` | `nb06_impact/curves.parquet`, `nb06_impact/readings.parquet`, `nb06_impact/manifest.json` |
| **Productos clave** | `GET /api/items?cell=&review=&q=` | `nb05_test/item_metrics.parquet`, `data/processed/targets.parquet` |
| **Ficha de producto** | `GET /api/items/{item_id}` | `nb03b_datasets/boosting_data.parquet`, `nb05_test/forecasts.parquet`, `nb06_impact/item_impact.parquet` |
| **Cómo funciona y aval** | `GET /api/lineage` | Todos los `manifest.json` (validación SHA-256 y `shapes`) + `models/nb04_catboost/meta.json` |

### Próximo paso de implementación en `frontend/`
Una vez validado este enfoque con los stakeholders, se migran las 4 vistas del mockup a `frontend/src/pages/` usando React + `react-plotly.js` (ya instalado) y conectando los 5 endpoints de la tabla anterior.
