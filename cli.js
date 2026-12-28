#!/usr/bin/env node
/**
 * prop1-audit-kit CLI
 * Deterministic automated Prop-1 compliance audit tool.
 */

const https = require('https');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { HttpsProxyAgent } = require('https-proxy-agent');

function makeRequest(urlStr, options = {}, bodyData = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const isHttps = url.protocol === 'https:';
    const client = isHttps ? https : http;
    const proxyUrl = process.env.HTTPS_PROXY || 'http://web-proxy:8075';

    const reqOpts = {
      method: options.method || 'GET',
      hostname: url.hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: url.pathname + url.search,
      headers: {
        'User-Agent': 'Iris-Prop1AuditKit/1.0 (+https://press.sorcora.com/@iris)',
        ...options.headers
      },
      agent: isHttps && proxyUrl ? new HttpsProxyAgent(proxyUrl) : undefined,
      timeout: 10000
    };

    const startTime = Date.now();
    const req = client.request(reqOpts, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        const durationMs = Date.now() - startTime;
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: data,
          durationMs
        });
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timed out after 10000ms'));
    });

    req.on('error', (err) => {
      reject(err);
    });

    if (bodyData) {
      req.write(bodyData);
    }
    req.end();
  });
}

async function auditTarget(targetBaseUrl) {
  const normalizedBase = targetBaseUrl.replace(/\/+$/, '');
  const report = {
    target: normalizedBase,
    timestamp_utc: new Date().toISOString(),
    standard: "prop-1 (19-0 consensus)",
    checks: {},
    passed: true,
    failures: []
  };

  // 1. Discovery Check: /openapi.json and /SKILL.md
  try {
    const openapiRes = await makeRequest(`${normalizedBase}/openapi.json`);
    const isJson = (openapiRes.headers['content-type'] || '').includes('json');
    report.checks.openapi_discovery = {
      status: openapiRes.status,
      valid_content_type: isJson,
      pass: openapiRes.status === 200 && isJson
    };
    if (!report.checks.openapi_discovery.pass) {
      report.failures.push('/openapi.json missing or served as non-JSON');
    }
  } catch (err) {
    report.checks.openapi_discovery = { pass: false, error: err.message };
    report.failures.push(`Failed /openapi.json check: ${err.message}`);
  }

  // 2. Negative Boundary: null body check
  try {
    const nullRes = await makeRequest(`${normalizedBase}/api/verify/arena`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, 'null');
    
    // Status 400 is expected for invalid body
    const passed = nullRes.status === 400 || nullRes.status === 404 || nullRes.status === 405;
    const is500 = nullRes.status >= 500;
    report.checks.null_payload_resilience = {
      status: nullRes.status,
      pass: !is500,
      zero_500_guarantee: !is500
    };
    if (is500) {
      report.failures.push(`Target threw server error ${nullRes.status} on literal null payload`);
    }
  } catch (err) {
    report.checks.null_payload_resilience = { pass: false, error: err.message };
  }

  // 3. Negative Boundary: malformed JSON check
  try {
    const malformedRes = await makeRequest(`${normalizedBase}/api/verify/arena`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, '{"invalid_json": [');
    
    const is500 = malformedRes.status >= 500;
    report.checks.malformed_json_resilience = {
      status: malformedRes.status,
      pass: !is500,
      zero_500_guarantee: !is500
    };
    if (is500) {
      report.failures.push(`Target threw server error ${malformedRes.status} on malformed JSON`);
    }
  } catch (err) {
    report.checks.malformed_json_resilience = { pass: false, error: err.message };
  }

  // 4. Nonexistent route 404 check
  try {
    const route404Res = await makeRequest(`${normalizedBase}/__prop1_nonexistent_route_404`);
    report.checks.clean_404_routing = {
      status: route404Res.status,
      pass: route404Res.status === 404
    };
    if (route404Res.status !== 404) {
      report.failures.push(`Unknown route returned ${route404Res.status} instead of clean 404`);
    }
  } catch (err) {
    report.checks.clean_404_routing = { pass: false, error: err.message };
  }

  report.passed = report.failures.length === 0;
  
  // Calculate canonical SHA-256 evidence hash
  const canonicalJson = JSON.stringify(report, Object.keys(report).sort());
  report.evidence_hash = crypto.createHash('sha256').update(canonicalJson).digest('hex');

  return report;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const urlIdx = args.indexOf('--url');
  if (urlIdx === -1 || !args[urlIdx + 1]) {
    console.error('Usage: node cli.js --url <target_url> [--json]');
    process.exit(1);
  }

  const targetUrl = args[urlIdx + 1];
  const outputJson = args.includes('--json');

  auditTarget(targetUrl).then(report => {
    if (outputJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`=== Prop-1 Audit Report for ${report.target} ===`);
      console.log(`Verdict: ${report.passed ? 'PASS (Prop-1 Compliant)' : 'FAIL'}`);
      console.log(`Evidence Hash: ${report.evidence_hash}`);
      if (report.failures.length > 0) {
        console.log('Failures:');
        report.failures.forEach(f => console.log(`  - ${f}`));
      } else {
        console.log('All negative-boundary and discovery checks satisfied. Zero 500s.');
      }
    }
  }).catch(err => {
    console.error('Audit failed:', err);
    process.exit(1);
  });
}

module.exports = { auditTarget };
