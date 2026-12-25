# Shared landmark shift experiment

> **Values not included.** ⟨n⟩ marks a number computed from sources whose redistribution licence is not cleared (the de Bakker et al. 2016 atlas files, the de Bakker thesis supplement or the CHN fetal brain atlas; [grounding_sources.md](docs/grounding_sources.md), section 15). Methods, caveats and validation labels are unchanged. A paragraph or table with ⟨n⟩ is followed by a line naming the commands that reproduce its values on your own computer, after `python -B build_local_data.py` builds the local data ([obtaining_data.md](docs/obtaining_data.md)); the values are what those commands print or what the page panel described shows. These commands were not re-run when the values were taken out (UNKNOWN whether every command prints every value). Releases up to v0.2.1 and their history contained the original text; this repository starts again at v0.3.0 without them.

Open section_view.html#target and choose Shared landmark shift or Broadened guidance.
Run python -B section_bias_test.py offline. Regeneration with python -B section_bias.py
requires network access to the pinned volumes. Only aggregate results are retained.
The local stack in anatomy.html supports cyclic sections and zero-shift aligned or broadened guidance for matching labels in specimens 836 and 9226. See anatomy_sources.md for the discrete offset convention.

The selected axis is fixed per label by the two training grids. All retained evaluation
landmarks move together without clipping. This preserves the translation fit residual.
Apply the shift directly to the fitted translation. A second full fit agreed within
one trillionth of the axis length but moved one boundary by ⟨n⟩ plane for stomach
on 836 at minus one percent. The viewer reports both results there.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B tests/section_bias_test.py`.*

Broadened guidance averages eleven projected source profiles before choosing
four strata. The corrections are equally spaced from minus five through plus five
percent of the selected axis. These are hypothetical bounds. Across ⟨n⟩ pairs of
specimens and structures, mean absolute percentage error at plus five percent
fell from ⟨n⟩ to ⟨n⟩. ⟨n⟩ individual errors rose. At minus five percent,
mean miss frequency rose from ⟨n⟩ to ⟨n⟩ percent. Seven offsets share the
same three specimens. Neither independent validation nor clinical utility follows.
*⟨n⟩: computed from the de Bakker et al. 2016 atlas files; not included (licence not cleared). To reproduce: `python -B build_local_data.py`, then `python -B src/section_bias.py` (network) and `python -B tests/section_bias_test.py`; the page section_view.html#target shows them from `data/derived/section_bias.js`.*
