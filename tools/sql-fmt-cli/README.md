# sql-fmt-cli

> Format and prettify SQL queries from the command line — no dependencies, works instantly.

## Install

```bash
npm install -g sql-fmt-cli
```

## Usage

```bash
# Format an inline query
sql-fmt "select id, name from users where active=1 order by name"

# Format a file, print to stdout
sql-fmt --file query.sql

# Format a file and write back in place
sql-fmt --file query.sql --write

# Use 4-space indent
sql-fmt --indent 4 "select * from orders"

# Uppercase all keywords
sql-fmt --uppercase "select id from users"

# Pipe from stdin
cat query.sql | sql-fmt
```

## Output Example

Input:
```sql
select u.id, u.name, o.total from users u inner join orders o on u.id=o.user_id where u.active=1 and o.total > 100 group by u.id, u.name order by o.total desc limit 10
```

Output:
```sql
Select u.id,
  u.name,
  o.total
From users u
Inner join orders o
On u.id = o.user_id
Where u.active = 1
  And o.total > 100
Group by u.id,
  u.name
Order by o.total desc
Limit 10
```

With `--uppercase`:
```sql
SELECT u.id,
  u.name,
  o.total
FROM users u
INNER JOIN orders o
ON u.id = o.user_id
WHERE u.active = 1
  AND o.total > 100
GROUP BY u.id,
  u.name
ORDER BY o.total DESC
LIMIT 10
```

## Options

| Flag | Short | Description |
|------|-------|-------------|
| `--file <path>` | `-f` | Read SQL from a file |
| `--write` | `-w` | Write formatted SQL back to the file (requires `--file`) |
| `--indent <n>` | `-i` | Number of spaces for indentation (default: `2`) |
| `--uppercase` | `-u` | Uppercase all SQL keywords |
| `--help` | `-h` | Show help |

## Supported SQL

- `SELECT`, `FROM`, `WHERE`, `JOIN` (all variants: `INNER`, `LEFT`, `RIGHT`, `FULL`, `CROSS`)
- `INSERT INTO ... VALUES`, `UPDATE ... SET`, `DELETE FROM`
- `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`
- `GROUP BY`, `ORDER BY`, `HAVING`, `LIMIT`, `OFFSET`
- `UNION`, `UNION ALL`, `INTERSECT`, `EXCEPT`
- `WITH` (CTEs)
- `CASE / WHEN / THEN / ELSE / END`
- Subqueries with deeper indentation
- Single-quoted string literals (`'hello'`)
- `--` and `/* */` comments preserved

## License

MIT — Wilson Xu
