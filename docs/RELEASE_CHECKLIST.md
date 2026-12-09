# Nocturne Herbarium v3.0 — Release Checklist

Final manual and GitHub CLI release steps required from the repository owner (`Prajwal020`) because GitHub repository metadata (**About**, **Website URL**, **Topics**, and **Pages settings**) cannot be configured from git pushes alone.

> [!NOTE]
> The items marked `[ ]` below apply to GitHub Web UI / `gh` CLI metadata and have **not** been set automatically by CI or git commits.

---

## 1. Repository Metadata (GitHub About & Topics)

Apply these exact fields in **Settings / About (gear icon)** on `https://github.com/Prajwal020/Flowers`, or via GitHub CLI (`gh`):

- **Description:**
  `Interactive procedural WebGL botanical museum & digital gifting gallery — 17 mathematical flower species with prefix LOD, demand scheduling, and offline gift cards.`
- **Website URL:**
  `https://prajwal020.github.io/Flowers/`
- **Topics (`11`):**
  `webgl`, `glsl`, `generative-art`, `procedural-generation`, `creative-coding`, `computational-art`, `computer-graphics`, `botanical-art`, `digital-gifting`, `javascript`, `interactive-art`

### Exact GitHub CLI (`gh`) Commands

Run these commands once authenticated (`gh auth status`):

```bash
gh repo edit Prajwal020/Flowers `
  --description "Interactive procedural WebGL botanical museum & digital gifting gallery — 17 mathematical flower species with prefix LOD, demand scheduling, and offline gift cards." `
  --homepage "https://prajwal020.github.io/Flowers/" `
  --add-topic webgl `
  --add-topic glsl `
  --add-topic generative-art `
  --add-topic procedural-generation `
  --add-topic creative-coding `
  --add-topic computational-art `
  --add-topic computer-graphics `
  --add-topic botanical-art `
  --add-topic digital-gifting `
  --add-topic javascript `
  --add-topic interactive-art
```

*(POSIX bash backslash version for macOS/Linux:* `\` *instead of PowerShell backtick `` ` ``.)*

```bash
gh repo edit Prajwal020/Flowers \
  --description "Interactive procedural WebGL botanical museum & digital gifting gallery — 17 mathematical flower species with prefix LOD, demand scheduling, and offline gift cards." \
  --homepage "https://prajwal020.github.io/Flowers/" \
  --add-topic webgl --add-topic glsl --add-topic generative-art \
  --add-topic procedural-generation --add-topic creative-coding \
  --add-topic computational-art --add-topic computer-graphics \
  --add-topic botanical-art --add-topic digital-gifting \
  --add-topic javascript --add-topic interactive-art
```

---

## 2. Release Tags & Branch Hygiene

Baseline tag creation/push commands (`896132a` = unmodified `v2.0` baseline commit):

```bash
git tag -f v2.0-baseline 896132a
git push origin v2.0-baseline
```

*(Verify status after final v3.0 release commit:)*

```bash
git tag -f v3.0.0 main
git push origin v3.0.0
```

---

## 3. GitHub Pages & Final Owner Verification

- [ ] Confirm GitHub Pages (`Settings -> Pages`) deploys cleanly from `main` / `/` (root).
- [ ] Run `gh repo edit ...` above and confirm description, website URL (`https://prajwal020.github.io/Flowers/`), and all 11 topics appear on the repository landing card.
- [ ] Confirm `v2.0-baseline` tag (`896132a`) and `v3.0.0` release tag are visible under `https://github.com/Prajwal020/Flowers/tags`.
- [ ] Paste real smartphone/desktop diagnostics from `HUD Perf -> Copy device report` (see [`docs/MOBILE_CHECKLIST.md`](MOBILE_CHECKLIST.md)) if verifying hardware GPUs post-deploy.
