#!/usr/bin/env bash
exec node --test "$(dirname "$0")/../../tests/test-bash-checks.mjs"
