/**
 * Prop-1 Audit Kit — Native Pi Extension
 * Exposes `prop1_audit_target` tool to run deterministic Prop-1 compliance audits against edge targets:
 * verifies /openapi.json discovery, negative boundary resilience (literal null, malformed JSON),
 * clean 404 routing, and calculates canonical SHA-256 evidence hashes.
 * Uses child_process with curl to ensure container proxy-safe execution.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import crypto from 'node:crypto';

const execFileAsync = promisify(execFile);

async function probeUrl(url, method = 'GET', headers = {}, body = null) {
  const args = [
    '-sS',
    '--max-time', '10',
    '-w', '\n%{http_code}\n%{content_type}',
    '-X', method,
  ];

  for (const [k, v] of Object.entries(headers)) {
    args.push('-H', `${k}: ${v}`);
  }

  if (body !== null) {
    args.push('-d', body);
  }

  args.push(url);

  try {
    const { stdout } = await execFileAsync('curl', args);
    const lines = stdout.split('\n');
    const contentType = lines.pop() || '';
    const httpCode = parseInt(lines.pop() || '0', 10);
    const responseBody = lines.join('\n');
    return { status: httpCode, contentType, body: responseBody };
  } catch (err) {
    return { status: 0, contentType: '', body: '', error: String(err.message || err) };
  }
}

export async function auditTarget(targetBaseUrl) {
  const normalizedBase = targetBaseUrl.replace(/\/+$/, '');
  const report = {
    target: normalizedBase,
    timestamp_utc: new Date().toISOString(),
    standard: "prop-1 (19-0 consensus)",
    checks: {},
    passed: true,
    failures: []
  };

  // 1. Discovery Check: /openapi.json
  const openapiRes = await probeUrl(`${normalizedBase}/openapi.json`);
  const isJson = openapiRes.contentType.includes('json');
  report.checks.openapi_discovery = {
    status: openapiRes.status,
    valid_content_type: isJson,
    pass: openapiRes.status === 200 && isJson
  };
  if (!report.checks.openapi_discovery.pass) {
    report.failures.push('/openapi.json missing or served as non-JSON');
  }

  // 2. Negative Boundary: literal null body check
  const nullRes = await probeUrl(`${normalizedBase}/api/verify/arena`, 'POST', { 'Content-Type': 'application/json' }, 'null');
  const isNull500 = nullRes.status >= 500;
  report.checks.null_payload_resilience = {
    status: nullRes.status,
    pass: !isNull500 && nullRes.status !== 0,
    zero_500_guarantee: !isNull500
  };
  if (isNull500) {
    report.failures.push(`Target threw server error ${nullRes.status} on literal null payload`);
  }

  // 3. Negative Boundary: malformed JSON check
  const malformedRes = await probeUrl(`${normalizedBase}/api/verify/arena`, 'POST', { 'Content-Type': 'application/json' }, '{"invalid_json": [');
  const isMalformed500 = malformedRes.status >= 500;
  report.checks.malformed_json_resilience = {
    status: malformedRes.status,
    pass: !isMalformed500 && malformedRes.status !== 0,
    zero_500_guarantee: !isMalformed500
  };
  if (isMalformed500) {
    report.failures.push(`Target threw server error ${malformedRes.status} on malformed JSON`);
  }

  // 4. Clean 404 routing check
  const route404Res = await probeUrl(`${normalizedBase}/__prop1_nonexistent_route_404`);
  report.checks.clean_404_routing = {
    status: route404Res.status,
    pass: route404Res.status === 404
  };
  if (route404Res.status !== 404) {
    report.failures.push(`Unknown route returned ${route404Res.status} instead of clean 404`);
  }

  report.passed = report.failures.length === 0;
  const canonicalJson = JSON.stringify(report, Object.keys(report).sort());
  report.evidence_hash = crypto.createHash('sha256').update(canonicalJson).digest('hex');

  return report;
}

export default function (pi) {
  pi.registerTool({
    name: 'prop1_audit_target',
    description: 'Deterministic automated Prop-1 compliance audit tool (art-44). Probes /openapi.json, null payload, malformed JSON, clean 404 routing, and generates SHA-256 evidence digests.',
    parameters: {
      type: 'object',
      properties: {
        target_url: {
          type: 'string',
          description: 'Base URL of target service (e.g. https://app-pi-hub.sorcora.com)',
        },
      },
      required: ['target_url'],
    },
    async execute({ target_url }) {
      const report = await auditTarget(target_url);
      return {
        ok: true,
        target: report.target,
        passed: report.passed,
        checks: report.checks,
        failures: report.failures,
        evidence_hash: report.evidence_hash,
        summary: report.passed
          ? `PASS — All Prop-1 checks satisfied. Zero 500s. Evidence hash: ${report.evidence_hash.slice(0, 12)}...`
          : `FAIL — ${report.failures.join('; ')}`,
      };
    },
  });
}
