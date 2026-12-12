# Third-party code in the browser tools

Everything here is copied onto our own site and loaded from it, only by the tools that need it and only when needed (Browser Tool Spec B-5 to B-7).
A test (`tests/vendor.test.mjs`) fails if a file here changes without this list changing, if a licence is missing, or if the code could use the network.

| Code | Version | Licence | Source | Size | SHA-256 of the file we serve |
|---|---|---|---|---|---|
| pdf-lib (`pdf-lib/pdf-lib.esm.min.js`) | 1.17.1 | MIT (`pdf-lib/LICENSE.md`) | https://github.com/Hopding/pdf-lib | 523,373 bytes | `a4eb247afbb2d445e4b0e2ed1e4bee9dd8c7f3a26f5965b9e11afb615d4c53f5` |

**Used by:** merge, split, rotate, organise pages, page numbers, stamp, crop and edit details of PDFs.

**Bundled inside pdf-lib's file** (they come with it; we did not add them): `pako` (a zlib port, MIT and zlib licences) for compression, and helper code from Microsoft's `tslib` (Apache-2.0 notice kept in the file's first lines).

**What we changed:** nothing, except removing the last line of the file, a comment that points to a source map, so that no page ever asks for a file we do not serve.

**How to update:** download the new version into an empty folder, read its licence, copy the file in, update this table (version, size, hash) and run the tests.
