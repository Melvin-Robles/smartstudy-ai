import type { EducationalProfile } from "@prisma/client";

/** Only identity is derived from JWT. Educational profile always comes from the database. */
export interface AuthenticatedPrincipal {
  id: string;
  email: string;
}

export interface AuthenticatedUser extends AuthenticatedPrincipal {
  educationalProfile: EducationalProfile | null;
}
