import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { Prisma } from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import type { AuthenticatedUser } from "../shared/authenticated-user";
import type { LoginDto } from "./dto/login.dto";
import type { RegisterDto } from "./dto/register.dto";
import {
  EducationalProfileService,
  classifyAge,
  publicUserSelect,
} from "./educational-profile.service";

@Injectable()
export class AuthService {
  private readonly jwtExpiresInSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    config: ConfigService,
    private readonly profiles: EducationalProfileService,
  ) {
    this.jwtExpiresInSeconds = Number(
      config.get<string>("JWT_EXPIRES_IN_SECONDS", "3600"),
    );
  }

  async register(
    dto: RegisterDto,
  ): Promise<{ accessToken: string; user: AuthenticatedUser }> {
    const educationalProfile = classifyAge(dto.ageYears);
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) throw new ConflictException("El correo ya está registrado.");

    const passwordHash = await bcrypt.hash(dto.password, 12);
    try {
      const user = await this.prisma.user.create({
        data: { email, passwordHash, educationalProfile },
        select: publicUserSelect,
      });
      return this.withToken(user);
    } catch (error: unknown) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("El correo ya está registrado.");
      }
      throw error;
    }
  }

  async login(
    dto: LoginDto,
  ): Promise<{ accessToken: string; user: AuthenticatedUser }> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const valid = user
      ? await bcrypt.compare(dto.password, user.passwordHash)
      : false;
    if (!user || !valid)
      throw new UnauthorizedException("Correo o contraseña inválidos.");

    return this.withToken({
      id: user.id,
      email: user.email,
      educationalProfile: user.educationalProfile,
    });
  }

  me(userId: string): Promise<AuthenticatedUser> {
    return this.profiles.getUser(userId);
  }

  completeProfile(
    userId: string,
    ageYears: number,
  ): Promise<AuthenticatedUser> {
    return this.profiles.complete(userId, ageYears);
  }

  private withToken(user: AuthenticatedUser): {
    accessToken: string;
    user: AuthenticatedUser;
  } {
    const accessToken = this.jwt.sign(
      { sub: user.id, email: user.email },
      { expiresIn: this.jwtExpiresInSeconds },
    );
    return { accessToken, user };
  }
}
