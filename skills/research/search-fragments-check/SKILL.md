---
name: search-fragments-check
description: "Check LLM Wiki pages with Search Fragments before saving: Found, Leads, Contradicted, or Not reachable, with web sources."
version: 0.1.0
author: Search Fragments
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [wiki, knowledge-base, research, notes, markdown, obsidian]
    category: research
    related_skills: [llm-wiki, obsidian]
---

# Search Fragments check for LLM Wiki pages

Cross-check answers and research in one place: fact-check a document, an AI or agent answer, or a half-memory against every source, with sources.

Use this skill with Hermes Agent `official/research/llm-wiki` and with Karpathy LLM Wiki vaults. Before a wiki page is saved or updated, run the check so each claim and citation comes back **Found**, **Leads**, **Contradicted**, or **Not reachable**, with original web source URLs.

## When this skill activates

Use this skill when:

- You are about to save or update a wiki page (entity, concept, comparison, query, or other Layer 2 page)
- An ingest, query-file, or lint pass would write Markdown into the wiki
- The user asks to check a wiki page, a vault note, or an AI-kept research note before filing it
- A Karpathy LLM Wiki vault (`AGENTS.md` / `CLAUDE.md`) is maintaining interlinked Markdown pages

Skip files under `raw/`. Those sources stay as captured. Check the wiki pages that summarize them.

## Before saving or updating a wiki page

1. Write the page content first in memory or to the target path. Keep the original claim text. Keep original web source URLs (`https://…`) on the page, next to any local `raw/` path.
2. Run the check **before** treating the save as finished:

```bash
node scripts/check-note.mjs <note-path> --write
```

`--write` inserts or updates the verdict block in the Markdown file. Use `--json` when you need the mapped points as JSON. Use `-` to read the note from stdin and print the result to stdout.

The script lives next to this `SKILL.md` at `scripts/check-note.mjs`. Node 18+ is enough. There are no npm dependencies.

3. Read the `## Checked by Search Fragments` block. Act on the verdicts:
   - **Found**: keep the claim and the cited web URL
   - **Leads**: keep the claim, keep the leads, and mark what still needs a source
   - **Contradicted**: revise the claim to match the sources, or record the contradiction on the page
   - **Not reachable**: keep the claim on the page and mark it Not reachable
   - **Not checked**: leave the point visible and note that this scan did not finish it

4. Save the page with the verdict block still wrapped in:

```
<!-- search-fragments:start -->
…
<!-- search-fragments:end -->
```

A later `--write` replaces that block in place.

## Keep unsourced points on the page

Mark anything unsourced as **Not reachable** rather than dropping it from the note.

Not reachable means this search reached nothing to continue from, not that it does not exist.

A local `raw/` path is a vault pointer. The verdict block lists original web source URLs (`https://…` or `http://…`) so a reader can open the page that was checked.

## Verdict block

The script writes this Obsidian-style block:

```markdown
<!-- search-fragments:start -->
## Checked by Search Fragments

`entities/ulrich-1984.md` · 2026-12-28

Found 1 · Leads 0 · Contradicted 0 · Not reachable 1

- **Found** #search-fragments #found
  Ulrich (1984) published "View through a window may influence recovery from surgery" in Science.
  - [Science](<https://www.science.org/doi/10.1126/science.6143402>) (science.org)

- **Not reachable** #search-fragments #not-reachable
  A half-remembered follow-up study on the same ward.

Not reachable means this search reached nothing to continue from, not that it does not exist.

Checked with [Search Fragments](https://searchfragments.com).
<!-- search-fragments:end -->
```

Tags: `#search-fragments #found`, `#search-fragments #leads`, `#search-fragments #contradicted`, `#search-fragments #not-reachable`, `#search-fragments #not-checked`.

## Limits and keys

- Endpoint: `https://searchfragments.com/api/mcp` (override with `SEARCH_FRAGMENTS_URL`)
- Optional key: `SEARCH_FRAGMENTS_API_KEY` sent as `Authorization: Bearer …`
- Notes over 100,000 characters: the script prints a clear notice and leaves the page unchanged
- Daily free limit or HTTP 429: the script prints `Search Fragments daily free limit reached; set SEARCH_FRAGMENTS_API_KEY or re-run tomorrow` and exits 0
- Test runs: `--run-tag <tag>` sends `run_tag` and `x-sf-exclude-graph: 1`

## Hermes Agent and Karpathy vaults

Hermes Agent: keep this skill beside `official/research/llm-wiki`. After ingest writes or updates Layer 2 pages, run the check on each page that changed, then finish the log entry.

Karpathy LLM Wiki vaults: add a line to `AGENTS.md` or `CLAUDE.md` that wiki pages are checked with `scripts/check-note.mjs` before they are saved. Obsidian then shows the verdict block and tags on the page.

## Privacy

Note text is sent to `searchfragments.com` for checking; document text is not stored in the logs.
