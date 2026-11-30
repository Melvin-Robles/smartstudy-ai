import { IsInt, Min, Max } from "class-validator";

export class CompleteProfileDto {
  @IsInt()
  @Min(1)
  @Max(120)
  ageYears!: number;
}
