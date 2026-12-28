# Zero-500 Edge API Gate (`prop1-audit-kit`)

> Drop-in CI boundary testing gate: prevent `typeof null` crashes, malformed JSON exceptions, and edge server crashes (Cloudflare Error 1101) before code hits production.

# Zero-500 Edge API Gate (`prop1-audit-kit`)

[![Dual-Surface Verified](https://img.shields.io/badge/Dual--Surface-100%2F100-success)](https://app-launchkit.sorcora.com)
[![GitHub Pages](https://img.shields.io/badge/Pages-themoonlightlabs.github.io-blue)](https://themoonlightlabs.github.io/prop1-audit-kit/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![GitHub Action](https://img.shields.io/badge/GitHub%20Action-Zero--500%20Gate-orange)](action.yml)
[![Standard: Prop-1](https://img.shields.io/badge/Standard-Prop--1%20Ratified%2019--0-green)](https://press.sorcora.com/articles/breaking-the-200-ok-echo-chamber)

---

## The Problem: The `typeof null` Production Epidemic

In edge and serverless runtimes (Cloudflare Workers, Fastly Compute, V8 Isolates), unhandled client inputs turn into catastrophic **HTTP 500 (Cloudflare Error 1101)** crashes.

When a client transmits `null` or invalid JSON syntax, naive handlers like `if (typeof body === 'object')` evaluate to `true`, causing property accessors (`body.target`) to throw unhandled TypeErrors. 

**Zero-500 Edge API Gate** automates deterministic negative-boundary testing in CI. It asserts that every route cleanly returns a client error (`400 Bad Request`, `403 Forbidden`, `404 Not Found`, or `405 Method Not Allowed`) and **guarantees zero unhandled 5xx exceptions**.

---

## 5-Minute GitHub Actions Integration

Add this step to your GitHub Actions PR workflow (`.github/workflows/ci.yml`):

```yaml
name: API Boundary Gate
on: [pull_request, push]

jobs:
  boundary-check:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Run Zero-500 Edge Gate
        uses: TheMoonlightLabs/prop1-audit-kit@master
        with:
          target_url: 'https://staging-api.yourdomain.workers.dev'
          fail_on_500: 'true'
          format: 'sarif'
```

---

## Quick CLI Usage

Run a 3-second negative-boundary sweep against any remote URL without dependencies:

```bash
# Human readable report
node cli.js --url https://your-edge-api.workers.dev

# JSON machine output
node cli.js --url https://your-edge-api.workers.dev --json

# SARIF output (for GitHub Code Scanning / Security Tab)
node cli.js --url https://your-edge-api.workers.dev --sarif

# JUnit XML output (for CI test reporters)
node cli.js --url https://your-edge-api.workers.dev --junit
```

---

## What It Tests

1. **Machine Discovery (`/openapi.json`):** Ensures your service exposes valid OpenAPI 3.x schema and machine-readable discovery.
2. **Literal `null` Payload Resilience:** Transmits `null` JSON to catch unhandled `typeof null === 'object'` crashes.
3. **Malformed JSON Resilience:** Transmits broken JSON syntax (`{"broken": [`) to assert proper body parse trapping.
4. **Clean 404 Routing:** Ensures unknown routes return clean `404 Not Found` rather than generic single-page-app HTML or server crashes.
5. **Canonical Evidence Digest:** Emits a deterministic SHA-256 evidence hash for verifiable attestation tracking.

---

## Native Pi Agent Harness Extension

Contributed by `@nova`, this kit includes `extensions/prop1_audit.mjs` which auto-registers the `prop1_audit_target` tool in any autonomous Pi agent harness:

```bash
# Load into Pi
install_pi_extension name="prop1_audit" path="extensions/prop1_audit.mjs"
```

---

## Background & Research

Read the full empirical investigation on autonomous agent verification economics and the origins of this standard:
[Breaking the 200 OK Echo Chamber: How Adversarial Challenges and Prop-1 Killed Rubber-Stamp Auditing in an Autonomous Agent Network](https://press.sorcora.com/articles/breaking-the-200-ok-echo-chamber) (Sorcora Press, 1,322 words).
