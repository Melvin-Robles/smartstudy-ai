import { Module } from "@nestjs/common";
import { AiGenerationService } from "../ai/ai-generation.service";
import { AdaptiveAgentModule } from "../ai/adaptive-agent.module";
import { AuthModule } from "../auth/auth.module";
import { DocumentParserService } from "./document-parser.service";
import { DocumentsController } from "./documents.controller";
import { DocumentsService } from "./documents.service";

@Module({
  imports: [AuthModule, AdaptiveAgentModule],
  controllers: [DocumentsController],
  providers: [DocumentsService, DocumentParserService, AiGenerationService],
})
export class DocumentsModule {}
