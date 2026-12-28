import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const htmlFiles = fs.readdirSync(ROOT)
  .filter((f) => f.endsWith('.html'))
  .sort();

let errors = 0;
let warnings = 0;

function fail(file, msg) {
  console.error(`ERROR [${file}]: ${msg}`);
  errors++;
}

function warn(file, msg) {
  console.warn(`WARN  [${file}]: ${msg}`);
  warnings++;
}

for (const file of htmlFiles) {
  if (file.startsWith('google')) continue;
  const content = fs.readFileSync(path.join(ROOT, file), 'utf8');

  // 1. Structural tag balance
  for (const tag of ['html', 'head', 'body', 'title', 'main', 'header', 'footer', 'script', 'style']) {
    const opens = (content.match(new RegExp(`<${tag}\\b`, 'gi')) || []).length;
    const closes = (content.match(new RegExp(`</${tag}\\s*>`, 'gi')) || []).length;
    if (opens !== closes) {
      fail(file, `Unbalanced <${tag}> tags (open=${opens}, close=${closes})`);
    }
    if (['html', 'head', 'body', 'title'].includes(tag) && opens > 1) {
      fail(file, `Duplicate <${tag}> tags (${opens})`);
    }
  }

  // 2. JSON-LD syntax
  const ldRegex = /<script\s+type=["']application\/ld\+json["']\s*>([\s\S]*?)<\/script>/gi;
  let match;
  let blockIdx = 0;
  while ((match = ldRegex.exec(content)) !== null) {
    blockIdx++;
    try {
      JSON.parse(match[1]);
    } catch (err) {
      fail(file, `Invalid JSON-LD block #${blockIdx}: ${err.message}`);
    }
  }

  // 3. No placeholder ad labels or PII query redirects
  for (const bad of ['REPLACE_WITH_LABEL', 'SECOND_LABEL']) {
    if (content.includes(bad)) {
      fail(file, `Contains placeholder conversion label: ${bad}`);
    }
  }
  if (/thank-you\.html\?[^\s"']*name=/i.test(content)) {
    fail(file, 'Passes applicant name PII in thank-you.html URL query string');
  }

  // 4. Local href / src / srcset targets exist
  const refRegex = /\b(?:href|src)=["']([^"'#?]+)["']/gi;
  while ((match = refRegex.exec(content)) !== null) {
    const raw = match[1].trim();
    if (/^(?:https?:|mailto:|tel:|data:|javascript:|\/\/|sms:|whatsapp:)/i.test(raw)) continue;
    if (raw.includes('${') || raw.includes('{')) continue;
    const target = raw.startsWith('/') ? raw.slice(1) : raw;
    if (!fs.existsSync(path.join(ROOT, target))) {
      fail(file, `Broken local reference: ${raw}`);
    }
  }
  const srcsetRegex = /\bsrcset=["']([^"']+)["']/gi;
  while ((match = srcsetRegex.exec(content)) !== null) {
    const candidates = match[1].split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean);
    for (const raw of candidates) {
      if (/^(?:https?:|data:|\/\/)/i.test(raw)) continue;
      const target = raw.startsWith('/') ? raw.slice(1) : raw;
      if (!fs.existsSync(path.join(ROOT, target))) {
        fail(file, `Broken srcset reference: ${raw}`);
      }
    }
  }

  // 5. Image alt / width / height checks
  const imgRegex = /<img\b[^>]*>/gi;
  while ((match = imgRegex.exec(content)) !== null) {
    const tag = match[0];
    if (!/\balt=["'][^"']*["']/i.test(tag)) {
      warn(file, `Image missing alt attribute: ${tag}`);
    }
    const hasStaticSrc = /\bsrc=["'](?!data:)[^"']+["']/i.test(tag);
    if (hasStaticSrc && (!/\bwidth=["']?\d+/i.test(tag) || !/\bheight=["']?\d+/i.test(tag))) {
      warn(file, `Image missing width/height attributes: ${tag.slice(0, 100)}`);
    }
  }
}

console.log(`Checked ${htmlFiles.length} HTML files: ${errors} error(s), ${warnings} warning(s).`);
if (errors > 0) process.exit(1);
