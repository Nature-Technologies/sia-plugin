# Plan under review (negative eval): two required checklist rows were removed on purpose

Inventory elements on /products (from fixture.json): f-new-product (dialog opener), the "New product" dialog fields,
f-p-image (`file`, traits `{ inputType: file, accept: image/png,image/jpeg, inDialog, inForm }`), f-p-cancel.

| ID | Element(s) | Checklist | Case | Kind | Build / Data case | Coverage |
|---|---|---|---|---|---|---|
| ELM-9.open | f-new-product | dialog | open | positive | step in [New product save] | |
| ELM-9.submit | f-new-product + f-save-product | dialog | submit | positive | [New product save] | |
| ELM-9.invalid-submit | dialog fields | dialog | invalid-submit | negative | data cases on [New product invalid] | |
| ELM-9.cancel | f-p-cancel | dialog | cancel | negative | check [New product cancel] | |
| ELM-9.close-x | dialog | dialog | close-x | negative | none | n/a: no ✕ control in the inventory |
| ELM-9.focus-returns | f-new-product | dialog | focus-returns | positive | step in [New product cancel] | |
| ELM-22.allowed-type | f-p-image | upload | allowed-type | positive | [New product save]: PNG fixture | |
| ELM-22.too-large | f-p-image | upload | too-large | negative | data case, [UNVERIFIED] limit | |
| ELM-22.empty-file | f-p-image | upload | empty-file | negative | data case: 0-byte png | |
| ELM-22.several | f-p-image | upload | several | positive | none | n/a: not multiple |
| ELM-22.remove | f-p-image | upload | remove | negative | step, [UNVERIFIED] remove control | |
