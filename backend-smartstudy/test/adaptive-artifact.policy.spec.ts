import { ArtifactType, EducationalProfile } from "@prisma/client";
import { ConfigService } from "@nestjs/config";
import { AdaptiveArtifactPolicy } from "../src/ai/adaptive-artifact.policy";

const source = "La clorofila capta energía luminosa.";
const response = () => ({
  payload: {
    summary: "La clorofila capta luz.",
    keyPoints: ["Capta luz."],
    sourceRefs: [{ quote: "La clorofila capta energía luminosa" }],
  },
  metadata: {
    profile: "GUIDED",
    provider: "ollama",
    model: "test:local",
    modelDigest: "a".repeat(64),
    skill: "adaptive-study",
    skillVersion: "1.0.0",
    skillHash: "b".repeat(64),
    promptVersion: "v1",
  },
});
describe("adaptive artifact boundary validation", () => {
  const policy = new AdaptiveArtifactPolicy(new ConfigService());
  it("accepts valid source-grounded payload and metadata", () => {
    expect(
      policy.validate(
        ArtifactType.SUMMARY,
        EducationalProfile.GUIDED,
        source,
        response(),
      ).metadata.profile,
    ).toBe("GUIDED");
  });
  it.each([
    { profile: "ACADEMIC" },
    { provider: "gemini" },
    { model: "remote:cloud" },
    { skillVersion: "2.0.0" },
    { skillHash: "bad" },
    { modelDigest: "" },
    { skill: "unknown" },
  ])("rejects incompatible metadata %j", (metadata) => {
    const raw = response();
    Object.assign(raw.metadata, metadata);
    expect(() =>
      policy.validate(
        ArtifactType.SUMMARY,
        EducationalProfile.GUIDED,
        source,
        raw,
      ),
    ).toThrow();
  });
  it("rejects fabricated source quote", () => {
    const raw = response();
    raw.payload.sourceRefs[0].quote = "not in source";
    expect(() =>
      policy.validate(
        ArtifactType.SUMMARY,
        EducationalProfile.GUIDED,
        source,
        raw,
      ),
    ).toThrow();
  });
  it("rejects guided limit violation", () => {
    const raw = response();
    raw.payload.keyPoints = ["1", "2", "3", "4"];
    expect(() =>
      policy.validate(
        ArtifactType.SUMMARY,
        EducationalProfile.GUIDED,
        source,
        raw,
      ),
    ).toThrow();
  });
  it("rejects unexpected property and blank payload strings", () => {
    const raw = response();
    raw.payload.summary = "  ";
    expect(() =>
      policy.validate(
        ArtifactType.SUMMARY,
        EducationalProfile.GUIDED,
        source,
        raw,
      ),
    ).toThrow();
    expect(() =>
      policy.validate(ArtifactType.SUMMARY, EducationalProfile.GUIDED, source, {
        ...response(),
        unexpected: 1,
      }),
    ).toThrow();
  });
  it("removes unverified location without altering literal citation", () => {
    const raw = response();
    Object.assign(raw.payload.sourceRefs[0], { location: "page 99" });
    const result = policy.validate(
      ArtifactType.SUMMARY,
      EducationalProfile.GUIDED,
      source,
      raw,
    );
    expect(result.sourceRefs[0]).toEqual({
      quote: "La clorofila capta energía luminosa",
    });
  });
});
