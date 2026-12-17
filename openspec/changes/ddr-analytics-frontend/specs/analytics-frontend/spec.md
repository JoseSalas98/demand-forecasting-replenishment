# Specification · DDR Analytics Frontend

## Requirement: Vertical Slice Architecture & Dependency Direction
The frontend application MUST organize business capabilities into independent vertical slices (`forecasting`, `inventory`, `replenishment`, `alerts`), each containing `domain`, `infrastructure`, `application`, and `presentation` layers.

### Scenario: Presentation components stay decoupled from HTTP
- **GIVEN** any React component inside `features/*/presentation/` or `shared/`
- **WHEN** the component renders KPIs, charts, or tables
- **THEN** it MUST NOT invoke `fetch` or `apiClient` directly, and MUST obtain data through `application/` TanStack Query hooks.

## Requirement: URL-Persisted Global Analytical Filters
The application MUST provide global filters for date range, granularity, region, store, category, segment (`AX/AY/AZ`), scenario, and optional product drill-down, persisted in URL query parameters via TanStack Router.

### Scenario: Sharing or refreshing a filtered dashboard preserves context
- **GIVEN** a user selects `segment=AZ` and `scenario=one_step` in the global filter bar
- **WHEN** the URL updates or the user navigates to another feature slice
- **THEN** the filter parameters MUST persist in the URL search string and all KPIs, charts, tables, and CSV exports MUST reflect the active filters consistently.

## Requirement: Runtime Contract Validation with Zod
All backend responses consumed in `infrastructure/` MUST be validated with Zod schemas before entering the domain layer.

### Scenario: Malformed backend payload is safely handled
- **GIVEN** an API response missing required fields or returning invalid types
- **WHEN** the repository parses the response with Zod
- **THEN** it MUST fail explicitly (or fall back transparently to a labeled demo snapshot when the backend is offline) and display an actionable error state with a Retry button.

## Requirement: Decision-Oriented Visualizations & States
Every analytical view MUST display last update timestamp, model confidence level, unit of measure, reference benchmark, and explicit loading (skeleton), error (with retry), and empty states.

### Scenario: User drills down from executive forecast KPI to item detail and exports filtered CSV
- **GIVEN** the user is on the `forecasting` dashboard
- **WHEN** the user inspects real vs. predicted demand, filters the analytical table, and clicks Export CSV
- **THEN** only the currently filtered and sorted rows MUST be exported with clear column headers and units.
