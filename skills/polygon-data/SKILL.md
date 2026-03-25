---
name: polygon-data
description: Fetch financial data from Polygon.io via MCP tools and return as pandas DataFrames. Use when the user asks for stock data, market data, OHLCV bars, ticker info, financials, dividends, splits, news, snapshots, quotes, trades, technical indicators, forex, crypto, options, or market status from Polygon. Triggers on requests like "get AAPL price history", "fetch financial data for TSLA", "show me OHLCV for these tickers", "get dividend history", "market snapshot", or any request involving Polygon API data retrieval into a DataFrame or structured output.
---

# Polygon Data Fetcher

Fetch financial data from Polygon.io MCP tools and structure results into pandas DataFrames.

## Prerequisites

The Polygon MCP server must be configured. All `mcp__polygon__*` tools are available. Use `ToolSearch` with `+polygon` to discover tools if needed.

## Quick Reference

| Data Type | MCP Tool | Key Params |
|-----------|----------|------------|
| OHLCV bars | `mcp__polygon__get_aggs` | ticker, multiplier, timespan, from_, to |
| Previous close | `mcp__polygon__get_previous_close_agg` | ticker |
| Daily open/close | `mcp__polygon__get_daily_open_close_agg` | ticker, date |
| Ticker details | `mcp__polygon__get_ticker_details` | ticker |
| Financials | `mcp__polygon__list_stock_financials` | ticker, timeframe |
| Dividends | `mcp__polygon__list_dividends` | ticker |
| Splits | `mcp__polygon__list_splits` | ticker |
| News | `mcp__polygon__list_ticker_news` | ticker |
| Snapshot | `mcp__polygon__get_snapshot_ticker` | market_type, ticker |
| All snapshots | `mcp__polygon__get_snapshot_all` | market_type, tickers[] |
| Gainers/Losers | `mcp__polygon__get_snapshot_direction` | market_type, direction |
| Last trade | `mcp__polygon__get_last_trade` | ticker |
| Last quote | `mcp__polygon__get_last_quote` | ticker |
| Trades | `mcp__polygon__list_trades` | ticker |
| Quotes | `mcp__polygon__list_quotes` | ticker |
| Grouped daily | `mcp__polygon__get_grouped_daily_aggs` | date |
| Iterate aggs | `mcp__polygon__list_aggs` | ticker, multiplier, timespan, from_, to |
| Market status | `mcp__polygon__get_market_status` | - |
| Market holidays | `mcp__polygon__get_market_holidays` | - |
| Forex quote | `mcp__polygon__get_last_forex_quote` | from_, to |
| Crypto trade | `mcp__polygon__get_last_crypto_trade` | from_, to |
| Currency convert | `mcp__polygon__get_real_time_currency_conversion` | from_, to, amount |
| Option snapshot | `mcp__polygon__get_snapshot_option` | underlying_asset, option_contract |
| Universal snap | `mcp__polygon__list_universal_snapshots` | type, ticker_any_of[] |
| List tickers | `mcp__polygon__list_tickers` | market, type, search, active |
| Ticker types | `mcp__polygon__get_ticker_types` | asset_class, locale |
| Exchanges | `mcp__polygon__get_exchanges` | asset_class |
| Conditions | `mcp__polygon__list_conditions` | asset_class, data_type |

## Workflow

### 1. Determine data type needed

Map the user's request to one or more MCP tools from the table above.

### 2. Fetch data via MCP tools

Call the appropriate `mcp__polygon__*` tool(s). For multiple tickers, call tools in parallel where possible.

**OHLCV example** (most common):
```
mcp__polygon__get_aggs(
  ticker="AAPL",
  multiplier=1,
  timespan="day",
  from_="2025-01-01",
  to="2025-12-31",
  adjusted=true,
  sort="asc",
  limit=50000
)
```

Response structure: `{"results": [{"o": open, "h": high, "l": low, "c": close, "v": volume, "vw": vwap, "t": timestamp_ms, "n": transactions}, ...], "ticker": "AAPL", "resultsCount": N, "status": "OK"}`

### 3. Transform to DataFrame

Write a Python script that constructs a pandas DataFrame from the MCP response. Standard column naming:

**OHLCV DataFrame columns:**
```python
columns = ["ticker", "date", "open", "high", "low", "close", "volume", "vwap", "transactions"]
```

Timestamp conversion: `pd.to_datetime(row["t"], unit="ms").strftime("%Y-%m-%d")`

**Financials DataFrame columns:**
```python
columns = ["ticker", "period", "fiscal_year", "fiscal_period", "revenue", "net_income",
           "total_assets", "total_equity", "total_debt", "operating_cash_flow",
           "eps_basic", "eps_diluted"]
```

### 4. Output format

Default to displaying the DataFrame inline. If the user requests a file, save as parquet or CSV:
- Parquet: `df.to_parquet("output.parquet", index=False)`
- CSV: `df.to_csv("output.csv", index=False)`

## Multi-Ticker Pattern

For multiple tickers, fetch in parallel and concatenate:

```python
import pandas as pd

all_data = []
for ticker in tickers:
    result = fetch_aggs(ticker, ...)  # MCP call
    for bar in result["results"]:
        all_data.append({
            "ticker": ticker,
            "date": pd.to_datetime(bar["t"], unit="ms").strftime("%Y-%m-%d"),
            "open": bar["o"],
            "high": bar["h"],
            "low": bar["l"],
            "close": bar["c"],
            "volume": bar["v"],
            "vwap": bar.get("vw"),
            "transactions": bar.get("n"),
        })
df = pd.DataFrame(all_data)
```

## Timespan Values

Valid `timespan` values: `second`, `minute`, `hour`, `day`, `week`, `month`, `quarter`, `year`

The `multiplier` parameter scales the timespan (e.g., multiplier=5, timespan="minute" = 5-minute bars).

## Market Types

For snapshot tools, `market_type` must be one of: `stocks`, `forex`, `crypto`, `otc`

## Ticker Formats

| Asset Class | Format | Example |
|-------------|--------|---------|
| Stocks | Plain symbol | `AAPL`, `MSFT` |
| Forex | `C:` prefix | `C:EURUSD`, `C:USDJPY` |
| Crypto | `X:` prefix | `X:BTCUSD`, `X:ETHUSD` |
| Indices | `I:` prefix | `I:SPX`, `I:VIX` |
| Options | OCC format | `O:AAPL251219C00150000` |

## Error Handling

- Rate limit (429): Tools auto-retry with backoff. No special handling needed.
- Empty results: Check `resultsCount` or `len(results)` before DataFrame construction.
- Invalid ticker: Returns `{"status": "NOT_FOUND"}` or empty results.

## Reference

For complete MCP tool parameter details, see [references/polygon_mcp_tools.md](references/polygon_mcp_tools.md).
