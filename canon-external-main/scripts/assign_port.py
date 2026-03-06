#!/usr/bin/env python3
import json
import sys
import os

REGISTRY_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'port-registry.json')
START_PORT = 3000

def load_registry():
    if not os.path.exists(REGISTRY_PATH):
        return {"assignments": {}}
    try:
        with open(REGISTRY_PATH, 'r') as f:
            return json.load(f)
    except json.JSONDecodeError:
        return {"assignments": {}}

def save_registry(registry):
    with open(REGISTRY_PATH, 'w') as f:
        json.dump(registry, f, indent=2)

def get_next_port(registry):
    used_ports = set(registry["assignments"].values())
    port = START_PORT
    while port in used_ports:
        port += 1
    return port

def main():
    if len(sys.argv) < 2:
        print("Usage: assign_port.py <project_name>")
        sys.exit(1)

    project_name = sys.argv[1]
    registry = load_registry()

    if project_name in registry["assignments"]:
        print(registry["assignments"][project_name])
    else:
        new_port = get_next_port(registry)
        registry["assignments"][project_name] = new_port
        save_registry(registry)
        print(new_port)

if __name__ == "__main__":
    main()
