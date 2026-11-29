import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { RegisterDto } from "../src/auth/dto/register.dto";

describe("educational profile and age contract", () => {
  const base = { email: "student@example.com", password: "example-password" };
  const validate = (body: object) =>
    validateSync(plainToInstance(RegisterDto, body), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

  it.each([1, 10, 11, 12, 13, 20, 120])(
    "accepts declared integer %s",
    (ageYears) => {
      expect(validate({ ...base, ageYears })).toEqual([]);
    },
  );
  it.each([0, 121, -1, 11.5, "12", true, null, undefined])(
    "rejects invalid age %s",
    (ageYears) => {
      expect(validate({ ...base, ageYears }).length).toBeGreaterThan(0);
    },
  );
  it("rejects a forged profile", () => {
    expect(
      validate({ ...base, ageYears: 10, educationalProfile: "ACADEMIC" })
        .length,
    ).toBeGreaterThan(0);
  });
});
