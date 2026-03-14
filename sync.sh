#!/bin/bash
# ColabFlora Quick Sync Script
# Usage: npm run sync OR bash sync.sh

MESSAGE=${1:-"Update: $(date '+%Y-%m-%d %H:%M')"}

echo "📦 Adding all changes..."
git add .

echo "💾 Committing: $MESSAGE"
git commit -m "$MESSAGE"

echo "🚀 Pushing to GitHub (main)..."
git push origin main

echo "✅ Sync complete!"
