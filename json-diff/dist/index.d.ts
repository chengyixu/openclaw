#!/usr/bin/env node
/**
 * jsondiff — Compare JSON files with beautiful structural diffs.
 *
 * Usage:
 *   jsondiff a.json b.json
 *   jsondiff a.json b.json --ignore "$.timestamp"
 *   jsondiff a.json b.json --sort-keys
 *   jsondiff a.json b.json --changes-only
 *   jsondiff a.json b.json --format patch
 *   jsondiff a.json b.json --format unified
 *   jsondiff a.jsonl b.jsonl --jsonl
 *   cat api1.json | jsondiff - api2.json
 *   jsondiff --quiet a.json b.json  (exit 0=identical, 1=different)
 */
export {};
