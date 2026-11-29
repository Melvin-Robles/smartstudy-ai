import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { ValidationPipe } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import {
  ArtifactType,
  DocumentStatus,
  EducationalProfile,
} from "@prisma/client";
import type { PrismaService } from "../src/infrastructure/prisma/prisma.service";
import { PrismaService as PrismaServiceToken } from "../src/infrastructure/prisma/prisma.service";
import { PrismaModule } from "../src/infrastructure/prisma/prisma.module";
import { AuthModule } from "../src/auth/auth.module";
import { DocumentsModule } from "../src/documents/documents.module";
import { StudyModule } from "../src/study/study.module";
import { temporaryDatabase } from "./helpers/database";
import supertest from "supertest";
import * as bcrypt from "bcryptjs";

const SOURCE = "La clorofila capta energía luminosa.";
const PASSWORD = "fixture-password";
const SERVICE_TOKEN = "s".repeat(32);
const metadata = (profile: string) => ({
  profile,
  provider: "ollama",
  model: "test-model:local",
  modelDigest: "a".repeat(64),
  skill: "adaptive-study",
  skillVersion: "1.0.0",
  skillHash: "b".repeat(64),
  promptVersion: "v1",
});
const card = () => ({
  question: "¿Qué capta la clorofila?",
  answer: "Energía luminosa.",
  explanation: "Capta la energía de la luz.",
  sourceRef: { quote: SOURCE },
});
const summary = () => ({
  summary: "La clorofila capta luz.",
  keyPoints: ["Capta luz."],
  sourceRefs: [{ quote: SOURCE }],
});

describe("Adaptive Study API, isolated SQLite and loopback HTTP contract", () => {
  jest.setTimeout(120000);
  const db = temporaryDatabase();
  let prisma: PrismaService;
  let app: INestApplication;
  let server: Server;
  let guided: { id: string; token: string };
  let academic: { id: string; token: string };
  let guidedDoc: string;
  let academicDoc: string;
  const calls: Array<{
    body: unknown;
    authorization: string | undefined;
    url: string | undefined;
  }> = [];
  let mode = "valid";
  let signalStarted: (() => void) | undefined;
  let sendHeld: (() => void) | undefined;

  const api = () => supertest(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: "Bearer " + token });
  async function register(email: string, ageYears: number) {
    const res = await api()
      .post("/api/v1/auth/register")
      .send({ email, password: PASSWORD, ageYears })
      .expect(201);
    return {
      id: res.body.user.id as string,
      token: res.body.accessToken as string,
      profile: res.body.user.educationalProfile as string,
    };
  }
  async function makeDocument(userId: string, key: string) {
    return prisma.document.create({
      data: {
        ownerId: userId,
        originalName: key + ".txt",
        storageKey: key + ".txt",
        mimeType: "text/plain",
        sizeBytes: 30,
        status: DocumentStatus.READY,
        extractedText: SOURCE,
      },
    });
  }
  async function legacyArtifact(
    documentId: string,
    type: ArtifactType = ArtifactType.FLASHCARDS,
  ) {
    return prisma.generatedArtifact.create({
      data: {
        documentId,
        type,
        payload: JSON.stringify({ flashcards: [card()] }),
        sourceRefs: JSON.stringify([card().sourceRef]),
        model: "legacy-model",
        promptVersion: "v1",
      },
    });
  }
  beforeAll(async () => {
    db.push();
    prisma = db.client();
    server = createServer((req, res) => {
      let buffer = "";
      req.on("data", (chunk) => {
        buffer += String(chunk);
      });
      req.on("end", () => {
        const body = JSON.parse(buffer) as {
          profile: string;
          sourceText: string;
        };
        calls.push({
          body,
          authorization: req.headers.authorization,
          url: req.url,
        });
        if (mode === "unauthorized") {
          res
            .writeHead(401)
            .end(
              JSON.stringify({
                error: {
                  code: "UNAUTHORIZED_SERVICE",
                  message: "private detail",
                },
              }),
            );
          return;
        }
        const meta = metadata(
          mode === "wrong-profile"
            ? body.profile === "GUIDED"
              ? "ACADEMIC"
              : "GUIDED"
            : body.profile,
        );
        const payload = req.url?.endsWith("/summary")
          ? summary()
          : { flashcards: [card()] };
        const write = () => {
          res
            .writeHead(200, { "Content-Type": "application/json" })
            .end(JSON.stringify({ payload, metadata: meta }));
        };
        if (mode === "hold") {
          sendHeld = write;
          signalStarted?.();
        } else write();
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const config = new ConfigService({
      JWT_SECRET: "fixture-jwt-secret-isolated-1234567890",
      JWT_EXPIRES_IN_SECONDS: "3600",
      AGENT_BASE_URL:
        "http://127.0.0.1:" + (server.address() as AddressInfo).port,
      AGENT_SERVICE_TOKEN: SERVICE_TOKEN,
      AGENT_TIMEOUT_SECONDS: "5",
      ADAPTIVE_SKILL_VERSION: "1.0.0",
      STORAGE_DIR: db.url.replace(/^file:/, "").replace(/test.db$/, "storage"),
    });
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        PrismaModule,
        AuthModule,
        DocumentsModule,
        StudyModule,
      ],
    })
      .overrideProvider(ConfigService)
      .useValue(config)
      .overrideProvider(PrismaServiceToken)
      .useValue(prisma)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    guided = await register("guided@example.com", 11);
    academic = await register("academic@example.com", 12);
    guidedDoc = (await makeDocument(guided.id, "guided")).id;
    academicDoc = (await makeDocument(academic.id, "academic")).id;
  });
  afterEach(() => {
    mode = "valid";
    signalStarted = undefined;
    sendHeld = undefined;
  });
  afterAll(async () => {
    if (app) await app.close();
    if (prisma) await prisma.$disconnect();
    if (server) {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    db.cleanup();
  });

  it("registers correct boundary profiles and returns current persisted identity without age", async () => {
    const g = await api()
      .get("/api/v1/auth/me")
      .set(auth(guided.token))
      .expect(200);
    const a = await api()
      .get("/api/v1/auth/me")
      .set(auth(academic.token))
      .expect(200);
    expect(g.body.educationalProfile).toBe("GUIDED");
    expect(a.body.educationalProfile).toBe("ACADEMIC");
    expect((await register("adult@example.com", 20)).profile).toBe("ACADEMIC");
    expect(g.body).not.toHaveProperty("ageYears");
    const row = await prisma.user.findUniqueOrThrow({
      where: { id: guided.id },
    });
    expect(row).not.toHaveProperty("ageYears");
    expect(row.educationalProfile).toBe("GUIDED");
    const claims = JSON.parse(
      Buffer.from(guided.token.split(".")[1], "base64url").toString(),
    );
    expect(claims).not.toHaveProperty("ageYears");
    expect(claims).not.toHaveProperty("educationalProfile");
  });
  it.each([undefined, 0, 121, 11.2, "12", true, null])(
    "rejects invalid age in actual HTTP request %s",
    async (ageYears) => {
      await api()
        .post("/api/v1/auth/register")
        .send({ email: "invalid@example.com", password: PASSWORD, ageYears })
        .expect(400);
    },
  );
  it("rejects client-supplied profile on registration", async () => {
    await api()
      .post("/api/v1/auth/register")
      .send({
        email: "invalid@example.com",
        password: PASSWORD,
        ageYears: 10,
        educationalProfile: "ACADEMIC",
      })
      .expect(400);
  });
  it("completes an old user once atomically and preserves their document", async () => {
    const legacy = await prisma.user.create({
      data: {
        email: "legacy@example.com",
        passwordHash: await bcrypt.hash(PASSWORD, 4),
      },
    });
    const document = await makeDocument(legacy.id, "legacy");
    await legacyArtifact(document.id);
    const login = await api()
      .post("/api/v1/auth/session")
      .send({ email: legacy.email, password: PASSWORD })
      .expect(201);
    expect(login.body.user.educationalProfile).toBeNull();
    const token = login.body.accessToken as string;
    const before = calls.length;
    await api()
      .post("/api/v1/documents/" + document.id + "/artifacts/summary")
      .set(auth(token))
      .expect(409);
    expect(calls.length).toBe(before);
    const responses = await Promise.all([
      api()
        .patch("/api/v1/auth/profile")
        .set(auth(token))
        .send({ ageYears: 10 }),
      api()
        .patch("/api/v1/auth/profile")
        .set(auth(token))
        .send({ ageYears: 20 }),
    ]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    await api()
      .patch("/api/v1/auth/profile")
      .set(auth(token))
      .send({ ageYears: 11 })
      .expect(409);
    expect(
      await prisma.document.findUnique({ where: { id: document.id } }),
    ).not.toBeNull();
    const artifacts = await api()
      .get("/api/v1/documents/" + document.id + "/artifacts")
      .set(auth(token))
      .expect(200);
    expect(artifacts.body).toEqual([]);
    expect(
      await prisma.generatedArtifact.count({
        where: { documentId: document.id },
      }),
    ).toBe(1);
  });
  it("delegates the complete source and persisted profile, rejects client override implicitly and persists metadata", async () => {
    const response = await api()
      .post("/api/v1/documents/" + guidedDoc + "/artifacts/summary")
      .set(auth(guided.token))
      .send({ profile: "ACADEMIC" })
      .expect(201);
    const last = calls.at(-1);
    expect(last?.body).toEqual({ profile: "GUIDED", sourceText: SOURCE });
    expect(last?.authorization).toBe("Bearer " + SERVICE_TOKEN);
    expect(response.body.educationalProfile).toBe("GUIDED");
    expect(response.body.provider).toBe("ollama");
    const stored = await prisma.generatedArtifact.findUniqueOrThrow({
      where: { id: response.body.id as string },
    });
    expect(stored.educationalProfile).toBe("GUIDED");
    expect(stored.skillName).toBe("adaptive-study");
    expect(stored.skillHash).toBe("b".repeat(64));
    expect(stored.modelDigest).toBe("a".repeat(64));
    const acad = await api()
      .post("/api/v1/documents/" + academicDoc + "/artifacts/summary")
      .set(auth(academic.token))
      .expect(201);
    expect(acad.body.educationalProfile).toBe("ACADEMIC");
  });
  it("rejects cross-owner access before invoking agent", async () => {
    const prior = calls.length;
    await api()
      .post("/api/v1/documents/" + guidedDoc + "/artifacts/summary")
      .set(auth(academic.token))
      .expect(404);
    await api()
      .get("/api/v1/documents/" + guidedDoc + "/artifacts")
      .set(auth(academic.token))
      .expect(404);
    await api()
      .post("/api/v1/study-sessions")
      .set(auth(academic.token))
      .send({ documentId: guidedDoc })
      .expect(404);
    expect(calls.length).toBe(prior);
  });
  it("rejects an incorrect profile from FastAPI without persisting", async () => {
    mode = "wrong-profile";
    const prior = await prisma.generatedArtifact.count({
      where: { documentId: guidedDoc },
    });
    await api()
      .post("/api/v1/documents/" + guidedDoc + "/artifacts/summary")
      .set(auth(guided.token))
      .expect(502);
    expect(
      await prisma.generatedArtifact.count({
        where: { documentId: guidedDoc },
      }),
    ).toBe(prior);
  });
  it("maps internal 401 to service failure without invalidating the user JWT", async () => {
    mode = "unauthorized";
    const prior = await prisma.generatedArtifact.count({
      where: { documentId: guidedDoc },
    });
    const result = await api()
      .post("/api/v1/documents/" + guidedDoc + "/artifacts/summary")
      .set(auth(guided.token))
      .expect(503);
    expect(JSON.stringify(result.body)).not.toContain("private detail");
    await api().get("/api/v1/auth/me").set(auth(guided.token)).expect(200);
    expect(
      await prisma.generatedArtifact.count({
        where: { documentId: guidedDoc },
      }),
    ).toBe(prior);
  });
  it("filters legacy and mismatched artifacts; starts exact compatible flashcards and rejects historical sessions", async () => {
    const old = await legacyArtifact(guidedDoc);
    const stale = await prisma.studySession.create({
      data: { userId: guided.id, documentId: guidedDoc, artifactId: old.id },
    });
    await prisma.studyAttempt.create({
      data: { sessionId: stale.id, correct: true, cardIndex: 0 },
    });
    const first = await api()
      .post("/api/v1/documents/" + guidedDoc + "/artifacts/flashcards")
      .set(auth(guided.token))
      .expect(201);
    const second = await api()
      .post("/api/v1/documents/" + guidedDoc + "/artifacts/flashcards")
      .set(auth(guided.token))
      .expect(201);
    await prisma.generatedArtifact.create({
      data: {
        documentId: guidedDoc,
        type: ArtifactType.FLASHCARDS,
        payload: JSON.stringify({ flashcards: [card()] }),
        sourceRefs: JSON.stringify([card().sourceRef]),
        model: "test:local",
        promptVersion: "v1",
        educationalProfile: EducationalProfile.ACADEMIC,
        skillName: "adaptive-study",
        skillVersion: "1.0.0",
        provider: "ollama",
        skillHash: "b".repeat(64),
        modelDigest: "a".repeat(64),
      },
    });
    const list = await api()
      .get("/api/v1/documents/" + guidedDoc + "/artifacts")
      .set(auth(guided.token))
      .expect(200);
    const ids = (list.body as Array<{ id: string }>).map((a) => a.id);
    expect(ids).not.toContain(old.id);
    expect(ids).toEqual(
      expect.arrayContaining([first.body.id, second.body.id]),
    );
    const session = await api()
      .post("/api/v1/study-sessions")
      .set(auth(guided.token))
      .send({ documentId: guidedDoc, artifactId: first.body.id })
      .expect(201);
    expect(session.body.artifactId).toBe(first.body.id);
    await api()
      .post("/api/v1/study-sessions/" + session.body.id + "/attempts")
      .set(auth(guided.token))
      .send({ cardIndex: 0, correct: true })
      .expect(201);
    await api()
      .get("/api/v1/study-sessions/" + session.body.id)
      .set(auth(academic.token))
      .expect(404);
    await api()
      .get("/api/v1/study-sessions/" + stale.id)
      .set(auth(guided.token))
      .expect(409);
    await api()
      .post("/api/v1/study-sessions/" + stale.id + "/attempts")
      .set(auth(guided.token))
      .send({ cardIndex: 0, correct: true })
      .expect(409);
    expect(
      await prisma.studyAttempt.count({ where: { sessionId: stale.id } }),
    ).toBe(1);
    await api()
      .post("/api/v1/study-sessions")
      .set(auth(guided.token))
      .send({ documentId: guidedDoc, artifactId: old.id })
      .expect(409);
  });
  it.each(["change", "delete"])(
    "does not persist results when source document changes during inference: %s",
    async (operation) => {
      const doc = await makeDocument(guided.id, "race-" + operation);
      mode = "hold";
      const started = new Promise<void>((resolve) => {
        signalStarted = resolve;
      });
      const pending = api()
        .post("/api/v1/documents/" + doc.id + "/artifacts/summary")
        .set(auth(guided.token))
        .then((res) => res);
      try {
        await Promise.race([
          started,
          pending.then(() => {
            throw new Error("Generation ended before controlled response.");
          }),
        ]);
        if (operation === "change")
          await prisma.document.update({
            where: { id: doc.id },
            data: { extractedText: "Different source" },
          });
        else await prisma.document.delete({ where: { id: doc.id } });
      } finally {
        sendHeld?.();
      }
      const result = await pending;
      expect(result.status).toBe(409);
      expect(
        await prisma.generatedArtifact.count({ where: { documentId: doc.id } }),
      ).toBe(0);
    },
  );
});
