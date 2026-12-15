# Shared landmark shift experiment

Open section_view.html#target and choose Shared landmark shift or Broadened guidance.
Run python -B section_bias_test.py offline. Regeneration with python -B section_bias.py
requires network access to the pinned volumes. Only aggregate results are retained.
The local stack in anatomy.html supports cyclic sections and zero-shift aligned or broadened guidance for matching labels in specimens 836 and 9226. See anatomy_sources.md for the discrete offset convention.

The selected axis is fixed per label by the two training grids. All retained evaluation
landmarks move together without clipping. This preserves the translation fit residual.
Apply the shift directly to the fitted translation. A second full fit agreed within
one trillionth of the axis length but moved one boundary by one plane for stomach
on 836 at minus one percent. The viewer reports both results there.

Broadened guidance averages eleven projected source profiles before choosing
four strata. The corrections are equally spaced from minus five through plus five
percent of the selected axis. These are hypothetical bounds. Across 30 pairs of
specimens and structures, mean absolute percentage error at plus five percent
fell from 49.43 to 47.16. Five individual errors rose. At minus five percent,
mean miss frequency rose from 9.605 to 9.646 percent. Seven offsets share the
same three specimens. Neither independent validation nor clinical utility follows.
