import pytest

VALID = """---
name: adaptive-study
description: Use when creating educational summaries and flashcards from a source.
metadata:
  version: "1.0.0"
---
# Rules
Use only the provided source.
"""


def write_skill(root, content=VALID):
    path = root / "adaptive-study" / "SKILL.md"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8")
    return path


def test_load_and_hash_skill(tmp_path):
    from app.services.skill_loader import SkillLoader
    path = write_skill(tmp_path)
    loader = SkillLoader(tmp_path)
    original = loader.load()
    assert original.name == "adaptive-study"
    assert original.version == "1.0.0"
    assert "Use only" in original.instructions
    path.write_text(VALID.replace("Use only", "Always use only"), encoding="utf-8")
    assert loader.load().digest != original.digest


@pytest.mark.parametrize("content", ["no frontmatter", VALID.replace("name: adaptive-study", "name: wrong"), VALID.replace("description: Use when creating educational summaries and flashcards from a source.", "description: ''"), VALID.replace('version: "1.0.0"', 'version: 1'), VALID.replace("metadata:", "metadata: [")])
def test_invalid_skill(tmp_path, content):
    from app.services.skill_loader import SkillLoader
    from app.core.exceptions import AgentError
    write_skill(tmp_path, content)
    with pytest.raises(AgentError) as raised:
        SkillLoader(tmp_path).load()
    assert raised.value.code == "SKILL_UNAVAILABLE"


def test_missing_and_disallowed_skill(tmp_path):
    from app.services.skill_loader import SkillLoader
    from app.core.exceptions import AgentError
    with pytest.raises(AgentError):
        SkillLoader(tmp_path).load()
    write_skill(tmp_path)
    with pytest.raises(AgentError):
        SkillLoader(tmp_path).load("../other")


def test_absolute_root_independent_of_cwd(tmp_path, monkeypatch):
    from app.services.skill_loader import SkillLoader
    root = tmp_path / "skills"
    write_skill(root)
    monkeypatch.chdir(tmp_path)
    assert SkillLoader(root).load().name == "adaptive-study"
