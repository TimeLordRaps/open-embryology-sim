# Streaming the reference comparison

Run `python -B adjacency_reference_test.py --atlas` to stream the two reference pairs directly from the [de Bakker and colleagues atlas catalog](http://3datlas.3dembryo.nl/). See anatomy_sources.md for citation, permissions and limitations. This opt-in operation reads the four fixed labels files for specimens 836 and 9226. It does not redistribute them, persist them to disk or change local browser imports. Four positional file arguments still select the offline path.

The catalog uses plain Hypertext Transfer Protocol. Transport authenticity remains unknown. Current files must match the previously recorded Secure Hash Algorithm 256-bit fingerprints before decoding. A redirect, partial response, timeout, size above 256 mebibytes per file or byte mismatch aborts the run. Each mebibyte contains 1,048,576 bytes. Each pair is buffered in memory for verification and random access decoding. Decoded volumes and working arrays require additional memory.

Run `python -B atlas_stream_test.py` for offline failure tests. The online comparison counts face-adjacent label pairs in two independent representations of each specimen. The expected shared-pair counts are 10 in both, 0 only in 836, 7 only in 9226 and 74 in neither. They do not establish developmental changes within an individual.
