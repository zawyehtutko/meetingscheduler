#!/bin/bash

# Scaffold Repo Script
# Usage: ./scaffold_repo.sh [target_directory]

TARGET_DIR="${1:-.}"
CANON_DIR="$(dirname "$0")"
TEMPLATES_DIR="$CANON_DIR/templates"

echo "🚀 Scaffolding 'Context & Control' workflow in: $TARGET_DIR"

# Ensure target directory exists
if [ ! -d "$TARGET_DIR" ]; then
    echo "❌ Directory $TARGET_DIR does not exist."
    exit 1
fi

# Function to copy template if file doesn't exist
copy_template() {
    local filename=$1
    local dest="$TARGET_DIR/$filename"
    
    if [ -f "$dest" ]; then
        echo "⚠️  $filename already exists. Skipping."
    else
        cp "$TEMPLATES_DIR/$filename" "$dest"
        echo "✅ Created $filename"
    fi
}

copy_template "AGENTS.md"
copy_template "DEVLOG.md"
copy_template "TESTING.md"

# --- Port Registry & Docker Setup ---

PROJECT_NAME=$(basename "$TARGET_DIR")
ASSIGN_PORT_SCRIPT="$CANON_DIR/scripts/assign_port.py"

if [ -f "$ASSIGN_PORT_SCRIPT" ]; then
    echo "🔌 Assigning port for '$PROJECT_NAME'..."
    PORT=$(python3 "$ASSIGN_PORT_SCRIPT" "$PROJECT_NAME")
    echo "✅ Assigned Port: $PORT"

    # Create .env
    ENV_FILE="$TARGET_DIR/.env"
    if [ ! -f "$ENV_FILE" ]; then
        echo "PORT=$PORT" > "$ENV_FILE"
        echo "✅ Created .env with PORT=$PORT"
    else
        # Update existing .env if PORT is missing, or warn
        if grep -q "PORT=" "$ENV_FILE"; then
            echo "⚠️  .env already exists and has PORT. Keeping existing."
        else
            echo "PORT=$PORT" >> "$ENV_FILE"
            echo "✅ Added PORT=$PORT to existing .env"
        fi
    fi

    # Create docker-compose.yml
    DOCKER_COMPOSE_DEST="$TARGET_DIR/docker-compose.yml"
    if [ ! -f "$DOCKER_COMPOSE_DEST" ]; then
        cp "$TEMPLATES_DIR/docker-compose.yml" "$DOCKER_COMPOSE_DEST"
        echo "✅ Created docker-compose.yml from template"
    else
        echo "⚠️  docker-compose.yml already exists. Skipping."
    fi
else
    echo "❌ Could not find assign_port.py at $ASSIGN_PORT_SCRIPT"
fi

echo "🎉 Scaffolding complete!
👉 Project: $PROJECT_NAME
👉 Port: $PORT
👉 Next: 'cd $TARGET_DIR' and 'docker-compose up -d'"
