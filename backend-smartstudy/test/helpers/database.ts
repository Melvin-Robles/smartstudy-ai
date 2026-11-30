import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { PrismaService } from "../../src/infrastructure/prisma/prisma.service";

export function temporaryDatabase() {
  const directory = mkdtempSync(join(tmpdir(), "smartstudy-test-"));
  const file = join(directory, "test.db");
  const url = "file:" + file.replaceAll("\\", "/");
  function push(schema = "prisma/schema.prisma") {
    execFileSync(
      process.execPath,
      [
        require.resolve("prisma/build/index.js"),
        "db",
        "push",
        "--skip-generate",
        "--schema",
        resolve(schema),
      ],
      {
        env: { ...process.env, DATABASE_URL: url, RUST_LOG: "info" },
        stdio: "pipe",
        timeout: 60000,
      },
    );
  }
  function client() {
    return new PrismaService({ datasources: { db: { url } } });
  }
  return {
    url,
    push,
    client,
    cleanup: () => rmSync(directory, { recursive: true, force: true }),
  };
}
