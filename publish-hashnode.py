#!/usr/bin/env python3
"""Publish articles to Hashnode via GraphQL API"""

import json
import sys
import urllib.request

API_KEY = "REDACTED"  # Use Hashnode PAT from settings/developer
PUB_ID = "69bba30c767249358dcb240a"
API_URL = "https://gql.hashnode.com/"

TAGS = {
    "javascript": {"id": "56744721958ef13879b94cad", "name": "JavaScript", "slug": "javascript"},
    "nodejs": {"id": "56744722958ef13879b94ffb", "name": "Node.js", "slug": "nodejs"},
    "cli": {"id": "56744723958ef13879b953a7", "name": "cli", "slug": "cli"},
    "tools": {"id": "56744721958ef13879b94e0c", "name": "tools", "slug": "tools"},
    "webdev": {"id": "56744722958ef13879b94f1b", "name": "Web Development", "slug": "web-development"},
    "programming": {"id": "56744721958ef13879b94c7e", "name": "General Programming", "slug": "programming"},
}

ARTICLES = [
    {
        "file": "/Users/wilsonxu/.openclaw/article-urlmeta.md",
        "title": "Extract Metadata from Any URL with a Single CLI Command",
        "canonical": "https://dev.to/chengyixu/extract-metadata-from-any-url-with-a-single-cli-command-49i3",
        "tags": ["javascript", "nodejs", "cli", "tools"],
    },
    {
        "file": "/Users/wilsonxu/.openclaw/article-gitignore-gen.md",
        "title": "Never Write a .gitignore by Hand Again — Build an Auto-Detecting Generator CLI",
        "canonical": "https://dev.to/chengyixu/never-write-a-gitignore-by-hand-again-build-an-auto-detecting-generator-cli-1497",
        "tags": ["javascript", "nodejs", "cli", "tools"],
    },
    {
        "file": "/Users/wilsonxu/.openclaw/article-repocard.md",
        "title": "Generate Beautiful GitHub Repo Cards in Your Terminal",
        "canonical": "https://dev.to/chengyixu/generate-beautiful-github-repo-cards-in-your-terminal",
        "tags": ["javascript", "nodejs", "cli", "tools"],
    },
    {
        "file": "/Users/wilsonxu/.openclaw/article-web-perf-cli.md",
        "title": "How to Build a Web Performance Monitoring CLI with Node.js and Lighthouse",
        "canonical": "https://dev.to/chengyixu/how-to-build-a-web-performance-monitoring-cli-with-nodejs-and-lighthouse-58ib",
        "tags": ["javascript", "nodejs", "webdev", "tools"],
    },
    {
        "file": "/Users/wilsonxu/.openclaw/article-pkgjson.md",
        "title": "Inspect Any package.json from the Terminal — Build a Query CLI",
        "canonical": "https://dev.to/chengyixu/inspect-any-packagejson-from-the-terminal-build-a-query-cli-1fo2",
        "tags": ["javascript", "nodejs", "cli", "tools"],
    },
]

MUTATION = """
mutation PublishPost($input: PublishPostInput!) {
  publishPost(input: $input) {
    post {
      id
      url
      title
    }
  }
}
"""

def publish_article(article):
    # Read the markdown file
    with open(article["file"], "r") as f:
        content = f.read()

    # Remove the first H1 line since Hashnode uses the title field
    lines = content.split("\n")
    if lines[0].startswith("# "):
        content = "\n".join(lines[1:]).lstrip()

    # Build tags list
    tags = [TAGS[t] for t in article["tags"] if t in TAGS]

    # Build variables
    variables = {
        "input": {
            "title": article["title"],
            "contentMarkdown": content,
            "publicationId": PUB_ID,
            "tags": tags,
            "originalArticleURL": article["canonical"],
        }
    }

    payload = json.dumps({
        "query": MUTATION,
        "variables": variables,
    }).encode("utf-8")

    req = urllib.request.Request(
        API_URL,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": API_KEY,
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            result = json.loads(resp.read().decode("utf-8"))
            return result
    except urllib.error.HTTPError as e:
        error_body = e.read().decode("utf-8")
        return {"error": f"HTTP {e.code}", "body": error_body}
    except Exception as e:
        return {"error": str(e)}


def main():
    results = []
    for i, article in enumerate(ARTICLES):
        print(f"\n[{i+1}/{len(ARTICLES)}] Publishing: {article['title']}")
        result = publish_article(article)

        if "data" in result and result["data"] and result["data"].get("publishPost"):
            post = result["data"]["publishPost"]["post"]
            print(f"  SUCCESS: {post['url']}")
            results.append({"title": article["title"], "url": post["url"], "status": "published"})
        elif "errors" in result:
            errors = result.get("errors", [])
            error_msg = errors[0]["message"] if errors else "Unknown error"
            print(f"  FAILED: {error_msg}")
            results.append({"title": article["title"], "error": error_msg, "status": "failed"})
        else:
            print(f"  FAILED: {json.dumps(result)}")
            results.append({"title": article["title"], "error": str(result), "status": "failed"})

    print("\n" + "=" * 60)
    print("RESULTS SUMMARY")
    print("=" * 60)
    for r in results:
        if r["status"] == "published":
            print(f"  [OK] {r['title']}")
            print(f"       {r['url']}")
        else:
            print(f"  [FAIL] {r['title']}: {r.get('error', 'unknown')}")

    print(f"\nPublished: {sum(1 for r in results if r['status'] == 'published')}/{len(results)}")


if __name__ == "__main__":
    main()
