import { AbstractControl, ValidationErrors, Validators } from "@angular/forms";
import { EducationalProfile } from "./models";

// This validates form input only. NestJS is the sole authority for classification.
export const ageValidators = [
  Validators.required,
  (control: AbstractControl): ValidationErrors | null => {
    const value: unknown = control.value;
    return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 120
      ? null
      : { ageYears: true };
  },
];

export function profileLabel(profile: EducationalProfile | null | undefined): string {
  return profile === "GUIDED"
    ? "Aprendizaje guiado (GUIDED)"
    : profile === "ACADEMIC"
      ? "Aprendizaje académico (ACADEMIC)"
      : "Perfil pendiente";
}
