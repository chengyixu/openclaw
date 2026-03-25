#!/bin/bash
# Run this when npm rate limit clears (~24h after last publish batch)
cd "$(dirname "$0")"
npm publish --access public 2>&1
if [ $? -eq 0 ]; then
  echo "$(date): i18n-check-cli v1.0.1 - PUBLISHED" >> /Users/wilsonxu/.openclaw/published-tools.txt
  curl -s https://registry.npmjs.org/i18n-check-cli/latest | python3 -c "import sys,json; d=json.load(sys.stdin); print('Verified on npm:', d.get('name'), d.get('version'))"
fi
