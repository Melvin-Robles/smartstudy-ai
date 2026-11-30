import { Module } from "@nestjs/common";
import { AdaptiveAgentClient } from "./adaptive-agent.client";
import { AdaptiveArtifactPolicy } from "./adaptive-artifact.policy";

@Module({
  providers: [AdaptiveAgentClient, AdaptiveArtifactPolicy],
  exports: [AdaptiveAgentClient, AdaptiveArtifactPolicy],
})
export class AdaptiveAgentModule {}
