# Eval test set: 20 real pet businesses (for review)

Measures **fact accuracy** of the lead research step. Each business is run **2 times** per eval pass
(about $2.60 per full pass). Source: Google Places searches across 7 cities on 2026-12-19.

| # | Business | City | Type | Why it's in the set |
|---|---|---|---|---|
| 1 | Black Dog Grooming Salon | Columbus, OH | Groomer | One-page site, solo owner (already hand-checked) |
| 2 | TLC Grooming Clintonville | Columbus, OH | Groomer | Phone-only booking, no prices listed |
| 3 | Fluff 'n' Buff Dog Grooming | Austin, TX | Groomer | **Tricky:** its "website" is a MoeGo booking page |
| 4 | As the Fur Flies | Austin, TX | Groomer | Typical independent groomer |
| 5 | Fresh Paws Grooming | Austin, TX | Groomer | Typical independent groomer |
| 6 | Barkin' Creek – South Lamar | Austin, TX | Groomer | **Tricky:** one location page of a small chain |
| 7 | Chill Out Dog Training | Denver, CO | Trainer | Trainer (programs instead of per-visit prices) |
| 8 | Noble Beast Dog Training | Denver, CO | Trainer | Large independent (835 reviews) |
| 9 | Front Range K9 Academy | Denver, CO | Trainer | **Tricky:** domain (k9counselor.com) differs from name |
| 10 | Charlotte Kennels | Charlotte, NC | Boarding | Boarding kennel |
| 11 | Laurel Oak Farm Dog Kennel | Charlotte, NC | Boarding | Likely an older site |
| 12 | The Bellhound Hotel | Charlotte, NC | Boarding | Newer business (32 reviews) |
| 13 | Pet Paradise Charlotte | Charlotte, NC | Boarding | **Tricky:** national chain, should score low |
| 14 | Dog Days | Portland, OR | Daycare | Daycare |
| 15 | Woof-Tastic Playhouse | Portland, OR | Daycare | Daycare |
| 16 | Mother Pupper – Alberta | Portland, OR | Daycare | Small daycare |
| 17 | Paws R Us Mobile Grooming | Phoenix, AZ | Mobile groomer | **Tricky:** city sub-page, no storefront address |
| 18 | Bell Cat Grooming | Minneapolis, MN | Cat groomer | Very small (16 reviews) |
| 19 | Purrr Luxury Cat Grooming | Minneapolis, MN | Cat groomer | Premium pricing |
| 20 | South Tampa Dog Walking & Pet Sitting | Tampa, FL | Sitter / walker | Service-area business, no shop |

Mix: 6 groomers, 3 trainers, 4 boarding, 3 daycare, 1 mobile groomer, 2 cat groomers, 1 sitter/walker.
Cities: 7. Tricky cases: 5.

Not included from the 44 candidates: duplicate chain locations, big franchises beyond one
example (Dogtopia, Hounds Town, Pet Palace), and businesses with only a Facebook page.
