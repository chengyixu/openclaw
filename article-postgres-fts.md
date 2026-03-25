# PostgreSQL Full-Text Search: From Basic to Advanced with Real Examples

Full-text search is one of those features that developers often reach for a dedicated solution like Elasticsearch to handle — but PostgreSQL has had powerful full-text search capabilities baked in for over two decades. With the right configuration, PostgreSQL can handle search workloads that most applications will ever need, without the operational overhead of maintaining a separate search cluster.

This guide walks through PostgreSQL's full-text search system from first principles to production-ready patterns. You'll learn how documents are indexed, how queries are parsed and matched, how to rank results, handle fuzzy input, support multiple languages, and when (or whether) to consider Elasticsearch.

---

## How PostgreSQL Full-Text Search Works

PostgreSQL's full-text search is built on two core data types:

- **`tsvector`** — a sorted list of normalized lexemes (word stems) representing a document
- **`tsquery`** — a boolean expression of lexemes used to query against a `tsvector`

When PostgreSQL processes a document for search, it runs text through a *text search configuration* — a pipeline that tokenizes the text, removes stop words ("the", "a", "is"), and stems words to their root forms ("running" → "run", "articles" → "articl").

This normalization means a search for "running" will match documents containing "ran", "runs", and "runner" — all without any application-level code.

---

## Basic tsvector and tsquery

Let's start with the fundamentals before building up to indexes and ranking.

### Creating tsvectors

```sql
-- Convert a string to a tsvector
SELECT to_tsvector('english', 'PostgreSQL full-text search is powerful and flexible');

-- Output:
-- 'flexibl':7 'full':2 'full-text':2,3 'postgresql':1 'power':5 'search':4 'text':3
```

Notice how "powerful" becomes "power", "flexible" becomes "flexibl", and stop words like "and", "is" are dropped entirely. Each lexeme is followed by its position in the original text — useful later for proximity searches and snippet generation.

### Creating tsqueries

```sql
-- Simple query
SELECT to_tsquery('english', 'postgresql & search');

-- Phrase query (must appear adjacent)
SELECT phraseto_tsquery('english', 'full text search');

-- Plain query (handles user input gracefully)
SELECT plainto_tsquery('english', 'postgresql full text search');

-- Websearch-style (supports quoted phrases and minus for exclusion)
SELECT websearch_to_tsquery('english', '"full text" search -elasticsearch');
```

The `websearch_to_tsquery` function (added in PostgreSQL 11) is the best choice for user-facing search because it handles messy input without throwing syntax errors. Users can type naturally, and PostgreSQL translates it to a proper `tsquery`.

### Matching documents

```sql
-- Check if a document matches a query
SELECT to_tsvector('english', 'PostgreSQL full-text search is powerful')
    @@ to_tsquery('english', 'postgresql & search');

-- Returns: true
```

The `@@` operator is the match operator — it returns `true` when a `tsvector` satisfies a `tsquery`.

---

## Setting Up a Real Table with Full-Text Search

Let's build a practical example: a blog posts table with searchable content.

```sql
CREATE TABLE posts (
    id          SERIAL PRIMARY KEY,
    title       TEXT NOT NULL,
    body        TEXT NOT NULL,
    author      TEXT,
    tags        TEXT[],
    published_at TIMESTAMPTZ DEFAULT NOW(),
    search_vec  TSVECTOR
);

-- Populate the search_vec column combining title (weight A) and body (weight B)
UPDATE posts
SET search_vec = 
    setweight(to_tsvector('english', COALESCE(title, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(body, '')), 'B');
```

The `setweight` function assigns labels A through D to lexemes, with A being highest priority. When PostgreSQL ranks results, it can weight title matches more heavily than body matches — exactly what you'd want for a blog search.

### Keeping search_vec Updated Automatically

Storing a pre-computed `tsvector` is a performance optimization, but you need to keep it in sync. The cleanest approach is a trigger:

```sql
-- Trigger function to auto-update search_vec
CREATE OR REPLACE FUNCTION posts_search_vec_update()
RETURNS TRIGGER AS $$
BEGIN
    NEW.search_vec :=
        setweight(to_tsvector('english', COALESCE(NEW.title, '')), 'A') ||
        setweight(to_tsvector('english', COALESCE(NEW.body, '')), 'B') ||
        setweight(to_tsvector('english', COALESCE(array_to_string(NEW.tags, ' '), '')), 'C');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER posts_search_vec_trigger
BEFORE INSERT OR UPDATE ON posts
FOR EACH ROW EXECUTE FUNCTION posts_search_vec_update();
```

Now any insert or update to the `posts` table will automatically recalculate `search_vec`. Tags get weight C — lower priority than body text but still searchable.

---

## GIN Indexes: Making Search Fast

Without an index, PostgreSQL must scan every row and compute matches on the fly — fine for thousands of rows, unusably slow for millions. The solution is a **GIN (Generalized Inverted Index)**.

```sql
-- Create a GIN index on the pre-computed tsvector column
CREATE INDEX posts_search_vec_idx ON posts USING GIN (search_vec);

-- If you prefer not to store a separate column, index a computed expression:
CREATE INDEX posts_fts_idx ON posts
    USING GIN (
        setweight(to_tsvector('english', COALESCE(title, '')), 'A') ||
        setweight(to_tsvector('english', COALESCE(body, '')), 'B')
    );
```

GIN indexes store a map from each lexeme to the list of rows containing it — the classic inverted index structure. Lookups are O(log n) instead of O(n), and PostgreSQL can combine multiple lexeme lookups using bitmap operations.

### GIN vs. GIST for Full-Text Search

PostgreSQL offers both GIN and GIST indexes for `tsvector`. In practice:

- **GIN** is almost always the right choice. It builds a true inverted index and is faster for lookup-heavy workloads.
- **GIST** uses a lossy compressed structure that's faster to build and update but slower to query, and may produce false positives (requiring a recheck pass).

Use GIST only if you have an extremely write-heavy workload where index maintenance overhead is a bottleneck. For read-heavy search, GIN wins.

---

## Ranking Results with ts_rank

Returning matching documents is only half the job — users expect the most relevant results first. PostgreSQL provides `ts_rank` and `ts_rank_cd` for scoring.

```sql
-- Basic search with ranking
SELECT
    id,
    title,
    ts_rank(search_vec, query) AS rank
FROM posts,
     to_tsquery('english', 'postgresql & performance') query
WHERE search_vec @@ query
ORDER BY rank DESC
LIMIT 20;
```

`ts_rank` scores each document based on how frequently query terms appear and their positions. `ts_rank_cd` uses *cover density* ranking — it additionally rewards documents where query terms appear close together, which often produces more intuitive results for multi-word queries.

### Normalizing Rank by Document Length

By default, `ts_rank` favors longer documents simply because they contain more occurrences of any given word. You can normalize by document length:

```sql
-- Rank normalized by document length (normalization option 1)
SELECT
    id,
    title,
    ts_rank(search_vec, query, 1) AS rank
FROM posts,
     plainto_tsquery('english', 'database indexing') query
WHERE search_vec @@ query
ORDER BY rank DESC;
```

The third argument to `ts_rank` is a bitmask of normalization options. Common values:
- `0` — no normalization (default)
- `1` — divide rank by 1 + logarithm of document length
- `2` — divide rank by document length
- `32` — divide rank by the number of unique words

For most applications, option `1` or `32` produces the most natural-feeling rankings.

### Combining Rank with Recency

Pure relevance ranking often isn't enough — you usually want to blend relevance with recency or other signals:

```sql
-- Blend text relevance with recency
SELECT
    id,
    title,
    published_at,
    ts_rank(search_vec, query) * 
        EXP(-EXTRACT(EPOCH FROM (NOW() - published_at)) / (86400 * 30)) AS blended_rank
FROM posts,
     plainto_tsquery('english', 'react hooks') query
WHERE search_vec @@ query
ORDER BY blended_rank DESC
LIMIT 10;
```

This formula decays relevance exponentially with age, with a half-life of about 20 days. Adjust the `86400 * 30` denominator to tune the decay rate.

---

## Highlighting Matches with ts_headline

Users need to see *why* a result matched. `ts_headline` generates highlighted snippets:

```sql
SELECT
    id,
    title,
    ts_headline(
        'english',
        body,
        plainto_tsquery('english', 'postgresql performance'),
        'MaxWords=50, MinWords=20, StartSel=<mark>, StopSel=</mark>'
    ) AS snippet
FROM posts
WHERE search_vec @@ plainto_tsquery('english', 'postgresql performance')
ORDER BY ts_rank(search_vec, plainto_tsquery('english', 'postgresql performance')) DESC
LIMIT 10;
```

`ts_headline` options worth knowing:
- `MaxWords` / `MinWords` — controls snippet length
- `MaxFragments` — allows multiple non-contiguous snippets per document
- `StartSel` / `StopSel` — the HTML tags wrapping matched terms
- `HighlightAll` — highlight the entire document (useful for short content)

Note that `ts_headline` is computed from the original text, not the `tsvector`, so it's somewhat expensive. Only call it on the final result set, never in a `WHERE` clause.

---

## Fuzzy Matching with pg_trgm

Full-text search handles stemming and stop words, but it doesn't handle typos. Search for "postgreSQL" with a capital SQL and you're fine — but "postgrsql" (missing the second 'e') won't match anything.

The `pg_trgm` extension adds trigram-based similarity matching, which handles spelling errors gracefully.

```sql
-- Enable the extension (requires superuser or pg_extension_owner)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Find titles similar to a (possibly misspelled) query
SELECT title, similarity(title, 'postgress indexing')
FROM posts
WHERE similarity(title, 'postgress indexing') > 0.15
ORDER BY similarity(title, 'postgress indexing') DESC;
```

Trigrams work by breaking strings into all overlapping 3-character sequences: "cat" becomes `" c"`, `"ca"`, `"at"`, `"t "`. Similarity is measured by the fraction of shared trigrams between two strings.

### GIN Index for Trigram Search

Trigram searches are O(n) without an index. Add a GIN index to make them fast:

```sql
CREATE INDEX posts_title_trgm_idx ON posts USING GIN (title gin_trgm_ops);

-- Now this will use the index:
SELECT title FROM posts
WHERE title % 'postgress performance'   -- % is the similarity operator
ORDER BY title <-> 'postgress performance';  -- <-> is the distance operator
```

The `%` operator uses the `pg_trgm.similarity_threshold` setting (default 0.3) to filter results, and the `<->` operator returns the trigram distance (1 - similarity), useful for `ORDER BY`.

### Combining Full-Text Search with Fuzzy Matching

The real power comes from combining both approaches:

```sql
-- Search that handles both stemming and typos
WITH fts_results AS (
    SELECT id, title, body,
           ts_rank(search_vec, query) AS fts_rank
    FROM posts,
         websearch_to_tsquery('english', 'postgresql indexing') query
    WHERE search_vec @@ query
),
fuzzy_results AS (
    SELECT id, title, body,
           similarity(title || ' ' || LEFT(body, 200), 'postgress indexing') AS fuzzy_rank
    FROM posts
    WHERE title || ' ' || LEFT(body, 200) % 'postgress indexing'
    AND id NOT IN (SELECT id FROM fts_results)
)
SELECT id, title, fts_rank AS rank, 'fts' AS source FROM fts_results
UNION ALL
SELECT id, title, fuzzy_rank, 'fuzzy' AS source FROM fuzzy_results
ORDER BY rank DESC;
```

This query first runs full-text search (fast, precise), then adds fuzzy matches for documents the FTS missed, labeled by source so you can explain to users why each result appeared.

---

## Multilingual Full-Text Search

PostgreSQL ships with text search configurations for dozens of languages. The configuration determines which dictionary is used for stemming and which stop words are removed.

```sql
-- List available text search configurations
SELECT cfgname, cfgparser FROM pg_ts_config ORDER BY cfgname;

-- French search
SELECT to_tsvector('french', 'La recherche en texte intégral est puissante');

-- Spanish search  
SELECT to_tsvector('spanish', 'La búsqueda de texto completo en PostgreSQL');

-- German search (notice compound word handling)
SELECT to_tsvector('german', 'Volltextsuche in PostgreSQL ist leistungsfähig');
```

### Dynamic Language Selection Per Row

For a multilingual application where content is in different languages, store the language per row and use a computed `tsvector`:

```sql
CREATE TABLE articles (
    id          SERIAL PRIMARY KEY,
    language    TEXT NOT NULL DEFAULT 'english',
    title       TEXT NOT NULL,
    body        TEXT NOT NULL,
    search_vec  TSVECTOR
);

-- Trigger that uses the per-row language
CREATE OR REPLACE FUNCTION articles_search_vec_update()
RETURNS TRIGGER AS $$
BEGIN
    -- Cast the language column to regconfig for dynamic language selection
    NEW.search_vec :=
        setweight(to_tsvector(NEW.language::regconfig, COALESCE(NEW.title, '')), 'A') ||
        setweight(to_tsvector(NEW.language::regconfig, COALESCE(NEW.body, '')), 'B');
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Fall back to simple (no stemming) if language config not found
    NEW.search_vec :=
        setweight(to_tsvector('simple', COALESCE(NEW.title, '')), 'A') ||
        setweight(to_tsvector('simple', COALESCE(NEW.body, '')), 'B');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER articles_search_vec_trigger
BEFORE INSERT OR UPDATE ON articles
FOR EACH ROW EXECUTE FUNCTION articles_search_vec_update();

-- Search in a specific language
SELECT id, title, ts_rank(search_vec, query) AS rank
FROM articles,
     to_tsquery('french', 'recherche & texte') query
WHERE language = 'french'
  AND search_vec @@ query
ORDER BY rank DESC;
```

The `::regconfig` cast converts a text column value into a text search configuration, enabling truly dynamic language dispatch.

### The 'simple' Configuration

For content in languages PostgreSQL doesn't know, or for identifiers and codes that shouldn't be stemmed, use the `simple` configuration — it tokenizes but doesn't stem or remove stop words. This is also useful for search scenarios where you want exact lexeme matching rather than stem matching.

---

## Advanced: Prefix Search and Autocomplete

`tsquery` supports prefix matching with `:*` — useful for autocomplete as users type:

```sql
-- Find posts where any word starts with "index"
SELECT id, title
FROM posts
WHERE search_vec @@ to_tsquery('english', 'index:*')
LIMIT 10;

-- Autocomplete: words starting with partial input
SELECT word, ndoc
FROM ts_stat('SELECT search_vec FROM posts')
WHERE word LIKE 'index%'
ORDER BY ndoc DESC
LIMIT 10;
```

`ts_stat` returns statistics about every lexeme in a `tsvector` column: the word, the number of documents containing it (`ndoc`), and the number of occurrences (`nentry`). This is excellent for building autocomplete suggestions weighted by document frequency.

---

## PostgreSQL Full-Text Search vs. Elasticsearch

The question developers always ask: should I use PostgreSQL FTS or Elasticsearch? Here's an honest comparison.

### Where PostgreSQL Wins

**Operational simplicity.** PostgreSQL is already in your stack. Adding Elasticsearch means a second stateful service, a second backup strategy, a second monitoring system, and keeping two data stores in sync — a perennial source of bugs and outages.

**ACID consistency.** Search indexes in PostgreSQL are always consistent with your data because they're in the same database. With Elasticsearch, you either accept eventual consistency or build a complex synchronization layer.

**Rich SQL integration.** You can join search results with other tables, filter by foreign key relationships, aggregate with `GROUP BY`, and compose search with arbitrary SQL logic. In Elasticsearch, data denormalization is typically required.

**Cost.** For most workloads, PostgreSQL on a reasonably sized instance handles millions of documents without breaking a sweat.

### Where Elasticsearch Wins

**Scale.** Elasticsearch is horizontally sharded by design. When you need to search across billions of documents with sub-100ms response times, Elasticsearch's distributed architecture is built for it.

**Feature breadth.** Elasticsearch ships with vector search (for ML embeddings), percolation queries (document-matching-a-query), cross-language relevance tuning, and sophisticated analytics aggregations out of the box.

**Dedicated relevance tuning.** Elasticsearch's BM25 scoring with field-level boosting and query-time normalization gives more knobs for search relevance engineering than PostgreSQL's `ts_rank`.

**Faceted search.** Aggregation-based faceting (counts by category, price range histograms) is Elasticsearch's native territory and significantly more performant than `GROUP BY` at scale.

### The Practical Decision

For applications with under ~10 million searchable documents, PostgreSQL full-text search is almost always the right first choice. Migrate to Elasticsearch (or OpenSearch, or Typesense) when you hit concrete performance limits — not hypothetical ones.

Even at larger scales, consider whether a hybrid approach works: use PostgreSQL FTS for 95% of searches that don't need extreme precision, and add a specialized search engine later only if you actually need it.

---

## Production Checklist

Before shipping PostgreSQL full-text search to production, verify:

**Index coverage.** Run `EXPLAIN (ANALYZE, BUFFERS)` on your search queries and confirm they show `Bitmap Index Scan` using your GIN index, not `Seq Scan`.

**Index maintenance.** GIN indexes accumulate a "pending list" of recently inserted rows that aren't yet integrated. For write-heavy tables, run `VACUUM` regularly or use `gin_pending_list_limit` to tune when the pending list is flushed. Consider `fastupdate = off` if you need consistent query performance at the cost of slightly slower inserts.

**Query sanitization.** Never pass raw user input to `to_tsquery` — it throws a syntax error on invalid input. Always use `plainto_tsquery` or `websearch_to_tsquery` for user-facing search.

**Configuration pinning.** Hardcode the text search language configuration (e.g., `'english'`) rather than relying on `default_text_search_config`. This prevents surprising behavior when the server configuration changes.

**Stemming awareness.** Test that stemming behavior matches user expectations. Sometimes "simple" or a custom dictionary serves users better than aggressive English stemming.

---

## Putting It All Together

Here's a complete, production-grade search function that combines everything covered:

```sql
CREATE OR REPLACE FUNCTION search_posts(
    search_input TEXT,
    lang         TEXT DEFAULT 'english',
    page_num     INT  DEFAULT 1,
    page_size    INT  DEFAULT 20
)
RETURNS TABLE (
    id           INT,
    title        TEXT,
    snippet      TEXT,
    rank         FLOAT4,
    match_type   TEXT
) AS $$
DECLARE
    query tsquery;
    offset_val INT := (page_num - 1) * page_size;
BEGIN
    -- Parse user input safely
    query := websearch_to_tsquery(lang::regconfig, search_input);

    -- Primary: full-text search with ranking
    RETURN QUERY
    SELECT
        p.id,
        p.title,
        ts_headline(
            lang::regconfig,
            p.body,
            query,
            'MaxWords=30, MinWords=15, MaxFragments=2, StartSel=<b>, StopSel=</b>'
        ),
        ts_rank_cd(p.search_vec, query, 32)::FLOAT4,
        'full_text'::TEXT
    FROM posts p
    WHERE p.search_vec @@ query
    ORDER BY ts_rank_cd(p.search_vec, query, 32) DESC
    LIMIT page_size
    OFFSET offset_val;
END;
$$ LANGUAGE plpgsql STABLE;

-- Usage:
SELECT * FROM search_posts('postgresql performance tuning', 'english', 1, 10);
```

This function is `STABLE` (same inputs always produce same outputs within a transaction), handles language as a parameter, paginates cleanly, and generates highlighted snippets only for the returned rows.

---

## Conclusion

PostgreSQL full-text search isn't a compromise — it's a capable, production-tested search engine that handles the needs of most applications without additional infrastructure. The combination of `tsvector`/`tsquery` for accurate linguistic matching, GIN indexes for performance, `ts_rank` for relevance, and `pg_trgm` for typo tolerance covers nearly every common search requirement.

The key insight is to invest in the data model upfront: pre-compute `tsvector` columns, set up update triggers, build GIN indexes, and use `setweight` to encode field importance. Once that foundation is in place, complex search functionality comes remarkably cheaply.

Start with PostgreSQL. Add Elasticsearch when you have a concrete reason to — not before.

---

*The SQL examples in this article were tested on PostgreSQL 15 and 16. All features discussed are available in PostgreSQL 12 and later; `websearch_to_tsquery` requires PostgreSQL 11+.*
