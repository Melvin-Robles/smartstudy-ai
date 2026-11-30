import { GeneratedArtifact } from "../core/models";

/** Etiqueta legible de una versión de flashcards (fecha, versión de skill y sufijo del id). */
export function artifactVersionLabel(artifact: GeneratedArtifact): string {
  const date = new Intl.DateTimeFormat("es-SV", { dateStyle: "short", timeStyle: "short" }).format(
    new Date(artifact.createdAt),
  );
  return `${date} · v${artifact.skillVersion} · ${artifact.id.slice(-6)}`;
}
