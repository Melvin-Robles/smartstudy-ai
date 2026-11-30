"""Load exactly one repository-owned Agent Skill, never a request-supplied path."""
from dataclasses import dataclass
from pathlib import Path
from hashlib import sha256
import re
import yaml

from app.core.exceptions import AgentError


@dataclass(frozen=True)
class Skill:
    name: str
    description: str
    version: str
    instructions: str
    digest: str


class SkillLoader:
    ALLOWED = "adaptive-study"
    MAX_BYTES = 32_768

    def __init__(self, root: Path):
        self.root = root.resolve()

    def load(self, name: str = ALLOWED) -> Skill:
        error = AgentError("SKILL_UNAVAILABLE", "La skill educativa no está disponible o es inválida.", 503)
        if name != self.ALLOWED:
            raise error
        try:
            path = (self.root / self.ALLOWED / "SKILL.md").resolve(strict=True)
            if not path.is_relative_to(self.root) or path.parent.name != self.ALLOWED:
                raise error
            with path.open("rb") as file:
                data = file.read(self.MAX_BYTES + 1)
            if len(data) > self.MAX_BYTES:
                raise error
            content = data.decode("utf-8")
            lines = content.splitlines()
            if not lines or lines[0] != "---":
                raise error
            end = lines.index("---", 1)
            header = yaml.safe_load("\n".join(lines[1:end]))
            instructions = "\n".join(lines[end+1:]).strip()
            if not isinstance(header, dict) or header.get("name") != self.ALLOWED:
                raise error
            description = header.get("description")
            metadata = header.get("metadata")
            if (not isinstance(description, str) or not description.strip()
                    or len(description) > 1024 or not instructions
                    or not isinstance(metadata, dict)
                    or not all(isinstance(k, str) and isinstance(v, str) for k, v in metadata.items())):
                raise error
            version = metadata.get("version", "")
            if not re.fullmatch(r"\d+\.\d+\.\d+", version):
                raise error
            return Skill(name, description, version, instructions, sha256(data).hexdigest())
        except (OSError, UnicodeError, ValueError, yaml.YAMLError):
            raise error from None
