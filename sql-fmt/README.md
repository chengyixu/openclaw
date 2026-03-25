# sql-fmt-cli

> Format SQL queries from stdin or file — uppercase keywords, one clause per line, indent subqueries. Zero dependencies.

[![npm version](https://img.shields.io/npm/v/sql-fmt-cli.svg)](https://www.npmjs.com/package/sql-fmt-cli)
[![license](https://img.shields.io/npm/l/sql-fmt-cli.svg)](LICENSE)

## Install

```bash
npm install -g sql-fmt-cli
```

## Usage

```bash
# Format a file in-place (prints to stdout)
sqlfmt query.sql

# Pipe from stdin
echo "select id,name from users where active=1 order by name" | sqlfmt

# CI check — exits 1 if not formatted
sqlfmt query.sql --check
```

## Example

Input:
```sql
select id,name from users where active=1 order by name
```

Output:
```sql
SELECT id,
       name
FROM users
WHERE active = 1
ORDER BY name
```

## Features

- Uppercases all SQL keywords (`SELECT`, `FROM`, `WHERE`, `JOIN`, `GROUP BY`, …)
- Puts each clause on its own line
- Indents subqueries inside parentheses
- Handles quoted strings and identifiers without corrupting them
- Preserves `--` line comments and `/* */` block comments
- `--check` flag for CI pipelines
- Zero runtime dependencies — pure Node.js

## Supported SQL

Works with MySQL, PostgreSQL, SQLite, and most ANSI SQL dialects.

Supports: `SELECT`, `FROM`, `WHERE`, `JOIN` variants, `GROUP BY`, `HAVING`, `ORDER BY`, `LIMIT`, `OFFSET`, `UNION`, `INSERT`, `UPDATE`, `DELETE`, `CREATE TABLE`, `ALTER TABLE`, `WITH` (CTEs), window functions, `CASE` expressions, and more.

## License

MIT
