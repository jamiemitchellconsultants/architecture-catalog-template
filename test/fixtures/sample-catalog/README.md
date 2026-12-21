# The SampleCatalog

This folder is the synthetic catalog the template publishes, for an invented organisation. Every
entry, domain and authority in it is invented, and it is not guidance about any real organisation.
Its sources are public documentation, cited as anyone may cite them.

`evidence/` holds the `ExtractRecord` of the invented group repository that one entry cites, with one
fact awaiting review and one `FactReview`, so the template's own pull requests show the review nudge.

`npm run seed` writes it into `catalog/`. In the template, `catalog/` must hold exactly what seeding
produces (`scripts/template.test.mjs`). To change the sample, change these files and run
`npm run seed`. A copy that has run `npm run init-catalog` keeps this folder, but `seed` refuses
there; see the template's own releases instead.
