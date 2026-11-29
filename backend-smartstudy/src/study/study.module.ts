import { Module } from "@nestjs/common";
import { AdaptiveAgentModule } from "../ai/adaptive-agent.module";
import { AuthModule } from "../auth/auth.module";
import { StudyController } from "./study.controller";
import { StudyService } from "./study.service";

@Module({
  imports: [AuthModule, AdaptiveAgentModule],
  controllers: [StudyController],
  providers: [StudyService],
})
export class StudyModule {}
