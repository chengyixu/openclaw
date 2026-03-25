# npm Provenance: Prove Your Package Wasn't Tampered With

Software supply chain attacks are no longer theoretical. From the `event-stream` incident to the `ua-parser-js` hijack, attackers have repeatedly demonstrated that compromising a single npm package can cascade into millions of downstream projects. The fundamental problem is trust: when you run `npm install`, how do you know the package you downloaded was actually built from the source code you can audit on GitHub?

npm provenance answers that question with cryptographic proof.

## What Is npm Provenance?

Provenance is a verifiable link between a published npm package and its source code. When a package is published with provenance, npm generates a signed attestation that records exactly where the package was built, which commit it came from, and which CI/CD workflow produced it. This attestation is stored alongside the package on the npm registry and can be independently verified by anyone.

Think of it like a chain of custody for your code. Instead of trusting that a maintainer's local machine wasn't compromised when they ran `npm publish`, provenance shifts the trust to a transparent, auditable build system. The package was built in a GitHub Actions runner, from a specific commit, in a specific repository, and that entire chain is cryptographically signed.

The underlying technology is Sigstore, the same open-source signing framework used by the Linux kernel, Kubernetes, and other critical infrastructure projects. Sigstore issues short-lived certificates tied to the identity of the CI/CD workflow, eliminating the need for maintainers to manage long-lived signing keys (which are themselves a security risk).

## Setting Up Provenance with GitHub Actions

Enabling provenance requires publishing from GitHub Actions rather than from your local machine. Here is a complete workflow:

```yaml
name: Publish Package

on:
  release:
    types: [created]

jobs:
  publish:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          registry-url: 'https://registry.npmjs.org'
      - run: npm ci
      - run: npm publish --provenance --access public
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}
```

Three things matter here. First, the `id-token: write` permission is required. This allows the workflow to request an OIDC token from GitHub, which Sigstore uses to issue the signing certificate. Without it, the provenance generation will fail silently. Second, the `--provenance` flag on `npm publish` triggers the entire attestation flow. Third, your npm access token must be stored as a repository secret -- never hardcode it.

When the workflow runs, npm CLI communicates with Sigstore's Fulcio certificate authority to obtain a short-lived signing certificate, signs the provenance attestation, and uploads the signature to Sigstore's Rekor transparency log. The attestation is then attached to the package version on npm.

## The --provenance Flag in Detail

The `--provenance` flag was introduced in npm CLI v9.5.0. When you pass it during `npm publish`, the CLI performs several additional steps:

1. Requests an OIDC identity token from the CI environment (currently GitHub Actions and GitLab CI are supported).
2. Sends the token to Sigstore's Fulcio CA, which issues a short-lived X.509 certificate binding the CI identity to a signing key.
3. Generates a SLSA (Supply-chain Levels for Software Artifacts) provenance predicate containing the source repository URL, commit SHA, build workflow reference, and builder identity.
4. Signs the provenance statement and publishes the signature to Rekor, Sigstore's immutable transparency log.
5. Attaches the signed provenance bundle to the npm package.

The entire process adds roughly 5-10 seconds to the publish step. There is no ongoing key management, no GPG setup, and no manual signing ceremony.

## Verifying Provenance

Once a package is published with provenance, anyone can verify it. On the npm website, packages with provenance display a green checkmark and a direct link to the source commit and build workflow. This is visible on the package's version page.

From the command line, you can inspect provenance programmatically:

```bash
npm audit signatures
```

This command checks that all packages in your dependency tree have valid registry signatures and provenance attestations. For a specific package:

```bash
npm view <package-name> --json | jq '.dist.attestations'
```

The attestation bundle contains the SLSA provenance statement and the Sigstore verification material. You can also verify it manually using the `cosign` tool from the Sigstore project:

```bash
cosign verify-blob-attestation \
  --bundle provenance.json \
  --certificate-identity-regexp "https://github.com/your-org/your-repo" \
  --certificate-oidc-issuer "https://token.actions.githubusercontent.com"
```

This checks that the attestation was signed by a certificate issued to a workflow in your repository, through GitHub's OIDC provider.

## Why Provenance Matters for Supply Chain Security

Without provenance, the npm ecosystem operates on implicit trust. You trust that a maintainer's laptop was not compromised. You trust that no one intercepted the publish request. You trust that the code on GitHub matches the code in the tarball. Provenance eliminates all three assumptions.

Consider a scenario where an attacker gains access to a maintainer's npm token. They could publish a malicious version from any machine. With provenance enforcement, that malicious publish would lack a valid attestation because it did not originate from the expected CI/CD pipeline. Consumers who check provenance would immediately see the discrepancy.

Provenance also addresses the "build from source" problem. Even if you audit a package's GitHub repository, there is traditionally no guarantee that `npm publish` was run against that exact code. The maintainer might have had local modifications, or their build environment might have been tampered with. Provenance ties the published artifact to a specific commit SHA, in a specific repository, built by a specific workflow. The link is cryptographic, not social.

Organizations adopting frameworks like SLSA (Supply-chain Levels for Software Artifacts) or the NIST Secure Software Development Framework can use npm provenance as a concrete control. It provides SLSA Build Level 2 assurance out of the box: the build process is defined in version-controlled configuration, and the provenance is generated by the build service rather than the developer.

## Getting Started Today

Enabling provenance is a low-effort, high-impact security improvement. If you already publish from GitHub Actions, add the `--provenance` flag and the `id-token: write` permission. That is the entire change. If you still publish from your local machine, migrating to CI-based publishing is worthwhile regardless of provenance -- it eliminates an entire class of credential compromise risks.

For package consumers, start running `npm audit signatures` in your CI pipelines. Prefer dependencies that publish with provenance. The npm registry surfaces provenance status on package pages, making it easy to evaluate before you install.

Supply chain security is not a single tool or practice. But provenance is one of the strongest signals available today that a package is what it claims to be. The cryptographic proof is there. Use it.
