import { IsString, MinLength, ValidateIf } from "class-validator";

export class CreateSessionDto {
  @IsString()
  @MinLength(1)
  documentId!: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @MinLength(1)
  artifactId?: string;
}
