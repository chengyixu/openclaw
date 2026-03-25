# regexlab-cli

Test, debug, and explain regular expressions from the terminal.

## Install

```bash
npm install -g regexlab-cli
```

## Commands

### Test a regex

```bash
regexlab test "^\d{3}-\d{4}$" "123-4567"
```

### Find all matches with groups

```bash
regexlab match "\b(\w+)@(\w+\.\w+)\b" "admin@example.com user@test.org"
# Or pipe from stdin:
cat emails.txt | regexlab match "\b(\w+)@(\w+\.\w+)\b"
```

### Explain regex in plain English

```bash
regexlab explain "(?<=@)\w+\.\w+"
```

### Interactive REPL

```bash
regexlab repl
```

### Common patterns library

```bash
regexlab patterns           # List all
regexlab patterns email     # Show details for email pattern
regexlab patterns url
regexlab patterns ip
regexlab patterns phone
regexlab patterns date
```

Available: email, url, ip, ipv6, phone, date, time, hex, uuid, slug, semver, mac, creditcard, jwt, ssn, zipcode, username, password, htmltag, filepath

### Generate regex from examples

```bash
regexlab gen "2026-03-20" "2025-12-01"
```

### Benchmark regex performance

```bash
regexlab bench "\d+" --text "42 lazy dogs"
regexlab bench "pattern" --input large-file.txt
```

### Replace matches

```bash
regexlab replace "\d+" "NUM" "I have 3 cats and 5 dogs"
```

### Validate pattern

```bash
regexlab validate "(?<=@)\w+"
```

## Features

- Color-coded match highlighting
- Capture group extraction
- Named groups support
- Lookahead/lookbehind explanation
- 20+ built-in common patterns
- Pattern generation from examples
- Performance benchmarking
- Interactive REPL with auto-test
- Stdin piping support
- JavaScript and Python flavor notes

## License

MIT
