import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { ConfigService } from "@nestjs/config";
import { ArtifactType, EducationalProfile } from "@prisma/client";
import { AdaptiveAgentClient } from "../src/ai/adaptive-agent.client";

const TOKEN = "t".repeat(32);
async function withServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
  test: (url: string) => Promise<void>,
) {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    await test("http://127.0.0.1:" + (server.address() as AddressInfo).port);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
const client = (url: string, timeout = "2") =>
  new AdaptiveAgentClient(
    new ConfigService({
      AGENT_BASE_URL: url,
      AGENT_SERVICE_TOKEN: TOKEN,
      AGENT_TIMEOUT_SECONDS: timeout,
    }),
  );

describe("Adaptative agent internal HTTP client", () => {
  it("sends only the authoritative profile and complete source, with service bearer", async () => {
    await withServer(
      (req, res) => {
        expect(req.url).toBe("/api/v1/generate/summary");
        expect(req.method).toBe("POST");
        expect(req.headers.authorization).toBe("Bearer " + TOKEN);
        let body = "";
        req.on("data", (chunk) => {
          body += String(chunk);
        });
        req.on("end", () => {
          expect(JSON.parse(body)).toEqual({
            profile: "GUIDED",
            sourceText: "Fuente completa",
          });
          res
            .writeHead(200, { "Content-Type": "application/json" })
            .end('{"payload":{"summary":"ok"}}');
        });
      },
      async (url) => {
        await expect(
          client(url).generate(
            ArtifactType.SUMMARY,
            EducationalProfile.GUIDED,
            "Fuente completa",
          ),
        ).resolves.toEqual({ payload: { summary: "ok" } });
      },
    );
  });
  it.each([
    [401, "UNAUTHORIZED_SERVICE", 503],
    [422, "SOURCE_TOO_LONG", 422],
    [422, "CONTENT_REJECTED", 422],
    [502, "INVALID_GENERATION", 502],
    [503, "MODEL_UNAVAILABLE", 503],
    [504, "GENERATION_TIMEOUT", 504],
    [302, "UNKNOWN", 502],
  ])(
    "maps internal status %s to public %s without leaking message",
    async (internal, code, expected) => {
      await withServer(
        (_req, res) => {
          res
            .writeHead(internal, {
              "Content-Type": "application/json",
              Location: "https://external.invalid/",
            })
            .end(
              JSON.stringify({
                error: { code, message: "sensitive raw source" },
              }),
            );
        },
        async (url) => {
          await expect(
            client(url).generate(
              ArtifactType.FLASHCARDS,
              EducationalProfile.ACADEMIC,
              "source",
            ),
          ).rejects.toMatchObject({ status: expected });
        },
      );
    },
  );
  it("rejects remote base URL before a request", async () => {
    await expect(
      client("https://example.com").generate(
        ArtifactType.SUMMARY,
        EducationalProfile.GUIDED,
        "source",
      ),
    ).rejects.toMatchObject({ status: 503 });
  });
  it("rejects non-JSON success", async () => {
    await withServer(
      (_req, res) => {
        res.writeHead(200).end("not-json");
      },
      async (url) => {
        await expect(
          client(url).generate(
            ArtifactType.SUMMARY,
            EducationalProfile.GUIDED,
            "source",
          ),
        ).rejects.toMatchObject({ status: 502 });
      },
    );
  });
  it("enforces a wall clock timeout", async () => {
    await withServer(
      (_req, _res) => {
        /* no response */
      },
      async (url) => {
        await expect(
          client(url, "1").generate(
            ArtifactType.SUMMARY,
            EducationalProfile.GUIDED,
            "source",
          ),
        ).rejects.toMatchObject({ status: 504 });
      },
    );
  });
  it("maps unavailable local connection without fallback", async () => {
    let url = "";
    await withServer(
      (_req, res) => res.end(),
      async (value) => {
        url = value;
      },
    );
    await expect(
      client(url).generate(
        ArtifactType.SUMMARY,
        EducationalProfile.GUIDED,
        "source",
      ),
    ).rejects.toMatchObject({ status: 503 });
  });
});
