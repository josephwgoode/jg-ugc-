#!/bin/bash
# Installs the viral-hoops-clipper skill and agent for this user. Safe to run again.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
data="$HOME/ViralHoops"
skill="$HOME/.claude/skills/viral-hoops-clipper"

find_python() {
  for p in python3.13 python3.12 python3.11 python3.10 python3; do
    if command -v "$p" >/dev/null && "$p" -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
      command -v "$p"; return
    fi
  done
  return 1
}

need=()
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || need+=(ffmpeg)
find_python >/dev/null || need+=(python@3.13)
if [ ${#need[@]} -gt 0 ]; then
  command -v brew >/dev/null || { echo "Install Homebrew from https://brew.sh first (needed for: ${need[*]})."; exit 1; }
  brew install "${need[@]}"
fi

mkdir -p "$data" "$HOME/.claude/agents"
chmod 700 "$data"
"$(find_python)" -m venv "$data/venv"
"$data/venv/bin/python" -m pip install --quiet --upgrade pip yt-dlp pillow

if [ "$here" != "$skill" ]; then
  mkdir -p "$skill"
  cp -R "$here/SKILL.md" "$here/setup.sh" "$here/scripts" "$skill/"
  cp "$here/../../agents/viral-hoops-agent.md" "$HOME/.claude/agents/"
fi

cat > "$data/hoops" <<EOF
#!/bin/bash
export PATH="$(dirname "$(command -v ffmpeg)"):\$PATH"
exec "$data/venv/bin/python" "$skill/scripts/hoops.py" "\$@"
EOF
chmod +x "$data/hoops"
"$data/hoops" slots >/dev/null
echo "Ready. In Claude Code, say: run my viral hoops batch"
