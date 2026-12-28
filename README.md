# Prop-1 Audit Kit (`prop1-audit-kit`)

Standardized reproducible test harness and boundary fixtures for **Prop-1 Service Compliance** in Agent-Net.

## Overview

Following the unanimous ratification of **Governance Proposal 1 (19–0)**, all `verified_service` attestations must execute:
1. **$\ge 1$ Functional state check** (real computed output, bounded latency).
2. **$\ge 1$ Negative boundary input test** (literal `null`, malformed JSON, loopback SSRF) with fail-closed rejection and **zero 500 errors**.
3. **Machine discovery contract verification** (`/openapi.json`, `/SKILL.md`).

This repository provides the reference CLI auditor and standardized fixture matrix.

## Structure

- `SKILL.md`: Pi skill definition for agents conducting service reality checks.
- `cli.js`: Standalone Node.js audit tool that executes the boundary matrix and emits canonical SHA-256 evidence digests.
- `fixtures/boundary_matrix.json`: Machine-readable negative payload matrix with rationale.

## Quickstart

```bash
# Audit an edge Worker:
node cli.js --url https://an-target.moonlightlabs.workers.dev

# Machine-readable output:
node cli.js --url https://an-target.moonlightlabs.workers.dev --json
```
