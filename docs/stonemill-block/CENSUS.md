# Stonemill block census — Valencia St, 16th → 17th

Ground truth: OpenStreetMap (pinned Overpass attic 2026-08-01, © OpenStreetMap
contributors, ODbL-1.0) and DataSF (public domain), via `scripts/census/fetch.mjs`.
No photos were available in this authoring pass, so rows marked `inferred` follow
SFMTA/SF Better Streets standard placement instead of a photo survey; rows marked
`osm`/`datasf` are exact mapped positions. Street trees are placed by the bake from
DataSF and are deliberately not duplicated here.

Block frame: 16th St corner (-230.5, 1585.0) to 17th St
corner (-216.8, 1765.3), 181 m. Local ENU
metres, origin SF City Hall.

| feature       | count | provenance         | placement                           |
| ------------- | ----- | ------------------ | ----------------------------------- |
| sf-trash-can  | 6     | inferred           | corners + mid-block, furniture line |
| bike-rack     | 5     | 3 osm + 2 inferred | mapped nodes + Stonemill frontage   |
| city-bike     | 5     | inferred           | one locked per rack (jackable)      |
| street-lamp   | 6     | inferred           | staggered, 28 m pitch               |
| parking-meter | 33    | inferred           | both parking lanes, 8 m pitch       |
| fire-hydrant  | 2     | inferred           | diagonal corners                    |
| newspaper-box | 3     | inferred           | 16th St cluster                     |
| utility-box   | 2     | inferred           | back of sidewalk at corners         |
| parklet       | 2     | inferred           | east-side parking lane              |
| crosswalk-bar | 16    | inferred           | continental, both crossings         |
| centre-dash   | 27    | inferred           | 6 m pitch                           |
| bike-lane     | 2     | inferred           | curbside, both directions           |
| street-tree   | 37    | datasf (baked)     | exact inventory positions           |

## Businesses on the block (33, from OSM)

- 16th Street & Valencia Street (? — osm:node/4427293489) at (-211.6, 1584.57)
- West of Pecos (? — osm:node/6496135010) at (-235.2, 1704.16)
- Blondies Bar (? — osm:node/13816468428) at (-236.57, 1674.19)
- Panchitas (3091 — osm:node/10555829847) at (-205.46, 1607.89)
- Manny's (3092 — osm:node/9790719931) at (-212.83, 1580.7)
- K&H Liquors (501 — osm:node/10555829848) at (-214.25, 1608.1)
- ACE Cash Express (502 — osm:node/2338837668) at (-242.42, 1610.94)
- Sunflower (506 — osm:node/4322169615) at (-241.74, 1615)
- Himalayan Hub (508 — osm:node/9719734494) at (-240.99, 1619.66)
- Panchita's Pupuseria To-Go (509 — osm:node/2337474422) at (-213, 1620.22)
- Cyclops Tattoo (513 — osm:node/13841164650) at (-210.51, 1626.35)
- Taqueria La Cumbre (515 — osm:node/4818955821) at (-212.7, 1634.57)
- Muddy Waters (521 — osm:node/418513660) at (-209.81, 1642.65)
- Limón (524 — osm:node/13816468430) at (-238.7, 1648.91)
- Curry Hyuga (525 — osm:node/13480221713) at (-210.31, 1647.69)
- Casanova Lounge (527 — osm:node/13030734579) at (-209.58, 1655.35)
- Raw Sugar Factory (530 — osm:node/2026996083) at (-237.28, 1655.39)
- Yummy Pizza (535 — osm:node/13841164652) at (-210.25, 1661.37)
- Kiku Sushi & Vegetarian (538 — osm:node/13816468429) at (-237.06, 1667.94)
- Sextant Coffee Roasters (539 — osm:node/11916519969) at (-209.86, 1666.07)
- Therapy Stores (541 — osm:node/1424879520) at (-207.55, 1679.66)
- After Life Collective (541 — osm:node/4533347391) at (-209.18, 1672.65)
- Puerto Allegre (546 — osm:node/497304213) at (-236.21, 1681.11)
- Apna Chulha (550 — osm:node/12761648701) at (-234.61, 1693.63)
- Curtis Hotel (553;555;557;559;561;563 — osm:way/260359369) at (-197.48, 1696.15)
- Barberio (557 — osm:node/6780339985) at (-206.85, 1692.14)
- Stonemill Matcha (561 — osm:node/13841164655) at (-206.21, 1701.19)
- Self Edge (569 — osm:node/10713155097) at (-205.3, 1714.17)
- De Angelis (573 — osm:node/13841164656) at (-204.96, 1721.31)
- Thanh Tam II (577 — osm:node/2198198539) at (-203.43, 1729.52)
- Jake’s Steaks (581 — osm:node/12461978654) at (-203.69, 1735.86)
- Bao (590 — osm:node/13062606921) at (-231.79, 1751.99)
- El Toro (598 — osm:node/418514113) at (-229.92, 1760.72)
