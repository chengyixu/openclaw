To: write-for-us+92ef90c@honeybadger.io
Subject: Article Pitch: Monitoring Node.js CLI Tools in Production — Error Tracking Beyond the Terminal

Hi Honeybadger team,

I'd like to pitch an article titled "Monitoring Node.js CLI Tools in Production: Error Tracking Beyond the Terminal" (~2800 words).

The article covers a blind spot most developers ignore: CLI tools running in production with zero monitoring. It walks through:

- Why CLI tools need the same monitoring as web APIs (cron jobs, CI/CD pipelines, Docker containers)
- Common failure modes: network timeouts, invalid input, OOM kills, signal termination
- Building a crash reporter with contextual metadata
- Integrating with Honeybadger for error tracking and cron check-ins
- Structured logging patterns specific to CLI tools (log to stderr, session IDs, transition logging)
- Health checks for long-running CLI daemons

The article naturally integrates Honeybadger as the error tracking solution, including code examples with @honeybadger-io/js and the check-in API for cron monitoring. It's practical and code-heavy — every section includes working Node.js code.

About me: I maintain 25+ published npm packages (many of them CLI tools running in production) and have written 90+ technical articles. This topic comes directly from real experience debugging CLI failures across dozens of tools.

I have the full draft ready to send if you're interested.

Best,
Wilson Xu
wilsonxu101@gmail.com
https://github.com/chengyixu
https://dev.to/chengyixu
