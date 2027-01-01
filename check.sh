#!/bin/sh
# Runs everything: logic tests, then the scenario validator. Needs only Node.
set -e
cd "$(dirname "$0")"
node test.js
node tools/validate.js
