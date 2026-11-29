import { HttpException, Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ArtifactType } from "@prisma/client";
import type { EducationalProfile } from "@prisma/client";
import { request } from "node:http";

const MAX_RESPONSE_BYTES = 1_000_000;

function agentError(
  status: number,
  code: string,
  message: string,
): HttpException {
  const descriptions: Record<number, string> = {
    422: "Unprocessable Entity",
    502: "Bad Gateway",
    503: "Service Unavailable",
    504: "Gateway Timeout",
  };
  return new HttpException(
    { statusCode: status, error: descriptions[status], code, message },
    status,
  );
}
const unavailable = () =>
  agentError(
    503,
    "AGENT_UNAVAILABLE",
    "El agente educativo local no está disponible.",
  );
const invalid = () =>
  agentError(
    502,
    "INVALID_GENERATION",
    "El agente devolvió una respuesta inválida.",
  );
const timedOut = () =>
  agentError(
    504,
    "GENERATION_TIMEOUT",
    "El agente superó el tiempo máximo de generación.",
  );

function internalError(status: number, body: unknown): HttpException {
  let code: unknown;
  if (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    typeof body.error === "object" &&
    body.error !== null &&
    "code" in body.error
  ) {
    code = body.error.code;
  }
  const inputMessages: Record<string, string> = {
    SOURCE_TOO_LONG: "El documento excede el contexto configurado del modelo.",
    INSUFFICIENT_EVIDENCE:
      "El documento no contiene evidencia educativa suficiente.",
    CONTENT_REJECTED: "No se pudo generar material educativo adecuado.",
    INVALID_REQUEST: "La solicitud no cumple el contrato del agente.",
  };
  if (status === 422) {
    const safeCode =
      typeof code === "string" &&
      Object.prototype.hasOwnProperty.call(inputMessages, code)
        ? code
        : "INVALID_REQUEST";
    return agentError(422, safeCode, inputMessages[safeCode]);
  }
  if (status === 504) return timedOut();
  if (status === 401 || status === 403 || status === 503) return unavailable();
  return invalid();
}

@Injectable()
export class AdaptiveAgentClient {
  constructor(private readonly config: ConfigService) {}

  generate(
    type: ArtifactType,
    profile: EducationalProfile,
    sourceText: string,
  ): Promise<unknown> {
    const base = this.config.get<string>(
      "AGENT_BASE_URL",
      "http://127.0.0.1:8000",
    );
    const token = this.config.get<string>("AGENT_SERVICE_TOKEN", "");
    const timeout = Number(
      this.config.get<string>("AGENT_TIMEOUT_SECONDS", "210"),
    );
    // No environment proxy, cloud URL, redirects, fallback, or URL provided by the student.
    if (
      !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/.test(base) ||
      !/^[!-~]{32,256}$/.test(token) ||
      !Number.isInteger(timeout) ||
      timeout < 1 ||
      timeout > 1200
    ) {
      return Promise.reject(unavailable());
    }
    let url: URL;
    try {
      const path = type === ArtifactType.SUMMARY ? "summary" : "flashcards";
      url = new URL("/api/v1/generate/" + path, base);
    } catch {
      return Promise.reject(unavailable());
    }
    const body = JSON.stringify({ profile, sourceText });
    return new Promise<unknown>((resolve, reject) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const finish = (error?: HttpException, value?: unknown) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (error) reject(error);
        else resolve(value);
      };

      const req = request(
        url,
        {
          method: "POST",
          agent: false,
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(body),
          },
        },
        (response) => {
          const chunks: Buffer[] = [];
          let size = 0;
          response.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_RESPONSE_BYTES) {
              finish(invalid());
              req.destroy();
            } else if (!settled) chunks.push(chunk);
          });
          response.on("error", () => finish(unavailable()));
          response.on("aborted", () => finish(unavailable()));
          response.on("end", () => {
            if (settled) return;
            let decoded: unknown;
            try {
              decoded = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            } catch {
              finish(
                response.statusCode === 200
                  ? invalid()
                  : internalError(response.statusCode ?? 502, undefined),
              );
              return;
            }
            const status = response.statusCode ?? 502;
            if (status === 200) finish(undefined, decoded);
            else finish(internalError(status, decoded));
          });
        },
      );
      req.on("error", () => finish(unavailable()));
      timer = setTimeout(() => {
        finish(timedOut());
        req.destroy();
      }, timeout * 1000);
      req.end(body);
    });
  }
}
