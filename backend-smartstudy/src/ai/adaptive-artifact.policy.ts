import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ArtifactType, EducationalProfile } from "@prisma/client";
import type { GeneratedArtifact, Prisma } from "@prisma/client";
import { z } from "zod";

const nonBlank = z
  .string()
  .min(1)
  .max(4000)
  .refine((value) => value.trim().length > 0);
const sourceRefSchema = z.strictObject({
  quote: z
    .string()
    .min(1)
    .max(400)
    .refine((value) => value.trim().length > 0),
  location: z.string().max(200).optional(),
});
const summarySchema = z.strictObject({
  summary: nonBlank,
  keyPoints: z.array(nonBlank).min(1).max(5),
  sourceRefs: z.array(sourceRefSchema).min(1).max(10),
});
const flashcardsSchema = z.strictObject({
  flashcards: z
    .array(
      z.strictObject({
        question: nonBlank,
        answer: nonBlank,
        explanation: nonBlank,
        sourceRef: sourceRefSchema,
      }),
    )
    .min(1)
    .max(8),
});
const metadataSchema = z.strictObject({
  profile: z.enum(["GUIDED", "ACADEMIC"]),
  provider: z.literal("ollama"),
  model: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/)
    .refine(
      (value) =>
        !value.toLowerCase().includes("cloud") && !value.includes("://"),
    ),
  modelDigest: z.string().regex(/^(?:sha256:)?[a-fA-F0-9]{64}$/),
  skill: z.literal("adaptive-study"),
  skillVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  skillHash: z.string().regex(/^[a-fA-F0-9]{64}$/),
  promptVersion: z
    .string()
    .min(1)
    .max(64)
    .refine((value) => value.trim().length > 0),
});
const envelope = z.strictObject({
  payload: z.unknown(),
  metadata: metadataSchema,
});
type Metadata = z.infer<typeof metadataSchema>;
export type SummaryPayload = z.infer<typeof summarySchema>;
export type FlashcardsPayload = z.infer<typeof flashcardsSchema>;
export type GeneratedPayload = SummaryPayload | FlashcardsPayload;
type SourceRef = { quote: string };
export interface ValidatedArtifact {
  payload: GeneratedPayload;
  metadata: Metadata;
  sourceRefs: SourceRef[];
}

const invalid = () =>
  new BadGatewayException({
    statusCode: 502,
    error: "Bad Gateway",
    code: "INVALID_GENERATION",
    message: "La respuesta del agente no cumple el contrato educativo.",
  });

@Injectable()
export class AdaptiveArtifactPolicy {
  constructor(private readonly config: ConfigService) {}
  // The approved skill version is a deploy-time compatibility boundary.
  get skillVersion(): string {
    const value = this.config.get<string>("ADAPTIVE_SKILL_VERSION", "1.0.0");
    if (!/^\d+\.\d+\.\d+$/.test(value)) {
      throw new ServiceUnavailableException(
        "La versión de la skill no está configurada correctamente.",
      );
    }
    return value;
  }

  where(profile: EducationalProfile): Prisma.GeneratedArtifactWhereInput {
    return {
      educationalProfile: profile,
      provider: "ollama",
      skillName: "adaptive-study",
      skillVersion: this.skillVersion,
      skillHash: { not: null },
      modelDigest: { not: null },
    };
  }

  validate(
    type: ArtifactType,
    profile: EducationalProfile,
    sourceText: string,
    raw: unknown,
  ): ValidatedArtifact {
    const result = envelope.safeParse(raw);
    if (
      !result.success ||
      result.data.metadata.profile !== profile ||
      result.data.metadata.skillVersion !== this.skillVersion
    )
      throw invalid();
    const metadata = result.data.metadata;
    const reference = (value: z.infer<typeof sourceRefSchema>): SourceRef => {
      if (!value.quote.trim() || !sourceText.includes(value.quote))
        throw invalid();
      // The source extraction does not provide verified page numbers.
      return { quote: value.quote };
    };
    if (type === ArtifactType.SUMMARY) {
      const parsed = summarySchema.safeParse(result.data.payload);
      if (
        !parsed.success ||
        (profile === EducationalProfile.GUIDED &&
          parsed.data.keyPoints.length > 3)
      )
        throw invalid();
      const sourceRefs = parsed.data.sourceRefs.map(reference);
      return { payload: { ...parsed.data, sourceRefs }, metadata, sourceRefs };
    }
    const parsed = flashcardsSchema.safeParse(result.data.payload);
    if (
      !parsed.success ||
      (profile === EducationalProfile.GUIDED &&
        parsed.data.flashcards.length > 5)
    )
      throw invalid();
    const flashcards = parsed.data.flashcards.map((card) => ({
      ...card,
      sourceRef: reference(card.sourceRef),
    }));
    return {
      payload: { flashcards },
      metadata,
      sourceRefs: flashcards.map((card) => card.sourceRef),
    };
  }

  // Incompatible/legacy/corrupted records remain stored but cannot be presented as current material.
  read(
    artifact: GeneratedArtifact,
    profile: EducationalProfile,
    sourceText: string,
  ): ValidatedArtifact | null {
    try {
      const decoded = this.validate(artifact.type, profile, sourceText, {
        payload: JSON.parse(artifact.payload) as unknown,
        metadata: {
          profile: artifact.educationalProfile,
          provider: artifact.provider,
          model: artifact.model,
          modelDigest: artifact.modelDigest,
          skill: artifact.skillName,
          skillVersion: artifact.skillVersion,
          skillHash: artifact.skillHash,
          promptVersion: artifact.promptVersion,
        },
      });
      const storedRefs: unknown = JSON.parse(artifact.sourceRefs);
      if (JSON.stringify(storedRefs) !== JSON.stringify(decoded.sourceRefs))
        return null;
      return decoded;
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      return null;
    }
  }

  present(artifact: GeneratedArtifact, validated: ValidatedArtifact) {
    return {
      id: artifact.id,
      type: artifact.type,
      payload: validated.payload,
      model: artifact.model,
      promptVersion: artifact.promptVersion,
      createdAt: artifact.createdAt,
      educationalProfile: validated.metadata.profile,
      skillName: validated.metadata.skill,
      skillVersion: validated.metadata.skillVersion,
      provider: validated.metadata.provider,
      skillHash: validated.metadata.skillHash,
      modelDigest: validated.metadata.modelDigest,
    };
  }
}
