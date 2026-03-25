# Create a Homebrew Tap for Your CLI Tool in 10 Minutes

You built a CLI tool. It works. Now you want people to install it with a single command instead of cloning your repo and running `go build` like cavemen. Homebrew taps let you do exactly that, and setting one up takes less time than arguing about tabs versus spaces.

This guide walks you through the entire process: what a tap actually is, how to write a formula, how to set up the GitHub repo, how to test locally, and how to automate everything so you never touch this again.

## What Is a Homebrew Tap?

A tap is a third-party repository of Homebrew formulae. The official Homebrew repository (`homebrew-core`) contains thousands of packages, but getting accepted there requires meeting strict criteria — popularity thresholds, code review, no vendored dependencies, and more.

A tap sidesteps all of that. It's just a GitHub repository named `homebrew-<something>` that contains Ruby formula files. When a user runs:

```bash
brew tap yourname/tools
brew install yourcli
```

Homebrew clones your `homebrew-tools` repo, finds the formula, downloads the binary, and installs it. That's the entire mechanism. No gatekeepers, no waiting, no approval process.

## Step 1: Create the Tap Repository

Create a new GitHub repository named `homebrew-<tapname>`. The `homebrew-` prefix is mandatory — Homebrew uses it to resolve tap names.

```bash
gh repo create homebrew-tools --public --clone
cd homebrew-tools
mkdir Formula
```

The `Formula` directory is where your `.rb` formula files live. One file per tool.

## Step 2: Write the Formula

A formula is a Ruby class that tells Homebrew how to download, build (if needed), and install your tool. Here's a complete formula for a pre-compiled Go binary:

```ruby
# Formula/yourcli.rb
class Yourcli < Formula
  desc "One-line description of what your tool does"
  homepage "https://github.com/yourname/yourcli"
  version "1.2.0"
  license "MIT"

  if OS.mac? && Hardware::CPU.arm?
    url "https://github.com/yourname/yourcli/releases/download/v1.2.0/yourcli_darwin_arm64.tar.gz"
    sha256 "abc123..."
  elsif OS.mac? && Hardware::CPU.intel?
    url "https://github.com/yourname/yourcli/releases/download/v1.2.0/yourcli_darwin_amd64.tar.gz"
    sha256 "def456..."
  elsif OS.linux? && Hardware::CPU.arm?
    url "https://github.com/yourname/yourcli/releases/download/v1.2.0/yourcli_linux_arm64.tar.gz"
    sha256 "ghi789..."
  elsif OS.linux?
    url "https://github.com/yourname/yourcli/releases/download/v1.2.0/yourcli_linux_amd64.tar.gz"
    sha256 "jkl012..."
  end

  def install
    bin.install "yourcli"
  end

  test do
    assert_match "yourcli version", shell_output("#{bin}/yourcli --version")
  end
end
```

Key fields:

- **`desc`**: Short description shown in `brew info`.
- **`url`**: Where Homebrew downloads the archive. Point this at your GitHub release assets.
- **`sha256`**: Integrity hash. Generate it with `shasum -a 256 yourfile.tar.gz`.
- **`bin.install`**: Copies the binary into Homebrew's bin directory.
- **`test`**: A block that runs during `brew test yourcli` to verify the install works.

If your tool is written in Go and you want Homebrew to compile from source instead:

```ruby
class Yourcli < Formula
  desc "Your CLI tool"
  homepage "https://github.com/yourname/yourcli"
  url "https://github.com/yourname/yourcli/archive/refs/tags/v1.2.0.tar.gz"
  sha256 "mno345..."
  license "MIT"

  depends_on "go" => :build

  def install
    system "go", "build", *std_go_args(ldflags: "-s -w -X main.version=#{version}")
  end
end
```

The `std_go_args` helper sets the output path correctly. The `ldflags` strip debug info and inject the version string.

## Step 3: Generate the SHA256 Hash

Download your release tarball and hash it:

```bash
curl -sL https://github.com/yourname/yourcli/releases/download/v1.2.0/yourcli_darwin_arm64.tar.gz | shasum -a 256
```

Paste the output into your formula. If you skip this or get it wrong, `brew install` will fail with a checksum mismatch.

## Step 4: Test Locally

Before pushing, verify the formula works on your machine:

```bash
# Install directly from the local formula file
brew install --formula ./Formula/yourcli.rb

# Verify it runs
yourcli --version

# Run the test block
brew test yourcli

# Clean up
brew uninstall yourcli
```

If something breaks, `brew install --debug --verbose ./Formula/yourcli.rb` gives you the full build log.

## Step 5: Push and Install

Commit the formula file and push:

```bash
git add Formula/yourcli.rb
git commit -m "Add yourcli formula v1.2.0"
git push origin main
```

Now anyone can install your tool:

```bash
brew tap yourname/tools
brew install yourcli
```

The first command clones your tap repo. The second reads the formula and installs. Users only need to run `brew tap` once — after that, `brew install yourcli` works directly.

## The GoReleaser Shortcut

If you're distributing a Go binary, GoReleaser can generate the formula automatically. Add a `brews` section to your `.goreleaser.yml`:

```yaml
brews:
  - repository:
      owner: yourname
      name: homebrew-tools
    directory: Formula
    homepage: "https://github.com/yourname/yourcli"
    description: "Your CLI tool"
    license: "MIT"
    test: |
      system "#{bin}/yourcli", "--version"
```

When you tag a release and run `goreleaser release`, it builds binaries for every platform, creates a GitHub release, generates the formula with correct SHA256 hashes, and pushes it to your tap repo. Zero manual steps.

Install GoReleaser if you haven't:

```bash
brew install goreleaser
```

Then tag and release:

```bash
git tag v1.2.0
git push origin v1.2.0
goreleaser release --clean
```

Done. The formula appears in your tap repo automatically.

## Auto-Update with GitHub Actions

For non-Go projects or if you prefer not to use GoReleaser, a GitHub Actions workflow can update the formula whenever you create a release:

```yaml
# .github/workflows/update-homebrew.yml
name: Update Homebrew Formula
on:
  release:
    types: [published]

jobs:
  update-formula:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          repository: yourname/homebrew-tools
          token: ${{ secrets.TAP_GITHUB_TOKEN }}

      - name: Update formula
        run: |
          VERSION="${{ github.event.release.tag_name }}"
          VERSION="${VERSION#v}"

          # Download and hash each asset
          for arch in darwin_arm64 darwin_amd64 linux_arm64 linux_amd64; do
            URL="https://github.com/yourname/yourcli/releases/download/v${VERSION}/yourcli_${arch}.tar.gz"
            SHA=$(curl -sL "$URL" | shasum -a 256 | cut -d' ' -f1)
            export "SHA_${arch}=${SHA}"
          done

          # Regenerate formula with updated version and hashes
          sed -i "s/version \".*\"/version \"${VERSION}\"/" Formula/yourcli.rb
          # Update each sha256 line accordingly

      - name: Commit and push
        run: |
          git config user.name "github-actions"
          git config user.email "actions@github.com"
          git add Formula/yourcli.rb
          git commit -m "Update yourcli to ${VERSION}"
          git push
```

Create a personal access token with `repo` scope, store it as `TAP_GITHUB_TOKEN` in your main repo's secrets, and every release auto-updates the tap.

## Handling Dependencies

If your tool depends on other packages, declare them in the formula:

```ruby
depends_on "openssl"
depends_on "libpq"
depends_on "node" => :build  # only needed at build time
```

Homebrew resolves and installs these automatically before building your tool. For runtime dependencies, omit the `=> :build` modifier. This is particularly useful for tools that link against system libraries or need a specific runtime like Node.js or Python.

You can also specify version constraints if your tool only works with certain versions:

```ruby
depends_on "python@3.11"
```

## Common Mistakes

**Wrong repo name.** It must start with `homebrew-`. If you name it `my-tools`, `brew tap` won't find it.

**Missing SHA256.** Homebrew refuses to install anything without a valid checksum. Always generate it from the actual release artifact.

**Binary not in archive root.** If your tarball extracts to a subdirectory, `bin.install "yourcli"` won't find the binary. Either flatten the archive or use `bin.install "subdir/yourcli"`.

**Forgetting to update the formula.** After every release, the formula needs new URLs and hashes. Automate this with GoReleaser or GitHub Actions. Manual updates are a trap.

**No test block.** Always include a `test do` block. It helps users verify the install and signals that you care about quality. Even a simple version-check assertion is better than nothing.

## Wrap-Up

A Homebrew tap is a GitHub repo with a Ruby file. That's genuinely all it is. Create the repo, write the formula, push it, and your CLI tool becomes a one-liner install for every macOS and Linux user with Homebrew. Pair it with GoReleaser or a GitHub Actions workflow and you'll never think about distribution again.

```bash
brew tap yourname/tools && brew install yourcli
```

Ship it.
