#!/usr/bin/env bash
exec node --test "$(dirname "$0")/test-bash-checks.mjs"
