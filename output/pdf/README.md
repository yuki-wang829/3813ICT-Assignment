# Phase 2 review package

`Phase2-review-draft.pdf` is a review draft dated 21 September 2026, not proof of final submission.
It includes Phase2.md, API reference, test inventory, revised page-state storyboards, demo checklist,
implementation screenshots and raw Phase2.md appendix. Mermaid diagrams are explicitly shown in
source notation; GitHub renders the diagrams in the Markdown version.

Regenerate from the repository root with Python + ReportLab:

```sh
python3 scripts/build-review-pdf.py
```

The default font path targets this Mac. On another system set `PDF_FONT_DIR` to a directory
containing `Arial.ttf` and `Arial Bold.ttf`. Review the exported pages again after changing content.
The script's date and draft label are intentional: update them only after the corresponding review.
The supplied name/student number/workshop need confirmation before final submission. Remaining
checks are in Phase2.md and docs/Phase2-Demo-and-Submission.md. No Canvas upload is performed.
