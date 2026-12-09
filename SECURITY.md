# Security Policy

## Scope & Architecture

Nocturne Herbarium is a static, client-side WebGL application hosted on GitHub Pages:

- No user accounts, backend databases, cookies, third-party analytics, or external API calls are used.
- Shared bouquet links encode configuration inside the URL fragment (`#v=2&...`), so dedication notes are not sent to static HTTP servers in request paths or query logs.
- **Important privacy note:** URL-encoded shares are **not** encrypted; anyone possessing the full link can view its contents.
- All untrusted URL inputs, stored `localStorage` preferences, and user-provided dedication notes are parsed strictly with schema validation, numeric clamping, ASCII control-character stripping, length caps (`64` chars), and safe DOM `textContent` assignment (`innerHTML` is never used).

## Reporting a Vulnerability

If you discover a cross-site scripting vector, unsafe resource parsing issue, GPU crash trigger, or broken containment guard:

1. Avoid opening a public issue containing an active exploit payload.
2. Report the finding privately via GitHub Security Advisories at `https://github.com/Prajwal020/Flowers/security/advisories/new` (or contact the repository owner cleanly).
3. Include the affected file, reproduction URL/payload, and browser version.
