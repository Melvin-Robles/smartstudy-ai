import { ArtifactType, DocumentStatus, Prisma } from "@prisma/client";
import {
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import { EducationalProfileService } from "../auth/educational-profile.service";
import { AdaptiveAgentClient } from "./adaptive-agent.client";
import { AdaptiveArtifactPolicy } from "./adaptive-artifact.policy";

const changed = () =>
  new ConflictException({
    statusCode: 409,
    error: "Conflict",
    code: "DOCUMENT_CHANGED",
    message: "El documento cambió durante la generación. Intenta nuevamente.",
  });

@Injectable()
export class AiGenerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: EducationalProfileService,
    private readonly agent: AdaptiveAgentClient,
    private readonly policy: AdaptiveArtifactPolicy,
  ) {}

  async generate(ownerId: string, documentId: string, type: ArtifactType) {
    const document = await this.prisma.document.findFirst({
      where: { id: documentId, ownerId },
    });
    if (!document) throw new NotFoundException("Documento no encontrado.");
    const profile = await this.profiles.requireProfile(ownerId);
    if (
      document.status !== DocumentStatus.READY ||
      !document.extractedText?.trim()
    ) {
      throw new ServiceUnavailableException(
        "El documento todavía no está listo para generar contenido.",
      );
    }
    const raw = await this.agent.generate(
      type,
      profile,
      document.extractedText,
    );
    const validated = this.policy.validate(
      type,
      profile,
      document.extractedText,
      raw,
    );
    const metadata = validated.metadata;
    // Network inference happens outside the database transaction.
    try {
      const artifact = await this.prisma.$transaction(async (tx) => {
        const current = await tx.document.findFirst({
          where: { id: documentId, ownerId },
        });
        const user = await tx.user.findUnique({
          where: { id: ownerId },
          select: { educationalProfile: true },
        });
        if (
          !current ||
          current.status !== DocumentStatus.READY ||
          current.extractedText !== document.extractedText ||
          current.updatedAt.getTime() !== document.updatedAt.getTime() ||
          user?.educationalProfile !== profile
        )
          throw changed();
        return tx.generatedArtifact.create({
          data: {
            documentId,
            type,
            payload: JSON.stringify(validated.payload),
            sourceRefs: JSON.stringify(validated.sourceRefs),
            model: metadata.model,
            promptVersion: metadata.promptVersion,
            educationalProfile: profile,
            skillName: metadata.skill,
            skillVersion: metadata.skillVersion,
            provider: metadata.provider,
            skillHash: metadata.skillHash,
            modelDigest: metadata.modelDigest,
          },
        });
      });
      return this.policy.present(artifact, validated);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2003", "P2025", "P2034", "P2028", "P1008"].includes(error.code)
      ) {
        throw changed();
      }
      throw error;
    }
  }

  async list(ownerId: string, documentId: string) {
    const document = await this.prisma.document.findFirst({
      where: { id: documentId, ownerId },
    });
    if (!document) throw new NotFoundException("Documento no encontrado.");
    const profile = await this.profiles.requireProfile(ownerId);
    const source = document.extractedText;
    if (document.status !== DocumentStatus.READY || !source?.trim()) return [];
    const artifacts = await this.prisma.generatedArtifact.findMany({
      where: { documentId, ...this.policy.where(profile) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return artifacts.flatMap((artifact) => {
      const validated = this.policy.read(artifact, profile, source);
      return validated ? [this.policy.present(artifact, validated)] : [];
    });
  }
}
