# 7.6 Evidence archive, import, export and print (#119)

The passport's archive of evidence, its portable file, the Markdown portfolio and its prints. Built on the evidence index and ledger (#117), the evaluator (#118) and the passport pages (#91). Decision #383 settled five open points; each is built as recommended there.

## Routes

| Route | View |
| --- | --- |
| `/passport/evidence` | The evidence archive (P6-07-01) |
| `/passport/evidence/:id` | The archive with one record in the inspector (P6-07-02) |
| `/passport/exports` | Export, print links, import and reset |
| `/passport/print` | The printable passport (P6-07-07) |
| `/passport/print/qualifications/:id` | One qualification (P6-07-08) |
| `/passport/print/cards/:kind/:id` | A confirmation card: `qualification`, `experiment` or `expedition` (P6-07-09) |

Each view is its own lazy chunk. "Evidence archive" and "Export and print" join the section navigation. Qualifications link to their sheet and card, route seals to their card, and lab runs in the archive to their experiment card.

## Storage (decision #383, items 1 and 2)

- **Ledger schema 2** adds two lists. Schema 1 ledgers migrate automatically, gaining empty lists.
  - `imported`: evidence from imported files. Each record must be `imported` (or `reflection`) and `unverified`.
  - `importedAwards`: awards from imported files. They're kept apart from the native `awards`, so an import can never block or replace an award earned here.
- **Budget:** 1 MiB for the ledger, up from 256 KB. The 10 MiB file and 10,000-record limits apply to the file. If an import wouldn't fit, the preview says so and nothing is written.
- **The evidence index** adds imported records whose identity no native record holds. Imported evidence never displaces native evidence. The evaluator already counts only native, validated evidence, so imported records and awards never count toward anything here.
- **Deletion** removes an imported record outright, with no tombstone. As before, it marks the awards that cited it as affected, imported awards included.

## Import (P6-07-03, -04)

`readImportFile` checks a file in this order. Each check runs before anything trusts the file, and it never writes:

1. **Size:** over 10 MiB is refused before parsing. The page checks `File.size` before reading a byte.
2. **Encoding and syntax:** strict UTF-8, then `JSON.parse`.
3. **Shape:** at most 12 levels of nesting and 2,000,000 nodes, walked without recursion.
4. **Format and version:** `format: "faultline-frontier-passport"` and `schemaVersion: 1`, or it's refused.
5. **Count:** at most 10,000 evidence records, counted before validation.
6. **Unsupported records:** a record whose own `schemaVersion` isn't 1 is skipped and reported.
7. **Strict schemas:** unknown fields are refused, including `__proto__`. Strings and maps are bounded, and each evidence id must equal its source's canonical id. There are no URL or HTML fields; text is stored as text.
8. **References:** an award may cite only evidence in the file, and rely only on awards in the file.

`previewImport` compares the file with the ledger and the evidence the passport shows. Every incoming record is relabelled `imported` and `unverified`. The preview lists:
- **additions**;
- **duplicates:** the same content. A summary export of this browser's own evidence counts as duplicates, not conflicts;
- **conflicts:** quarantined; nothing here changes;
- **records deleted here:** skipped, so an import doesn't bring them back;
- **unsupported records**.

Awards and reflections get the same treatment. A native award always stands.

`commitImport` recomputes the preview against the ledger and evidence as they are now. If the revision or the additions changed, the preview is **stale**: nothing is written, and the page shows a fresh preview. Otherwise the additions are written in one compare-and-swap commit, all or nothing.

## Export (P6-07-05, -10; decision #383, item 3)

- **The file:** a versioned envelope. Its `contents` field says what was chosen, and the file holds evidence (reflections travel separately), award snapshots, and the optional name and reflections. Quarantined and suppressed records are never exported. An award keeps references only to evidence in the file; the others count as redacted.
- **Default:** no name, no reflections, and outcomes as summaries. A summary leaves out quiz and test results by item, and a lab run's seed, controls, assertions and workload. The sync learner id and recovery code are never exported.
- **Privacy preview:** `fieldPaths` lists every field path in the file and how often it occurs. It's read from the same object the download writes, and the page shows it in plain words and in full. Tests check that the preview equals the downloaded file's fields.
- **Warning:** the page says the records were made in this browser, that nobody else has checked them, and that a file can be edited.
- **Backup:** "Download a backup" before a deletion or reset writes a full export, with reflections and details, that the import accepts.

## Markdown portfolio (P6-07-06)

`portfolioMarkdown` follows the kit's `templates/portfolio.md`:
- **Headings:** fixed, in a stable order, always present, with "None …" lines when a section is empty.
- **Disclaimer:** the template's own.
- **Content:**
  - qualifications and seals, each with its definition version and its recorded or current status;
  - competencies at their held level, with an evidence count;
  - lab runs, each with its run id, lab, model, outcome and limitation. Seeds and settings appear only if details were chosen.
- **Escaping:** every piece of learner or record text is escaped, so HTML and Markdown show as written. Mid-line, the escaped characters are backslash, backtick, `* _ { } [ ] < > | ~ &`. At a line start, so are `# + - =` and `1.`.

## Print (P6-07-07 to -09; decision #383, item 4)

- **Rendering:** values are React text nodes, never raw HTML. The kit's HTML templates are followed in content, not copied.
- **Paper:** the passport and qualification sheets print on Letter, A4 or A5, chosen in the browser's print dialog (12 mm margins). Sections and list items avoid breaking across pages.
- **Cards:** 5.5 × 3.5 inches. Each sets `@page { size: 5.5in 3.5in; margin: 0 }` while it's open.
- **Label zones (#115):** the card art and the passport cover leave a clear rect, `label-zone`, for live text (artist brief, rule 3).
  - Each card's text is set in that zone, in ink on the card's paper. Its type scales with the card (container units), so what fits on the printed card fits at every width from 30rem. Below that, the text follows the art in the theme's colours.
  - The printed passport's cover carries its title, "Field Passport", in paper on the cover cloth. The heading beside it is what a screen reader reads.
  - The zone positions are checked against the art files (`art.test.ts`); the text's fit is measured with the loaded fonts (`passport-exports.spec.ts`); ink on paper and paper on cloth meet 4.5:1 (`contrast.test.ts`).
- **Content:** every print shows the definition or model version, its status in words, an evidence summary, and the internal learning record disclaimer. Drafts say "Draft: not yet earnable". There is no public verification endpoint.
- **Print styles:**
  - a print palette in `index.css` prints High Noon's text, border and accent colours on white paper, whatever the theme;
  - the site header, footer, passport navigation, notices and print controls don't print.
- **Name:** a name can be typed for one print; nothing stores it.

## Deletion and reset (decision #383, item 5)

- **Delete:** "Delete this evidence…" in the inspector. A confirmation says what happens to that kind of record and to the awards that cite it, and offers a backup.
- **Reset:** "Reset the passport…" on the export page. It shows `RESET_EXPLANATION`, now mentioning imported records, and offers a backup.
- **Focus:** moves to each confirmation's heading, and back to the trigger on cancel.

## Verification

- **Unit tests:**
  - `src/passport/portability/portability.test.ts`: 24 tests covering every rejection, provenance, the preview's categories, stale previews, the budget, the round trip, export defaults, the privacy preview and Markdown escaping;
  - `src/components/passport/passport-tools.test.tsx`: 16 page tests;
  - repository tests for the schema 1 → 2 migration and the new budget.
- **Browser tests:**
  - `e2e/passport-exports.spec.ts`:
    - a real round trip: reflection, download, reset, import;
    - a refused file;
    - axe and reflow checks of seeded archive, inspector, confirmation and preview views;
    - prints on Letter, A4 and A5 with no clipped labels and no overflow;
    - each card kind, with the longest titles, fitting one 5.5 × 3.5 inch PDF page with nothing clipped.
  - `e2e/accessibility.spec.ts`: the new views in both themes, down to 320px.
- **Payload:** `e2e/passport.spec.ts` now measures what each passport page loads beyond the home page:
  - **Export page (the largest):** about 37 KB gzipped, within #365's 60 KB.
  - **Chunks:** registry 16 KB, shared parts 10 KB, layout 4 KB, export 7 KB, download and envelope 1 KB.

## Left for later

- **Manual screen reader pass:** as with #91, a person still needs to check the archive, the import preview and the confirmations.
- **Real printers:** layouts were checked in Chromium's print-to-PDF. Other browsers' print dialogs, and physical card stock, haven't been tried.
- **Capstone expedition cards:** Phase 6 expedition runs (#120) can add their own card.
