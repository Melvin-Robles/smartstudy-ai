import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ArtifactType, DocumentStatus } from "@prisma/client";
import type {
  Document,
  EducationalProfile,
  GeneratedArtifact,
} from "@prisma/client";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import { EducationalProfileService } from "../auth/educational-profile.service";
import { AdaptiveArtifactPolicy } from "../ai/adaptive-artifact.policy";
import type { CreateAttemptDto } from "./dto/create-attempt.dto";
import type { CreateSessionDto } from "./dto/create-session.dto";

const incompatible = () =>
  new ConflictException({
    statusCode: 409,
    error: "Conflict",
    code: "ARTIFACT_INCOMPATIBLE",
    message:
      "El material no es compatible con el perfil educativo actual. Genera nuevas flashcards.",
  });

@Injectable()
export class StudyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly profiles: EducationalProfileService,
    private readonly policy: AdaptiveArtifactPolicy,
  ) {}

  private cards(
    document: Document,
    artifact: GeneratedArtifact,
    profile: EducationalProfile,
  ) {
    if (
      document.status !== DocumentStatus.READY ||
      !document.extractedText?.trim() ||
      artifact.documentId !== document.id ||
      artifact.type !== ArtifactType.FLASHCARDS
    )
      return null;
    const validated = this.policy.read(
      artifact,
      profile,
      document.extractedText,
    );
    return validated && "flashcards" in validated.payload
      ? validated.payload.flashcards
      : null;
  }

  async createSession(userId: string, dto: CreateSessionDto) {
    return this.prisma.$transaction(async (tx) => {
      const document = await tx.document.findFirst({
        where: {
          id: dto.documentId,
          ownerId: userId,
          status: DocumentStatus.READY,
        },
      });
      if (!document)
        throw new NotFoundException(
          "Documento no encontrado o todavía no está listo.",
        );
      const profile = await this.profiles.requireProfile(userId, tx);
      const artifacts = await tx.generatedArtifact.findMany({
        where: {
          documentId: document.id,
          type: ArtifactType.FLASHCARDS,
          ...this.policy.where(profile),
          ...(dto.artifactId !== undefined ? { id: dto.artifactId } : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      for (const artifact of artifacts) {
        const cards = this.cards(document, artifact, profile);
        if (!cards) continue;
        const session = await tx.studySession.create({
          data: { userId, documentId: document.id, artifactId: artifact.id },
        });
        return {
          id: session.id,
          documentId: session.documentId,
          artifactId: session.artifactId,
          totalCards: cards.length,
          createdAt: session.createdAt,
        };
      }
      if (dto.artifactId !== undefined) throw incompatible();
      throw new BadRequestException(
        "Genera flashcards compatibles antes de iniciar una sesión.",
      );
    });
  }

  async addAttempt(userId: string, sessionId: string, dto: CreateAttemptDto) {
    return this.prisma.$transaction(async (tx) => {
      const session = await tx.studySession.findFirst({
        where: { id: sessionId, userId, document: { ownerId: userId } },
        include: { artifact: true, document: true },
      });
      if (!session) throw new NotFoundException("Sesión no encontrada.");
      const profile = await this.profiles.requireProfile(userId, tx);
      const cards = this.cards(session.document, session.artifact, profile);
      if (!cards) throw incompatible();
      if (
        !Number.isInteger(dto.cardIndex) ||
        dto.cardIndex < 0 ||
        dto.cardIndex >= cards.length
      ) {
        throw new BadRequestException("El índice de flashcard no existe.");
      }
      return tx.studyAttempt.create({
        data: { sessionId, cardIndex: dto.cardIndex, correct: dto.correct },
      });
    });
  }

  async getSession(userId: string, sessionId: string) {
    const session = await this.prisma.studySession.findFirst({
      where: { id: sessionId, userId, document: { ownerId: userId } },
      include: {
        attempts: { orderBy: { createdAt: "asc" } },
        artifact: true,
        document: true,
      },
    });
    if (!session) throw new NotFoundException("Sesión no encontrada.");
    const profile = await this.profiles.requireProfile(userId);
    const cards = this.cards(session.document, session.artifact, profile);
    if (!cards) throw incompatible();
    return {
      id: session.id,
      documentId: session.documentId,
      artifactId: session.artifactId,
      totalCards: cards.length,
      attempts: session.attempts,
      createdAt: session.createdAt,
    };
  }
}
