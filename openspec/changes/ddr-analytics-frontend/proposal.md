# Proposal · DDR Analytics Frontend (SPA Vertical Slices)

## Por qué
El modelo analítico DDR (CatBoost global sobre 517 SKUs clase A, bloques de 28 días) reduce el error de pronóstico a la mitad (`18,4 % → 9,3 %` WAPE; `WRMSSE 0,495` vs. `0,868`) y libera `$3,28 M US$` en sobrestock al `95 %` de disponibilidad. Sin embargo, el frontend actual (`frontend/src/App.tsx`) es un monolito de una sola pantalla sin enrutamiento, sin caché tipada, sin validación Zod y sin separación de responsabilidades.

## Qué cambia
Se rediseña y construye `frontend/` como una **SPA analítica moderna en React + TypeScript** organizada mediante **Vertical Slices** independientes con arquitectura en capas (`presentation → application → domain`, más `infrastructure` encapsulando HTTP/Zod):

1. **`features/forecasting`**: Dashboard ejecutivo de KPIs, series de demanda real vs. pronosticada (histórica y futura), intervalos de confianza, precisión del modelo (WAPE/WRMSSE) y drill-down por producto.
2. **`features/inventory`**: Indicadores de inventario, quiebres de stock detectados e imputados (`imputed = true`), salud de disponibilidad por segmento (`AX/AY/AZ`) y categoría.
3. **`features/replenishment`**: Simulador interactivo de nivel de servicio vs. sobrestock/venta perdida (`z ∈ [-1, 3]`) y recomendaciones accionables de reabastecimiento con exportación CSV.
4. **`features/alerts`**: Bandeja operativa de los 22 artículos con desviaciones atípicas (`review = true`), severidad, causa y flujo de decisión humana antes de emitir órdenes.

## Decisiones arquitectónicas clave
- **Enrutamiento y filtros en URL:** TanStack Router con validación Zod de *search params* (`region`, `store`, `category`, `segment`, `scenario`, `granularity`, `product`, `dateRange`).
- **Sincronización y caché (Observer):** TanStack Query con `queryKeys` deterministas acopladas a cada *feature* y reintento explícito ante errores.
- **Tablas analíticas:** TanStack Table genérica en `shared/tables/` con búsqueda, ordenamiento, paginación y exportación CSV respetando filtros activos.
- **Validación de contratos:** Zod en la frontera `infrastructure/` para garantizar que ninguna respuesta corrupta del backend rompa la UI.
- **Estilos y gráficas:** Tailwind CSS v4 + Recharts con diseño responsive, accesible y semántico (sin conclusiones visuales engañosas).
