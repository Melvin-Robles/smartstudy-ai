import { Body, Controller, Get, Patch, Post, UseGuards } from "@nestjs/common";
import { CurrentUser } from "../shared/current-user.decorator";
import type { AuthenticatedPrincipal } from "../shared/authenticated-user";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { CompleteProfileDto } from "./dto/complete-profile.dto";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("register")
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post("session")
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Get("me")
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.auth.me(user.id);
  }

  @Patch("profile")
  @UseGuards(AuthGuard)
  completeProfile(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() dto: CompleteProfileDto,
  ) {
    return this.auth.completeProfile(user.id, dto.ageYears);
  }
}
