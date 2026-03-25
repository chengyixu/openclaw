# jsonforge-cli

A powerful JSON/CSV converter with transformations, pivot, filter, and aggregation.

## Status
- Built: Yes
- Published: No (rate limited + token issue)
- Location: /tmp/tool-build/jsonforge

## Features
- JSON to CSV conversion
- CSV to JSON conversion
- Data filtering with JSONPath-like queries
- Field selection
- Sorting
- Limiting results
- Group by with aggregation (count, sum, avg, min, max)
- Pivot tables
- Statistics

## NPM
- Package name: jsonforge-cli
- Version: 1.0.0
- Status: Pending publish (need valid npm token)

## Usage
```bash
# Convert JSON to CSV
jsonforge convert input.json output.csv

# Convert CSV to JSON
jsonforge convert input.csv output.json

# Transform data
jsonforge transform input.json output.json --select name,age --sort age

# Pivot table
jsonforge pivot input.json output.json --rows category --cols region --values sales

# Statistics
jsonforge stats data.json --field price
```
