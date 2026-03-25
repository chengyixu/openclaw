# Polygon MCP Tools - Complete Parameter Reference

## Market Data

### get_aggs
Aggregate bars (OHLCV) for a ticker over a date range.
- `ticker` (str, required): Ticker symbol
- `multiplier` (int, required): Size of the timespan multiplier
- `timespan` (str, required): second/minute/hour/day/week/month/quarter/year
- `from_` (str, required): Start date (YYYY-MM-DD or timestamp)
- `to` (str, required): End date (YYYY-MM-DD or timestamp)
- `adjusted` (bool): Adjust for splits. Default: null (server default true)
- `sort` (str): "asc" or "desc"
- `limit` (int): Max results per page (up to 50000)

Response fields per bar: `o` (open), `h` (high), `l` (low), `c` (close), `v` (volume), `vw` (vwap), `t` (timestamp ms), `n` (transactions)

### list_aggs
Iterate through aggregate bars with pagination. Same params as get_aggs.

### get_daily_open_close_agg
Single day OHLCV for a ticker.
- `ticker` (str, required)
- `date` (str, required): YYYY-MM-DD
- `adjusted` (bool)

Response: `open`, `high`, `low`, `close`, `volume`, `preMarket`, `afterHours`

### get_previous_close_agg
Previous trading day's OHLCV.
- `ticker` (str, required)
- `adjusted` (bool)

### get_grouped_daily_aggs
All tickers' daily bars for a specific date.
- `date` (str, required): YYYY-MM-DD
- `adjusted` (bool)
- `include_otc` (bool)
- `locale` (str)
- `market_type` (str)

## Snapshots

### get_snapshot_ticker
Real-time snapshot for one ticker.
- `market_type` (str, required): stocks/forex/crypto/otc
- `ticker` (str, required)

Response includes: `day` (today OHLCV), `prevDay` (yesterday OHLCV), `lastTrade`, `lastQuote`, `min` (last minute bar), `todaysChange`, `todaysChangePerc`

### get_snapshot_all
Snapshot of all tickers in a market.
- `market_type` (str, required)
- `tickers` (str[], optional): Filter to specific tickers (max 250)
- `include_otc` (bool)

### get_snapshot_direction
Market gainers or losers.
- `market_type` (str, required)
- `direction` (str, required): "gainers" or "losers"
- `include_otc` (bool)

### get_snapshot_option
Option contract snapshot.
- `underlying_asset` (str, required): e.g., "AAPL"
- `option_contract` (str, required): OCC format e.g., "O:AAPL251219C00150000"

### list_universal_snapshots
Universal snapshots across asset types.
- `type` (str, required): Asset type
- `ticker_any_of` (str[]): Filter tickers
- `limit` (int)
- `sort` (str)
- `order` (str)

## Reference Data

### get_ticker_details
Detailed info for a ticker (name, market, exchange, CIK, market cap, shares outstanding, SIC code, description, homepage, etc.).
- `ticker` (str, required)
- `date` (str): Point-in-time lookup

### list_tickers
Search/list tickers.
- `ticker` (str): Exact ticker filter
- `search` (str): Search by name
- `market` (str): stocks/crypto/fx/otc
- `type` (str): CS (common stock), ETF, FUND, etc.
- `exchange` (str): Exchange MIC
- `active` (bool)
- `cik` (str)
- `cusip` (str)
- `date` (str)
- `limit` (int)
- `sort` (str)
- `order` (str)

### get_ticker_types
List all supported ticker types.
- `asset_class` (str)
- `locale` (str)

### get_exchanges
List exchanges.
- `asset_class` (str)
- `locale` (str)

### list_conditions
Trade/quote condition codes.
- `asset_class` (str)
- `data_type` (str)
- `id` (int)
- `sip` (str)

## Fundamentals

### list_stock_financials
Quarterly/annual financial statements (income, balance sheet, cash flow).
- `ticker` (str): Filter by ticker
- `cik` (str): Filter by CIK
- `company_name` (str): Exact name
- `company_name_search` (str): Search name
- `sic` (str): SIC code
- `filing_date` / `filing_date_gt` / `filing_date_gte` / `filing_date_lt` / `filing_date_lte` (str): Filing date filters
- `period_of_report_date` / `period_of_report_date_gt` / etc. (str): Report period filters
- `timeframe` (str): "quarterly" or "annual"
- `include_sources` (bool)
- `limit` (int)
- `sort` (str)
- `order` (str)

Response contains `financials` object with `income_statement`, `balance_sheet`, `cash_flow_statement`, `comprehensive_income` sub-objects.

### list_dividends
Cash dividend history.
- `ticker` (str)
- `ex_dividend_date` (str): Filter by ex-date
- `dividend_type` (str): "CD" (cash), "SC" (special cash), etc.
- `frequency` (int): 1=annual, 2=bi-annual, 4=quarterly, 12=monthly
- `limit` (int)

### list_splits
Stock split history.
- `ticker` (str)
- `execution_date` (str)
- `reverse_split` (bool)
- `limit` (int)

## Trades & Quotes

### get_last_trade
Most recent trade for a stock ticker.
- `ticker` (str, required)

### get_last_quote
Most recent NBBO quote.
- `ticker` (str, required)

### list_trades
Historical trades with timestamp filters.
- `ticker` (str, required)
- `timestamp` / `timestamp_gt` / `timestamp_gte` / `timestamp_lt` / `timestamp_lte` (str)
- `limit` (int)
- `sort` (str)
- `order` (str)

### list_quotes
Historical quotes with timestamp filters. Same params as list_trades.

## Forex & Crypto

### get_last_forex_quote
Latest forex quote.
- `from_` (str, required): Base currency (e.g., "EUR")
- `to` (str, required): Quote currency (e.g., "USD")

### get_last_crypto_trade
Latest crypto trade.
- `from_` (str, required): e.g., "BTC"
- `to` (str, required): e.g., "USD"

### get_real_time_currency_conversion
Convert currencies at live rate.
- `from_` (str, required)
- `to` (str, required)
- `amount` (float)
- `precision` (int)

## Market Info

### get_market_status
Current trading status of all exchanges.

### get_market_holidays
Upcoming market holidays with open/close times.

## News

### list_ticker_news
Recent news articles for a ticker.
- `ticker` (str)
- `published_utc` (str): Filter by publish date
- `sort` (str)
- `order` (str)
- `limit` (int)
