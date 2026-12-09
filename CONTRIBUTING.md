# Contributing to Nocturne Herbarium

Thank you for helping grow **Nocturne Herbarium**. Every contribution should preserve the dark, quiet botanical aesthetic, deterministic mathematical beauty, and zero-runtime-dependency static architecture.

## Local Development

Because native ES modules (`<script type="module">`) cannot load across `file://` origins cleanly, serve the repository over HTTP:

```bash
npm run dev
# Opens http://127.0.0.1:4173/
```

## Automated Checks & Testing

Before opening a pull request, run:

```bash
npm run check       # Syntax, local link integrity, and zero-innerHTML verification
npm run test:unit   # Node.js ES module unit tests across math, geometry, bloom, storage & perf
npm run test:e2e    # Playwright headless browser WebGL, sharing, responsive & a11y suite
```

## Guidelines

1. **Preserve Existing Species:** Keep all 17 existing botanical species, their deterministic seeds, and distinct mathematical constructions intact.
2. **Avoid Unsafe DOM Injection:** Never construct HTML strings or write untrusted inputs into `innerHTML`. Use `document.createElement` + `textContent`.
3. **Bounds & Resource Cleanup:** Clamp user-configurable counts/parameters safely and ensure WebGL buffers, shader programs, listeners, and Web Audio contexts dispose cleanly on navigation (`pagehide`).
4. **Static Compatibility:** Keep production runtime dependency-free (`devDependencies` are only for automated Playwright testing).
