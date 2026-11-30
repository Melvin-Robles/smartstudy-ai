import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { EducationalProfile } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import type { AuthenticatedUser } from "../shared/authenticated-user";

export const publicUserSelect = {
  id: true,
  email: true,
  educationalProfile: true,
} as const;

export function classifyAge(ageYears: unknown): EducationalProfile {
  if (
    typeof ageYears !== "number" ||
    !Number.isInteger(ageYears) ||
    ageYears < 1 ||
    ageYears > 120
  ) {
    throw new BadRequestException(
      "La edad debe ser un entero entre 1 y 120 años.",
    );
  }
  return ageYears < 12
    ? EducationalProfile.GUIDED
    : EducationalProfile.ACADEMIC;
}

export function profileRequired(): ConflictException {
  return new ConflictException({
    statusCode: 409,
    error: "Conflict",
    code: "PROFILE_REQUIRED",
    message:
      "Completa tu perfil educativo antes de generar o practicar contenido.",
  });
}

@Injectable()
export class EducationalProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async getUser(
    userId: string,
    db: Pick<Prisma.TransactionClient, "user"> = this.prisma,
  ): Promise<AuthenticatedUser> {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: publicUserSelect,
    });
    if (!user)
      throw new UnauthorizedException("La cuenta ya no está disponible.");
    return user;
  }

  async requireProfile(
    userId: string,
    db: Pick<Prisma.TransactionClient, "user"> = this.prisma,
  ): Promise<EducationalProfile> {
    const user = await this.getUser(userId, db);
    if (user.educationalProfile === null) throw profileRequired();
    return user.educationalProfile;
  }

  async complete(
    userId: string,
    ageYears: unknown,
  ): Promise<AuthenticatedUser> {
    const educationalProfile = classifyAge(ageYears);
    // The WHERE condition is deliberately part of the write, not a separate read.
    const result = await this.prisma.user.updateMany({
      where: { id: userId, educationalProfile: null },
      data: { educationalProfile },
    });
    const user = await this.getUser(userId);
    if (result.count !== 1) {
      throw new ConflictException({
        statusCode: 409,
        error: "Conflict",
        code: "PROFILE_ALREADY_SET",
        message: "El perfil educativo ya fue asignado.",
      });
    }
    return user;
  }
}
