import { IsEmail, IsString, MinLength, IsInt, Min, Max } from "class-validator";

export class RegisterDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsInt()
  @Min(1)
  @Max(120)
  ageYears!: number;
}
