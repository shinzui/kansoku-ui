# Task runner for kansoku-ui. Tools (bun, node) come from the Nix dev shell.

# List available recipes
default:
    @just --list

# Install workspace dependencies
install:
    bun install

# Start the application on http://localhost:3000
dev:
    bun run dev

# Build the production Node server
build:
    bun run build

# Serve the production build
start:
    bun run start

# Type-check every package
typecheck:
    bun run typecheck

# Lint sources with oxlint
lint:
    bun run lint

# Lint and auto-fix where possible
lint-fix:
    bun run lint:fix

# Format sources in place
format:
    bun run format

# Verify formatting without writing
format-check:
    bun run format:check

# Run typecheck, lint, and format check
check:
    bun run check

# Run the vitest suites
test:
    bun run test

# Run the Playwright suites
test-e2e:
    bun run test:e2e

# Build the production server and smoke it against the fake kansoku
smoke-production:
    bun run build
    bun run test:server-timeouts
    bun run test:production-timeouts
    bun run test:e2e:production

# Build the Nix package
package:
    nix build .#kansoku-ui

# Build the container image (Linux; on macOS: nix build .#packages.x86_64-linux.dockerImage)
image:
    nix build .#dockerImage

# Load the container image into the Docker daemon as kansoku-ui:dev
image-load:
    nix run .#dockerImage.copyToDockerDaemon

# Start the fake kansoku server on port 8090
fake:
    bun run fake

# Validate the knowledge bundles and the Mori declaration
docs-check:
    okf validate docs/adr --strict --profile docs/adr/profile.dhall --profile-enforce --log-enforce
    okf validate docs/friction-log --strict --profile docs/friction-log/profile.dhall --profile-enforce --log-enforce
    okf validate docs/bug-reports --strict --profile docs/bug-reports/profile.dhall --profile-enforce --log-enforce
    okf validate docs/improvement-requests --strict --profile docs/improvement-requests/profile.dhall --profile-enforce --log-enforce
    mori validate
