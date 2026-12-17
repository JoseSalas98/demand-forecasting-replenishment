# Tasks · DDR Analytics Frontend

- [x] 1. Configurar Vite + Tailwind CSS v4 + Vitest + proxy `/api` en `frontend/`.
- [x] 2. Implementar `services/apiClient.ts` (HTTP + validación Zod + errores tipados) y `shared/` (`types`, `utils`, `ui`, `charts`, `tables`, `filters`, `layouts`).
- [x] 3. Configurar `src/app/` (`queryClient.ts`, `router.tsx` con TanStack Router + search params en URL, `providers.tsx`, `App.tsx`).
- [x] 4. Implementar Vertical Slice completo `features/forecasting/` (`domain`, `infrastructure`, `application`, `presentation`).
- [x] 5. Implementar Vertical Slice `features/inventory/` (quiebres de stock, recuperación de demanda y salud por segmento).
- [x] 6. Implementar Vertical Slice `features/replenishment/` (simulador financiero de nivel de servicio y recomendaciones de compra con tabla exportable).
- [x] 7. Implementar Vertical Slice `features/alerts/` (bandeja de 22 productos atípicos con severidad, causa y acción recomendada).
- [x] 8. Escribir y ejecutar pruebas unitarias y de integración con Vitest + React Testing Library y validar `pnpm build`.
