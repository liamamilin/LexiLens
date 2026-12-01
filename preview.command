#!/bin/bash
cd "$(dirname "$0")"
python3 scripts/build_content.py
echo ""
echo "Starting local preview at http://localhost:8080 (Press Ctrl+C to stop)"
open "http://localhost:8080" >/dev/null 2>&1 || true
python3 -m http.server 8080
