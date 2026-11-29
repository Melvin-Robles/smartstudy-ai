import { temporaryDatabase } from "./helpers/database";
import type { PrismaService } from "../src/infrastructure/prisma/prisma.service";

describe("additive migration from original SQLite schema", () => {
  jest.setTimeout(120000);
  it("preserves user, document, artifact, session and attempt, with null adaptation metadata", async () => {
    const db = temporaryDatabase();
    let prisma: PrismaService | undefined;
    try {
      db.push("test/fixtures/legacy-schema.prisma");
      prisma = db.client();
      await prisma.$executeRaw`INSERT INTO "User" ("id","email","passwordHash","updatedAt") VALUES ('legacy-user','legacy@example.com','test-only',CURRENT_TIMESTAMP)`;
      await prisma.$executeRaw`INSERT INTO "Document" ("id","ownerId","originalName","storageKey","mimeType","sizeBytes","status","extractedText","updatedAt") VALUES ('legacy-doc','legacy-user','notes.txt','legacy.txt','text/plain',10,'READY','Texto de prueba',CURRENT_TIMESTAMP)`;
      await prisma.$executeRaw`INSERT INTO "GeneratedArtifact" ("id","documentId","type","payload","sourceRefs","model","promptVersion") VALUES ('legacy-artifact','legacy-doc','FLASHCARDS','{"flashcards":[]}','[]','legacy-model','v1')`;
      await prisma.$executeRaw`INSERT INTO "StudySession" ("id","userId","documentId","artifactId") VALUES ('legacy-session','legacy-user','legacy-doc','legacy-artifact')`;
      await prisma.$executeRaw`INSERT INTO "StudyAttempt" ("id","sessionId","cardIndex","correct") VALUES ('legacy-attempt','legacy-session',0,1)`;
      await prisma.$disconnect();
      prisma = undefined;
      db.push();
      prisma = db.client();
      const users = await prisma.$queryRaw<
        Array<{ id: string; educationalProfile: string | null }>
      >`SELECT id, educationalProfile FROM "User"`;
      expect(users).toEqual([{ id: "legacy-user", educationalProfile: null }]);
      const artifacts = await prisma.$queryRaw<
        Array<{
          id: string;
          educationalProfile: string | null;
          skillVersion: string | null;
        }>
      >`SELECT id, educationalProfile, skillVersion FROM "GeneratedArtifact"`;
      expect(artifacts).toEqual([
        { id: "legacy-artifact", educationalProfile: null, skillVersion: null },
      ]);
      expect(await prisma.document.count()).toBe(1);
      expect(await prisma.studySession.count()).toBe(1);
      expect(await prisma.studyAttempt.count()).toBe(1);
      expect(await prisma.$queryRaw`PRAGMA foreign_key_check`).toEqual([]);
    } finally {
      await prisma?.$disconnect();
      db.cleanup();
    }
  });
});
