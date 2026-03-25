# PostgreSQL Full Text Search with Node.js: A Practical Guide

When your application needs to search through text data, the instinct is often to reach for Elasticsearch or Algolia. But if you're already running PostgreSQL, you already have a powerful full text search engine built in — and it's surprisingly capable. PostgreSQL's full text search has come a long way, and with the right techniques, it can handle most real-world search needs without adding external infrastructure.

In this article, we'll build a real search feature using PostgreSQL's native full text search capabilities from a Node.js application. We'll cover the core concepts, indexing strategies, and practical patterns you'll actually use in production.

## How PostgreSQL Full Text Search Works

PostgreSQL's full text search operates on two key concepts: **documents** and **queries**. A document is the text you want to search — stored in your database. A query is what you search for. Both get processed through text search configurations that define how text is tokenized and ranked.

The core functions you'll work with are:

- `to_tsvector()` — converts a document into a searchable `tsvector`
- `to_tsquery()` — converts a search term into a searchable `tsquery`
- `ts_rank()` — ranks results by relevance

```sql
-- Example: basic full text search
SELECT title, content
FROM articles
WHERE to_tsvector('english', title || ' ' || content) @@ to_tsquery('english', 'postgresql');
```

The `@@` operator checks if a `tsvector` matches a `tsquery`. This is the fundamental operation behind every search.

## Setting Up a Node.js Project

Let's set up a practical example. We'll create a searchable articles table and build a Node.js search module around it.

First, the database schema:

```sql
CREATE TABLE articles (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  author TEXT NOT NULL,
  published_at TIMESTAMP DEFAULT NOW(),
  search_vector TSVECTOR
);

-- Create a GIN index for fast full text search
CREATE INDEX articles_search_idx ON articles USING GIN (search_vector);

-- Automatically update the search vector on insert/update
CREATE TRIGGER articles_search_update
BEFORE INSERT OR UPDATE ON articles
FOR EACH ROW
EXECUTE FUNCTION tsvector_update_trigger(
  search_vector, 'english', title, content
);
```

The GIN (Generalized Inverted Index) index is critical — it's what makes full text searches fast even with thousands of rows. Without it, PostgreSQL has to scan every row and apply the search expression each time.

Now let's set up the Node.js side with `pg`, the standard PostgreSQL client:

```bash
npm install pg
```

```javascript
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Insert an article
async function createArticle({ title, content, author }) {
  const result = await pool.query(
    `INSERT INTO articles (title, content, author)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [title, content, author]
  );
  return result.rows[0];
}
```

## Building the Search Function

Now for the core search functionality. PostgreSQL's `tsquery` supports several useful operators:

```sql
-- AND: both terms must match
'postgresql & node'

-- OR: either term matches
'postgresql | node'

-- NOT: term must not match
'postgresql & !sql'

-- Prefix matching: matches "node" and "nodejs"
'node:*'
```

Here's a robust search implementation in Node.js:

```javascript
async function searchArticles(query, options = {}) {
  const { limit = 10, offset = 0 } = options;

  // Sanitize and convert user query to tsquery
  // Replace spaces with & for AND behavior, or use | for OR
  const sanitizedQuery = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(term => term.length > 0)
    .join(' & ');

  if (!sanitizedQuery) {
    return [];
  }

  const result = await pool.query(
    `SELECT
       id, title, author, published_at,
       ts_rank(search_vector, query) as rank,
       ts_headline('english', title || ' ' || content, query,
         'MaxWords=50, MinWords=20, StartSel=<mark>, StopSel=</mark>') as snippet
     FROM articles,
          to_tsquery('english', $1) as query
     WHERE search_vector @@ query
     ORDER BY rank DESC
     LIMIT $2 OFFSET $3`,
    [sanitizedQuery, limit, offset]
  );

  return result.rows;
}
```

This function does several things well:

1. **Sanitizes input** — strips special characters that could break tsquery syntax
2. **Uses `ts_headline()`** — returns highlighted snippets rather than full content
3. **Ranks results** — most relevant matches float to the top
4. **Supports pagination** — `limit` and `offset` for paginated results

## Handling Prefix Searches

Users expect search-as-you-type behavior. PostgreSQL supports prefix matching with the `:*` operator:

```sql
-- Matches "node", "nodejs", "nodejs express", etc.
SELECT * FROM articles WHERE search_vector @@ to_tsquery('english', 'node:*');
```

To add prefix search to our Node.js function, append `:*` to each term:

```javascript
function toTsQueryTerms(input) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(term => term.length > 0)
    .map(term => `${term}:*`)
    .join(' & ');
}
```

This transforms "node js" into `node:* & js:*`, which matches "node", "nodejs", "node.js", and "javascript" — great for typo-tolerant search.

## Weighted Search: Prioritizing Title Matches

Not all parts of your document are equally important. A match in the title should rank higher than a match in the body. PostgreSQL lets you assign weights (A through D, A being highest) to different columns:

```sql
ALTER TABLE articles ADD COLUMN title_vector TSVECTOR;

CREATE TRIGGER articles_title_search_update
BEFORE INSERT OR UPDATE ON articles
FOR EACH ROW
EXECUTE FUNCTION tsvector_update_trigger(
  title_vector, 'english', title
);

-- Search with weights: title matches (A) rank higher than content matches (B)
SELECT id, title, ts_rank(
  setweight(title_vector, 'A') || setweight(search_vector, 'B'),
  query
) as rank
FROM articles, to_tsquery('english', $1) as query
WHERE title_vector @@ query OR search_vector @@ query
ORDER BY rank DESC;
```

Now a match in the title contributes more to the ranking score than the same match in the body text.

## Combining Full Text Search with Regular Filters

Real applications rarely have search in isolation. You'll almost always need to combine full text search with regular `WHERE` clause filters:

```javascript
async function searchArticlesFiltered({
  query,
  author,
  dateFrom,
  dateTo,
  limit = 10,
  offset = 0
}) {
  const conditions = ['search_vector @@ query'];
  const params = [query];
  let paramIndex = 2;

  if (author) {
    conditions.push(`author = $${paramIndex++}`);
    params.push(author);
  }

  if (dateFrom) {
    conditions.push(`published_at >= $${paramIndex++}`);
    params.push(dateFrom);
  }

  if (dateTo) {
    conditions.push(`published_at <= $${paramIndex++}`);
    params.push(dateTo);
  }

  const whereClause = conditions.join(' AND ');

  const result = await pool.query(
    `SELECT id, title, author, published_at,
            ts_rank(search_vector, query) as rank,
            ts_headline('english', content, query,
              'MaxWords=50, StartSel=<mark>, StopSel=</mark>') as snippet
     FROM articles,
          to_tsquery('english', $1) as query
     WHERE ${whereClause}
     ORDER BY rank DESC
     LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
    [...params, limit, offset]
  );

  return result.rows;
}
```

This pattern — combining full text search with regular filters — is how most production search features work. The key is that `search_vector @@ query` is just another boolean condition in the `WHERE` clause.

## Autocomplete with trigram Similarity

Full text search with prefix matching handles most autocomplete cases, but for better fuzzy matching — catching typos and misspellings — PostgreSQL's `pg_trgm` extension with the `%` operator is a powerful complement:

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX articles_title_trgm_idx ON articles USING GIN (title gin_trgm_ops);

-- Find articles where title is similar to the search term
SELECT title, similarity(title, 'javscript') as sim
FROM articles
WHERE title % 'javscript'
ORDER BY sim DESC;
```

This would match "javascript" even with the typo "javscript". You can combine both approaches:

```javascript
async function searchWithAutocomplete(query, limit = 10) {
  const result = await pool.query(
    `SELECT id, title, author,
            GREATEST(
              ts_rank(search_vector, query) * 2,
              similarity(title, $1)
            ) as rank
     FROM articles,
          to_tsquery('english', $1) as query
     WHERE search_vector @@ query OR title % $1
     ORDER BY rank DESC
     LIMIT $2`,
    [query, limit]
  );
  return result.rows;
}
```

## Performance Considerations

A few things to keep in mind as your data grows:

**Index maintenance.** The GIN index on `tsvector` columns updates automatically on writes, but for very high-write tables, this can become a bottleneck. Consider `tsvector` columns with `deduplicate_values` storage option to reduce index size.

**Query complexity.** Complex queries with many `OR` conditions or `!*` negation operators can be expensive. Profile your queries with `EXPLAIN ANALYZE`.

**Result set size.** Full text search ranking happens at query time, not index time. Limit your result sets with `LIMIT` to keep response times predictable.

** tsvector columns in trigger vs. generated columns.** PostgreSQL 12+ supports generated columns, which can replace triggers for simpler cases:

```sql
ALTER TABLE articles
ADD COLUMN search_vector TSVECTOR
GENERATED ALWAYS AS (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content, ''))) STORED;
```

## What PostgreSQL Full Text Search Can't Do

It's worth being honest about the limitations. PostgreSQL's full text search is not a replacement for Elasticsearch in these scenarios:

- **Faceted search** — Elasticsearch's aggregations for building filter facets are more mature
- **Distributed search** — if you need to search across multiple databases or services
- **ML-powered search** — vector similarity search (pgvector) handles semantic search better
- **Near-real-time index updates** — Elasticsearch is optimized for sub-second index updates

But for most applications — a blog, an e-commerce catalog, an internal tool — PostgreSQL's built-in full text search is more than enough. You get ACID guarantees, no additional infrastructure, and query flexibility that surprises many developers.

## Wrapping Up

PostgreSQL's full text search capabilities are underrated. With a GIN index, a `tsvector` column, and a handful of SQL functions, you can build fast, rankable, typo-tolerant search without any external services.

The key patterns we covered:
- Use `tsvector` columns with triggers or generated columns
- Index with GIN for fast queries
- Use `ts_headline()` for user-friendly snippets
- Apply weights to prioritize title matches
- Combine full text search freely with regular `WHERE` filters
- Add `pg_trgm` similarity for autocomplete fuzzy matching

Your database is more capable than you think. Next time a search feature is on the roadmap, give PostgreSQL a chance before reaching for external tools.
