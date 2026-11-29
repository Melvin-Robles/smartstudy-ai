import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { GeneratedArtifact } from "../core/models";
import { profileLabel } from "../core/educational-profile";

@Component({
  selector: "app-artifact-metadata",
  standalone: true,
  template: `
    <dl class="artifact-metadata">
      <dt>Perfil educativo</dt>
      <dd>{{ label(artifact().educationalProfile) }}</dd>
      <dt>Modelo local · {{ artifact().provider }}</dt>
      <dd>{{ artifact().model }}</dd>
      <dt>Skill</dt>
      <dd>{{ artifact().skillName }} · v{{ artifact().skillVersion }}</dd>
      <dt>Versión de prompt</dt>
      <dd>{{ artifact().promptVersion }}</dd>
      <dt>Trazabilidad</dt>
      <dd>
        <details>
          <summary>Identificadores de generación</summary>
          <p>
            Skill SHA-256: <code>{{ artifact().skillHash }}</code>
          </p>
          <p>
            Modelo: <code>{{ artifact().modelDigest }}</code>
          </p>
        </details>
      </dd>
    </dl>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArtifactMetadataComponent {
  readonly artifact = input.required<GeneratedArtifact>();
  readonly label = profileLabel;
}
