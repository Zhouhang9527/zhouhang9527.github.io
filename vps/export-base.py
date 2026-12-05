"""Export the trusted Pages tree, not the working checkout or private build assets."""
import argparse
from pathlib import Path, PurePosixPath
import json
import re
import subprocess
import tarfile
import tempfile

ROOTS = set("about archives categories css ginka ginka-pack images js links page tags vendor".split())
TOP = set("404.html article-index.json atom.xml baidusitemap.xml index.html manifest.webmanifest music.json robots.txt search.xml site-version.json sitemap.xml sw.js".split())
TYPES = set(".html .css .js .mjs .json .xml .webmanifest .txt .svg .jpg .jpeg .png .gif .webp .ico .woff .woff2 .ogg .mp3".split())


def allowed(name):
    parts = PurePosixPath(name).parts
    if not parts or any(x in ("", ".", "..") or x.startswith(".") or "\\" in x or ":" in x for x in parts):
        return False
    if len(parts) == 1:
        return name in TOP
    if parts[0] == "ginka-pack":
        return parts[1] == "art" and PurePosixPath(name).suffix == ".png"
    if name.startswith("ginka/"):
        return name != "ginka/index.html" and PurePosixPath(name).suffix in TYPES
    return (parts[0] in ROOTS or re.fullmatch(r"20\d\d", parts[0])) and PurePosixPath(name).suffix.lower() in TYPES


def export(repo, revision, destination):
    # The caller supplies a trusted Git repo; do not accept archives from visitors.
    sha = subprocess.check_output(
        ["git", "-C", str(repo), "rev-parse", "--verify", "--end-of-options", revision + "^{commit}"], text=True
    ).strip()
    if not re.fullmatch(r"[a-f0-9]{40}", sha):
        raise ValueError("Expected a SHA-1 commit")
    if destination.exists() or destination.is_symlink():
        raise ValueError("Destination must be a new directory")
    destination.mkdir(parents=True)
    with tempfile.TemporaryFile() as archive:
        subprocess.run(["git", "-C", str(repo), "archive", "--format=tar", sha], stdout=archive, check=True)
        archive.seek(0)
        with tarfile.open(fileobj=archive, mode="r:") as source:
            members = [m for m in source if m.isfile() and allowed(m.name)]
            names = {m.name for m in members}
            if not {"index.html", "404.html", "article-index.json", "search.xml", "site-version.json"} <= names:
                raise ValueError("Not a complete published Pages revision")
            metadata = next(m for m in members if m.name == "site-version.json")
            version = json.loads(source.extractfile(metadata).read())
            if not version.get("source"):
                raise ValueError("Pages source metadata is missing")
            source.extractall(destination, members=members, filter="data")
    print(f"Exported {len(members)} public files from {sha[:7]} to {destination}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("revision", help="an already fetched trusted gh-pages commit")
    parser.add_argument("destination", type=Path)
    parser.add_argument("--repo", type=Path, default=Path("."))
    args = parser.parse_args()
    export(args.repo.resolve(), args.revision, args.destination.absolute())
