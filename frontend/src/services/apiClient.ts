import { z } from "zod";

export class ApiClientError extends Error {
  readonly status: number;
  readonly endpoint: string;

  constructor(message: string, status: number, endpoint: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.endpoint = endpoint;
  }
}

export interface ApiRequestOptions<T> {
  schema: z.ZodType<T>;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

export const apiClient = {
  async get<T>(path: string, options: ApiRequestOptions<T>): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 6000);
    const signal = options.signal ?? controller.signal;
    const url = `${API_BASE}${path}`;

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal,
      });

      if (!response.ok) {
        throw new ApiClientError(
          `Error HTTP ${response.status} al consultar ${path}`,
          response.status,
          path,
        );
      }

      const raw: unknown = await response.json();
      const parsed = options.schema.safeParse(raw);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        throw new ApiClientError(
          `Contrato de respuesta inválido en ${path}: ${firstIssue?.path.join(".")} (${firstIssue?.message})`,
          422,
          path,
        );
      }
      return parsed.data;
    } catch (error) {
      if (error instanceof ApiClientError) throw error;
      throw new ApiClientError(
        error instanceof Error ? error.message : "No se pudo conectar con la API",
        0,
        path,
      );
    } finally {
      clearTimeout(timeout);
    }
  },
};
