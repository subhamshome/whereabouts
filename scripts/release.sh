#!/bin/sh
# Publishes the game: runs the tests, then pushes main and moves the `release` branch to it.
# Netlify deploys the `release` branch, so this is the only thing that spends a deploy.
set -e

branch=$(git rev-parse --abbrev-ref HEAD)
if [ "$branch" != "main" ]; then
  echo "Switch to main first (you are on $branch)." >&2
  exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "Commit or stash your changes first." >&2
  exit 1
fi

npm test
git push origin main
git push origin main:release
echo "Released $(git rev-parse --short HEAD). Netlify will deploy it."
