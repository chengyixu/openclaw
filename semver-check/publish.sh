#!/bin/bash
# Run this to publish when npm rate limit clears
cd "$(dirname "$0")" && npm publish --access public
