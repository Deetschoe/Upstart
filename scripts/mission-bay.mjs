#!/usr/bin/env node
/**
 * Writes the buildings of Mission Bay and the new half of the Dogpatch, and those the model left
 * out along the Embarcadero.
 *
 * The model of San Francisco was drawn when most of Mission Bay was still railway yards, and what
 * stands in it is a few boxes with the sash windows and awnings of North Beach. Whoever drew it also
 * left out every house that the map has as a relation, which is each one with a yard in it: Hills
 * Plaza was an empty lot. Here is what is there now: the outlines from OpenStreetMap, and a table by hand that says how many floors each has, what
 * it is clad in and what is at street level, which no map says.
 *
 * Writes `content/osm/mission-bay.txt`, which is committed, so that `optimise-sf.mjs` needs no
 * network. `world/quarter.ts` reads it, and says what the lines mean.
 *
 *   node scripts/mission-bay.mjs [answer.json ...]   answers already on disk, or a new one
 *
 * Map data (c) OpenStreetMap contributors, ODbL.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUTPUT = join(ROOT, 'content/osm/mission-bay.txt');
const SERVER = 'https://overpass-api.de/api/interpreter';

/**
 * `id | name | address | look floors paint ground variant [h height]`, and then what stands on top
 * of it: `/ id look floors paint variant`. The base goes up over the whole outline, and the parts
 * from its roof. An id is a way or a relation of the map, or `s` and the middle of a house that only
 * the city's survey has.
 *
 * Looks: R ribbon windows, G glass wall, T stone, brick or tile panels, H homes, O open garage,
 * B brick hall, S iron shed, whose variant 2 is a shed on a pier. Ground: l lobby, s shops, g blank, h homes, n nothing of its own.
 */
const TABLE = `
# UCSF
w84805700 | Gladstone Institutes | 1650 Owens Street | T 6 d8c3a0 l 2
w84805709 | | 1500 Owens Street | R 6 d9d4c7 l 0
w251511538 | Mission Bay Medical Offices | 1600 Owens Street | G 3 c9d3d6 l 1 / w678909623 T 6 e4dfd2 2 / w678909622 G 2 b9c8cf 0
w27955297 | | 1700 Owens Street | R 5 cfd3d2 l 2
w574616994 | | 1800 Owens Street | G 5 31505a l 1 / w574616994~5 G 7 2b4a57 0
w579720318 | | 1830 Owens Street | G 1 dfe3e2 l 0
w142843006 | Owens Street Garage | 1825 Owens Street | O 8 d5d3cb g 0
w46263441 | | 1670 Owens Street | O 5 d2cfc6 g 1
w82486636 | Community Center Garage | 1625 Owens Street | O 8 b4583a g 2
w84812339 | UCSF Community Center | 1675 Owens Street | T 5 b3482f l 1
w1540828346 | Mission Bay School | 1415 Owens Street | R 4 e8e2d2 l 1
r13928582 | Child Care | 727 Nelson Rising Lane | T 2 e0b45a l 1
w84808582 | Rock Hall | 1550 4th Street | T 5 b9694a l 2
w135103710 | Byers Hall | 1700 4th Street | R 5 e2d8c2 l 0
w135103715 | Sandler Neurosciences Center | 675 Nelson Rising Lane | T 5 cdb99a l 1
w135103725 | Genentech Hall | 600 16th Street | R 5 e6ddc9 l 1
w135103722 | Hearst Tower | 1560 3rd Street | H 15 e4ddcf l 3
w84808588 | Mission Bay Housing North | 525 Nelson Rising Lane | H 9 d7a15c s 1
w255649621 | Mission Bay Housing | 525 Nelson Rising Lane | H 6 e6e0d1 h 1
w255649622 | Mission Bay Housing West | 1505 4th Street | H 8 b7664a s 1
w255652151 | Mission Hall | 550 16th Street | R 7 dcdad3 l 2
w135103721 | Smith Cardiovascular Research | 555 Mission Bay Boulevard South | T 5 a8744e l 2
w142845120 | Diller Cancer Research | 1450 3rd Street | R 5 e7e4da l 2
w976652370 | Weill Neurosciences | 1651 4th Street | G 6 e9e9e4 l 2
r12225975 | Children's Hospital | 1975 4th Street | T 6 ecebe5 l 3
w1252742107 | Bayfront Medical Building | 520 Illinois Street | R 6 dfe2e1 l 0
w1252742106 | | 560 Illinois Street | O 7 cfd2d0 s 1
w274542537 | Grand Medical Building | 777 Mariposa Street | T 5 d9cfb9 l 1
w1243657270 | Pritzker Psychiatry | 675 18th Street | R 5 ece8de l 1
w27369503 | Third Street Garage | 1650 3rd Street | O 8 d9d6cd s 0
# The offices and labs along 3rd Street and the Bay
w1047709621 | Uber | 1455 3rd Street | G 11 dfe6e8 l 0 h53.5
w1047709622 | Uber | 1515 3rd Street | G 7 dfe6e8 l 0 h31.5
w1410182008 | Uber | 1655 3rd Street | G 2 eef0ee s 2 / w760209334 G 9 f2f3f1 2 / w723344417 G 3 f2f3f1 2
w1410183655 | Uber | 1725 3rd Street | G 3 eef0ee s 2 / w760209321 G 8 f2f3f1 2
w84812340 | | 1375 3rd Street | R 6 d6cbb6 l 1
w28844040 | | 500 Terry A Francois Boulevard | R 6 d3d9da l 0
w27955360 | | 550 Terry A Francois Boulevard | R 6 cdb691 l 1
w84808580 | 450 South Street Garage | 450 South Street | O 7 d4d2ca g 1
w84821715 | | 499 Illinois Street | R 6 b8674a l 1
w84821722 | | 409 Illinois Street | R 6 d8dad6 l 0
w899281899 | | 1800 3rd Street | R 3 e5e2d8 l 2 / w760209309 G 8 cad7db 1 / w760209311 R 3 e5e2d8 2
# The homes between the creek and the hospital
w142845124 | Madrone | 420 Mission Bay Boulevard North | H 3 d8cfbf h 2 / w1131831841 H 3 e6e2d8 0 / w678912139 H 6 d8cfbf 2 / w678912161 H 13 cfd6d8 2 / w1131831820 H 13 cfd6d8 2 / w678912163 H 4 b9a78c 1
w1258086102 | Radiance | 325 China Basin Street | H 4 e8e3d6 h 2 / w678912156 H 4 cfd6d8 2
w1255153248 | | 400 China Basin Street | H 6 e9e6dd s 1
w1255153247 | | 410 China Basin Street | H 6 c4b49a s 1
w215527391 | Public Safety Building | 1245 3rd Street | T 6 e4e1d8 l 3
w286098244 | Old Fire Station 30 | 1275 3rd Street | B 2 a9553c n 0
w135103716 | Strata | 555 Mission Rock Street | H 8 c96f43 s 1
w189142019 | Edwin M. Lee Apartments | 1150 3rd Street | H 5 e2c04f s 1
w255652150 | Venue | 1155 4th Street | H 6 e98a3a s 1
w1208613094 | Channel Mission Bay | 1101 4th Street | H 2 8f938f s 0 / w255652149 H 5 c9cbc6 1
w563104192 | One Mission Bay | 1000 3rd Street | H 2 cfd2cf s 0 / w1311375931 H 4 d9d5ca 2 / w1311375935 H 7 e7e8e5 0 / w1311375937 H 7 e7e8e5 0 / w678912137 H 15 dde4e6 2
w563104380 | Hotel | 100 Channel Street | G 3 c8c4ba l 0 / w1134696571 T 13 dcd8cd 3
w265724852 | Azure | 690 Long Bridge Street | H 2 cfd3d4 s 0 / w471321001 H 4 f0f0ec 1 / w471321003 H 14 dfe7ea 2
w265724853 | MB360 | 701 China Basin Street | H 2 7d8285 h 0 / w678912153 H 5 ecebe6 1
r9426262 | MB360 | 1200 4th Street | H 6 e8e6e0 s 1
w394698460 | Arden | 718 Long Bridge Street | H 4 cabfa9 h 2 / w406503665 H 12 d9dcd9 2 / w406503666 H 12 d9dcd9 2 / w406503668 H 5 b98d62 1
r9426261 | Mission Creek Homes | 1155 Channel Street | H 6 d6713e s 1
r8042606 | Five 88 | 588 Mission Bay Boulevard North | H 6 7f97a8 s 1
r9426263 | Family House | 540 Mission Bay Boulevard North | H 5 d9a441 l 1
w676621359 | | 1300 4th Street | H 6 b85a3c s 1
r16381096 | | 600 Mission Bay Boulevard North | H 6 d9d3c4 h 1
w1210907080 | | 600 China Basin Street | H 4 c98b5e h 3
w1210907081 | | 626 Mission Bay Boulevard North | H 4 c98b5e h 3
w188854480 | Creek Pavilion | 290 Channel Street | G 1 c9a873 n 0 h5
# Mission Rock
w1204801749 | Verde | 1070 Bridgeview Way | H 2 e8e2d4 s 2 / w1311373437 H 21 f0ece1 0
w1204801755 | | 300 Toni Stone Crossing | G 13 eceeed s 1 h64
w1204801756 | The Canyon | 1023 3rd Street | H 2 c9b08a s 2 / w1311373439 H 21 d7c19c 2 / w1311373440 H 3 cdb28a 2 / w1311373441 H 3 cdb28a 2 / w1311373443 H 3 cdb28a 2
w1204801750 | | 1201 Bridgeview Way | G 9 6d5b48 s 1
# The north bank of the creek
w46264105 | | 235 Berry Street | H 6 d7c7a9 h 3
w46264108 | China Basin Wharfside | 185 Berry Street | R 5 f0efe9 s 0
w46264110 | China Basin | 185 Berry Street | R 5 f0efe9 s 0
w46264111 | Edgewater | 355 Berry Street | H 6 d3b48d h 1
w46264112 | Park Terrace | 325 Berry Street | H 7 b86f4c h 3
w48569995 | Arterra | 300 Berry Street | H 3 a7a39a s 1 / w679290122 H 13 cdd5d6 2 / w679290111 H 6 b4553a 1 / w679290108 H 3 d9a441 1
w56656114 | Mission Walk | 335 Berry Street | H 5 c98f4e h 1
w56656119 | Mission Walk | 330 Berry Street | H 5 a9563a h 1
w182062847 | | 360 Berry Street | H 5 d4c4a4 h 3
r3831604 | | 255 Berry Street | H 6 d9cbb0 h 3
w288649887 | Mission Creek Senior Homes | 225 Berry Street | H 5 c96844 s 1
w288670518 | Avalon | 353 King Street | H 6 d4c3a3 s 3 / w679290120 H 10 dccfb6 3 / w679290105 H 9 dccfb6 3
w288670523 | Avalon | 355 King Street | H 4 b86a4a h 3
w288670524 | Avalon | 301 King Street | H 5 d9caae s 3 / w679151527 H 12 e2d8c4 3
w288671185 | The Beacon | 260 King Street | H 3 cf9c73 s 3 / w679091975 H 15 cf9c73 3 / w679091973 H 4 d3a883 0 / w679149949 H 5 cf9c73 0 / w679149953 H 3 d3a883 3
w945538326 | | 255 King Street | H 4 bfa98a s 3 / w945538327 H 11 d8d2c5 2
w679290110 | | 200 King Street | H 6 b7805a s 3
# The new half of the Dogpatch
w575322901 | | 650 Indiana Street | H 5 41464a h 1
w575322900 | | 660 Indiana Street | H 5 ddd9cf h 1
w1256126074 | | 777 Tennessee Street | H 5 565b5e h 2
w1256126073 | | 638 19th Street | H 6 c2bdb1 s 1
w1256126075 | | 2171 3rd Street | H 7 6f7a7f s 2
w1256126076 | | 2051 3rd Street | H 6 e5e1d6 s 1
w288656705 | Mission Bay Waterfront Apartments | 500 18th Street | H 6 d6cdb9 h 1
r3831411 | | 700 Illinois Street | H 6 b9a584 h 1
w257724850 | | 2121 3rd Street | H 6 8d6f52 s 2
w257724798 | | 2235 3rd Street | H 6 9b5a41 s 3
w1255852404 | | 777 19th Street | H 5 cbc5b8 h 1
w1255852406 | | 2290 3rd Street | H 6 47545c s 2
w257724640 | American Industrial Center North | 2325 3rd Street | B 4 d9cfb7 n 1
w257724642 | American Industrial Center | 2345 3rd Street | B 3 d4c9b0 n 1
w257724643 | American Industrial Center | 2415 3rd Street | B 3 cfc3a8 n 1
w251438229 | American Industrial Center South | 2501 3rd Street | B 4 ded4bd n 1
# Pier 70
w853564377 | | 701 Illinois Street | B 2 9c4d38 n 0
w257338315 | Bethlehem Steel Offices | 401 20th Street | B 3 c9bda4 n 1
w257338685 | Building 102 | 400 20th Street | B 2 d3c8ae n 1
r23099783 | Union Iron Works | 415 20th Street | B 3 a3523b n 0
r23099784 | Building 113 | 420 20th Street | B 2 a24f39 n 0 h13
r23099785 | Building 115 | 430 20th Street | B 2 b9ad95 n 1 h12
w224816616 | Building 36 | 480 20th Street | S 1 8c9488 n 0 h11
r23099928 | Building 108 | 500 19th Street | S 1 7d8a86 n 1 h12
w257338869 | Building 105 | 360 20th Street | S 1 9a9284 n 0 h13
s2794,1829 | Building 49 | 701 Illinois Street | S 1 a9b4ae n 1 h6.6
s2886,1817 | | 18th Street | S 1 9aa39a n 1 h4.8
s2885,1836 | | 18th Street | S 1 8c9488 n 0 h5.1
# Along the water
w266673467 | Mission Rock Resort | 817 Terry A Francois Boulevard | S 2 4f7f8d n 1 h8
w257724988 | Boat yard | 835 Terry A Francois Boulevard | S 1 c9ccc6 n 0 h7
w288656671 | The Ramp | 855 Terry A Francois Boulevard | S 1 b9c4b4 n 1 h5
w110348080 | Bayview Boathouse | 401 Terry A Francois Boulevard | S 2 5a7587 n 1 h8
w695040124 | Yacht Club | 405 Terry A Francois Boulevard | S 2 dfe2dd n 1 h7
w1372789570 | Pizzeria | 1 Warriors Way | G 1 3b3f42 n 0 h6
w760209329 | Thrive City | 1 Warriors Way | G 1 d6dadb n 1 h7
w760209330 | Thrive City | 1 Warriors Way | G 1 d6dadb n 1 h7
w760209335 | Thrive City Market | 99 Warriors Way | G 1 eceeec n 0 h6
# Round the bow in Rincon Park. The model left out every house with a yard in it
r12734194 | Hills Plaza | 345 Spear Street | B 5 a9583f s 0 h21 / w1487160484 T 11 b56f52 0 / w1487160485 B 1 a9583f 0 / w1487160486 B 1 a9583f 0 / w1487160487 B 2 b0634a 0
r2280956 | Hills Brothers Building | 2 Harrison Street | B 6 9b4b37 s 0 h27 / w944986473 B 5 9b4b37 0
r3493239 | | Spear Street | H 4 b98a6c h 0 h16
w192328863 | | 444 Spear Street | T 2 cbbda3 l 0 h10
w1474571838 | BayCrest Towers | 201 Harrison Street | H 2 dcc9a9 h 0 / w260318802 H 13 dcc9a9 0 / w1487195805 H 13 dcc9a9 0 / w1487195806 H 2 d3bd9b 0
w667097308 | One Steuart Lane | 1 Steuart Street | H 20 d9d0bf l 2 h67
w193054138 | Harbor Court Hotel | 165 Steuart Street | T 8 b0674c l 0 h28
w1389914425 | | 230 Folsom Street | H 17 cfd3d1 l 3 h59.5
w1389915136 | | Folsom Street | H 9 c49a78 s 0
w1154710859 | Embarcadero Substation | 1st Street | T 1 bdb8ac g 1 h12
r3492945 | | 81 Lansing Street | T 4 cfc2a9 h 3 h16
r3492879 | | 20 California Street | T 7 d9cdb4 s 0
w1093564640 | Fireboat Station 35 | Pier 22 1/2 | T 2 dfe2e0 g 0 h9
w104599984 | Fire Station 35 | The Embarcadero | T 2 e6dcc6 g 0 h9
w188401113 | | The Embarcadero | R 1 cbb894 l 0 h6.5
w188401115 | | The Embarcadero | R 1 c4a98a l 0 h6
w260320991 | | The Embarcadero | G 1 cfd8da g 0 h5
w260320988 | | Spear Street | G 1 cfd8da g 0 h5
# South Beach
r3493147 | Clock Tower Building | 461 2nd Street | B 3 a4573f s 0 h14 / w679150011 B 1 a4573f 0 / w679150012 B 3 a4573f 0 / w679150013 B 4 a4573f 0 / w679150015 B 8 ab5f46 0
r1992065 | | 333 Bryant Street | B 3 b9a184 l 0 h14
w113103851 | | 270 Brannan Street | R 6 b58a6e l 1 h27
w112865463 | | 60 Federal Street | B 5 a5624a s 0 h22
r9432801 | | 201 King Street | H 6 c98f6b s 0
w1107148546 | Garage | Brannan Street | O 5 cfc8ba g 1
w125401313 | | The Embarcadero | H 4 dcc4a0 s 0
w125401320 | | The Embarcadero | H 4 dcc4a0 s 0
w125401311 | | The Embarcadero | H 4 dcc4a0 s 0
w224815153 | | The Embarcadero | H 4 dcc4a0 h 0
w224815155 | | The Embarcadero | H 4 dcc4a0 h 0
w224815157 | | The Embarcadero | H 4 dcc4a0 h 0
# The piers, south to north
w104599990 | Pier 40 | Pier 40 | S 1 d8cfb9 n 2 h9
w104599982 | Pier 38 | Pier 38 | S 1 e0d6bf n 2 h11
w104599994 | Pier 28 | Pier 28 | S 1 dcd2bd n 2 h13
w104599977 | Pier 26 Annex | Pier 26 | S 1 d5cbb6 n 2 h12
w104599978 | Pier 26 | Pier 26 | S 1 e2d9c6 n 2 h13
w186071977 | Pier 24 | Pier 24 | S 1 e4dfd2 n 2 h9
w25489482 | Pier 1 | Pier 1 | S 1 e3dcc8 n 2 h11
w25489470 | Pier 3 | Pier 3 | S 1 e3dcc8 n 2 h11
w91913148 | Pier 5 | Pier 5 | S 1 e3dcc8 n 2 h12
w25478417 | Pier 9 | Pier 9 | S 1 dcd4c0 n 2 h11
w25478444 | Pier 15 | Pier 15 | S 1 e6e0d0 n 2 h12
w25489458 | Pier 17 | Pier 17 | S 1 e0d8c5 n 2 h12
w91913152 | Piers 19 and 23 | Pier 23 | S 1 ddd5c1 n 2 h12
w262476981 | Cruise Terminal | Pier 27 | G 2 e3e9ea l 1 h11
w91913149 | Piers 29 and 31 | Pier 29 | S 1 e1d9c5 n 2 h12
w91913158 | Pier 33 | Pier 33 | S 1 dcd3be n 2 h11
w91913150 | Pier 35 | Pier 35 | S 1 e4dcc9 n 2 h12
# The small ones between them, which the model makes seven floors tall
w124659443 | Red's Java House | The Embarcadero | B 1 e9e6dc s 0 h4.4
w104600008 | Hi Dive | The Embarcadero | B 1 8fa3a8 s 0 h4.4
w148551355 | | The Embarcadero | S 1 d8d4c8 n 0 h4.5
w288648573 | | The Embarcadero | S 1 d8d4c8 n 0 h4.5
w149167945 | | The Embarcadero | B 1 cfc8b6 s 0 h5
w149167947 | | The Embarcadero | B 1 cfc8b6 s 0 h5
w785408047 | | Beale Street | S 1 e6e6e2 n 0 h6.5
w785408048 | | Beale Street | S 1 e6e6e2 n 0 h6.5
w785408049 | | Beale Street | S 1 e6e6e2 n 0 h6.5
w944898357 | Bay Bridge Pump Station | Bryant Street | B 1 b9b1a0 g 0 h7
w382844200 | | King Street | B 1 b9b1a0 g 0 h4
w407643692 | | Terry A Francois Boulevard | S 1 d8d4c8 n 0 h4.5
w505753837 | | Terry A Francois Boulevard | S 1 d8d4c8 n 0 h4.5
w123559869 | | The Embarcadero | R 1 d8d0c0 l 0 h6
w738027034 | | The Embarcadero | G 2 cfd8da g 0 h8
w281243626 | San Francisco Belle | The Embarcadero | O 3 f0f0ec n 0 h13
# North of the Ferry Building
w288483485 | | 1160 Battery Street | B 4 9a5b46 g 1
r3828118 | Embarcadero Center | Embarcadero Center | T 3 d4ccbd s 3 h17
w1177704958 | Golden Gateway Garage | Clay Street | O 2 cbc4b5 g 0 h7 / w28240176 R 25 4c4a47 3
w1123771524 | | Broadway | H 6 c7b08f s 0
w1123771525 | | Davis Street | H 6 b7785a s 0
r3827707 | | 1150 Sansome Street | B 3 a9654a l 0
w288474489 | | Kearny Street | H 6 d7c7ab h 0 h20
w93420022 | | Powell Street | H 3 cdb999 g 0 h10
w1395041690 | | 601 Columbus Avenue | H 4 e0cfa9 s 0
r3510222 | SW Hotel | 615 Broadway | T 4 d9c39a s 0
r3510249 | | Jackson Street | H 4 c79c78 s 0
r3503059 | | 858 Washington Street | H 4 d3b489 s 0
r12657661 | Europa Hotel | 320 Columbus Avenue | T 3 dcc7a0 s 0
r3503063 | | Washington Street | H 3 b9785b s 0
r3503062 | | Washington Street | H 3 d8c5a2 s 0
r3510247 | | 640 Jackson Street | H 3 c08a63 s 0
r3510248 | | Pacific Avenue | H 3 d2c19f s 0
r3497168 | | 746 Sacramento Street | H 3 b5694d s 0
r3503251 | | Jackson Street | H 3 d9ccb0 s 0
r3503061 | | 749 Jackson Street | H 3 b97a55 s 0
r3497110 | Chinatown YWCA | 965 Clay Street | B 2 a8553d l 0
r3479752 | | Clay Street | H 3 d6c4a0 h 0
`;

/** How high a storey is, and the one at street level. */
const STOREY_M = { R: 4.6, G: 4.2, T: 4.6, H: 3.1, O: 3.1, B: 4.6, S: 5 };
const GROUND_M = { l: 5.4, s: 4.6, g: 3.6, h: 3.6 };
/** The model's zero in web mercator, as `sf-ways.mjs` found it, and what is a metre there. */
const ORIGIN = { x: -13_627_020.152, y: 4_548_809.86 };
const EARTH_M = 6_378_137;
const SCALE = 0.7901985237203235;
const OFFSET = { x: 489.345, z: -453.226 };
/** How far the lantern of a shed on a pier stands over its roof. */
const LANTERN_M = 3.2;
/** One hall from the deck to the eaves, however high. */
const isPier = ({ look, variant }) => look === 'S' && variant === '2';
/** A balcony is not worth a wall of its own out here. */
const SLACK_M = 0.55;

/** The grocery on 4th Street was measured before this was: its wall comes to it, by a metre. */
const MOVED = { w1208613094: [-0.95, 0.09], w255652149: [-0.95, 0.09] };

/**
 * Three whose outside is drawn less deep than it is. 444 Spear Street lies under the way up to the
 * bridge and has to fit between its columns. The streets behind 333 Bryant Street and the substation
 * are wider in the game than outside it.
 */
const DRAWN_IN = {
  r1992065: [
    [2413.6, -548.7],
    [2383.3, -517.8],
    [2348.7, -551.9],
    [2379, -582.8],
  ],
  w1154710859: [
    [2212.2, -952],
    [2221.8, -961.4],
    [2244.4, -939.1],
    [2234.9, -929.4],
  ],
  w192328863: [
    [2634.8, -1013.8],
    [2650.4, -1029.4],
    [2691.3, -988.1],
    [2675.7, -972.5],
  ],
};

const rows = TABLE.split('\n')
  .filter((line) => line !== '' && !line.startsWith('#'))
  .map((line) => {
    const [id, name, address, rest] = line.split('|').map((word) => word.trim());
    const [base, ...upper] = rest.split('/').map((part) => part.trim().split(' '));
    const [look, floors, paint, ground, variant, height] = base;
    return {
      id,
      name,
      address,
      base: { id, look, floors: Number(floors), paint, ground, variant },
      heightM: height === undefined ? null : Number(height.slice(1)),
      upper: upper.map(([part, of, count, hue, kind]) => ({
        id: part,
        look: of,
        floors: Number(count),
        paint: hue,
        ground: 'n',
        variant: kind,
      })),
    };
  });

const wanted = new Set(
  rows.flatMap(({ id, upper }) => [id, ...upper.map((part) => part.id.split('~')[0])]),
);

async function answers() {
  const saved = process.argv.slice(2);
  if (saved.length > 0) {
    return (await Promise.all(saved.map((path) => readFile(path, 'utf8')))).map(JSON.parse);
  }
  const ids = (letter) =>
    [...wanted].filter((id) => id.startsWith(letter)).map((id) => id.slice(1));
  const query = `[out:json][timeout:170];(way(id:${ids('w')});relation(id:${ids('r')}););out body geom;`;
  const answer = await fetch(SERVER, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'city-bake/1.0' },
    body: `data=${encodeURIComponent(query)}`,
  });
  if (!answer.ok) throw new Error(`Overpass said ${answer.status}`);
  return [await answer.json()];
}

const placed = ({ lat, lon }) => [
  ((EARTH_M * lon * Math.PI) / 180 - ORIGIN.x) * SCALE + OFFSET.x,
  (ORIGIN.y - EARTH_M * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) * SCALE + OFFSET.z,
];
const areaOf = (ring) =>
  ring.reduce((sum, [x, z], i) => {
    const [nx, nz] = ring[(i + 1) % ring.length];
    return sum + (x * nz - nx * z) / 2;
  }, 0);

/** Ways end to end until they close. */
function chained(lines) {
  const rings = [];
  const left = lines.map((line) => [...line]);
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05;
  while (left.length > 0) {
    const ring = left.shift();
    while (!same(ring[0], ring.at(-1))) {
      const next = left.findIndex(
        (line) => same(line[0], ring.at(-1)) || same(line.at(-1), ring.at(-1)),
      );
      if (next < 0) break;
      const [line] = left.splice(next, 1);
      ring.push(...(same(line[0], ring.at(-1)) ? line : line.reverse()).slice(1));
    }
    ring.pop();
    rings.push(ring);
  }
  return rings;
}

/** Fewer corners, none of the lines out by more than {@link SLACK_M}. */
function simple(ring) {
  const far = ([px, pz], [ax, az], [bx, bz]) => {
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(
      0,
      Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)),
    );
    return Math.hypot(ax + dx * t - px, az + dz * t - pz);
  };
  const thin = (line) => {
    if (line.length < 3) return line;
    let [worst, at] = [0, 0];
    for (let i = 1; i < line.length - 1; i++) {
      const away = far(line[i], line[0], line.at(-1));
      if (away > worst) [worst, at] = [away, i];
    }
    if (worst < SLACK_M) return [line[0], line.at(-1)];
    return [...thin(line.slice(0, at + 1)).slice(0, -1), ...thin(line.slice(at))];
  };
  // From two corners that are sure to stay: the ones farthest from each other.
  const start = ring.reduce(
    (best, p, i) => (p[0] + p[1] < ring[best][0] + ring[best][1] ? i : best),
    0,
  );
  const turned = [...ring.slice(start), ...ring.slice(0, start)];
  const half = turned.reduce(
    (best, p, i) =>
      Math.hypot(p[0] - turned[0][0], p[1] - turned[0][1]) >
      Math.hypot(turned[best][0] - turned[0][0], turned[best][1] - turned[0][1])
        ? i
        : best,
    0,
  );
  return [
    ...thin(turned.slice(0, half + 1)).slice(0, -1),
    ...thin([...turned.slice(half), turned[0]]).slice(0, -1),
  ];
}

const shapes = new Map();
for (const { elements } of await answers()) {
  for (const element of elements) {
    const id = `${element.type[0]}${element.id}`;
    if (!wanted.has(id) || shapes.has(id)) continue;
    const of = (role) =>
      chained(
        (element.members ?? [])
          .filter((member) => (member.role === 'inner') === (role === 'inner') && member.geometry)
          .map((member) => member.geometry.map(placed)),
      );
    const rings =
      element.type === 'way'
        ? chained([element.geometry.map(placed)])
        : [...of('outer'), ...of('inner')];
    if (DRAWN_IN[id]) rings[0] = DRAWN_IN[id];
    const aside = MOVED[id] ?? [0, 0];
    shapes.set(
      id,
      rings
        .map((ring) => simple(ring).map(([x, z]) => [x + aside[0], z + aside[1]]))
        .filter((ring, i) => ring.length > 2 && (i === 0 || Math.abs(areaOf(ring)) > 30))
        // The outside one way round and the courts the other.
        .map((ring, i) => (areaOf(ring) > 0 === (i === 0) ? ring : ring.reverse())),
    );
  }
}

// `rim-houses.txt` has each corner in decimetres from the one before.
for (const line of (await readFile(join(ROOT, 'content/osm/rim-houses.txt'), 'utf8')).split('\n')) {
  const steps = line.split(' / ')[0].split(' ').slice(2).map(Number);
  const ring = [];
  for (let i = 0; i + 1 < steps.length; i += 2) {
    const [x, z] = ring.at(-1) ?? [0, 0];
    ring.push([x + steps[i] / 10, z + steps[i + 1] / 10]);
  }
  const middle = [0, 1].map((k) =>
    Math.round(ring.reduce((sum, at) => sum + at[k], 0) / ring.length),
  );
  const id = `s${middle.join(',')}`;
  if (wanted.has(id)) shapes.set(id, [areaOf(ring) > 0 ? ring : ring.reverse()]);
}

const inside = ([x, z], ring) =>
  ring.reduce((is, [ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    return az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax ? !is : is;
  }, false);
const within = (at, rings) => rings.filter((ring) => inside(at, ring)).length % 2 === 1;

/** A shape drawn in by so much, for a tower that no map has the outline of. */
function drawnIn(rings, byM) {
  const [ring] = rings;
  const away = ring.map(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    const long = Math.hypot(bx - ax, bz - az) || 1;
    return {
      x: ax - ((bz - az) / long) * byM,
      z: az + ((bx - ax) / long) * byM,
      dx: (bx - ax) / long,
      dz: (bz - az) / long,
    };
  });
  const moved = ring.map((at, i) => {
    const a = away[(i + away.length - 1) % away.length];
    const b = away[i];
    const cross = a.dx * b.dz - a.dz * b.dx;
    if (Math.abs(cross) < 0.15) return [b.x, b.z];
    const t = ((b.x - a.x) * b.dz - (b.z - a.z) * b.dx) / cross;
    return [a.x + a.dx * t, a.z + a.dz * t];
  });
  return [moved];
}

/**
 * The biggest box the way the longest wall runs that stays clear of the edge of a roof: where the
 * plant goes.
 */
function plantOn(rings, edgeM) {
  const [ring] = rings;
  let [longest, turn] = [0, 0];
  ring.forEach(([ax, az], i) => {
    const [bx, bz] = ring[(i + 1) % ring.length];
    const long = Math.hypot(bx - ax, bz - az);
    if (long > longest) [longest, turn] = [long, Math.atan2(bz - az, bx - ax)];
  });
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const local = rings.map((line) => line.map(([x, z]) => [x * cos + z * sin, z * cos - x * sin]));
  const us = local[0].map(([u]) => u);
  const vs = local[0].map(([, v]) => v);
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  const step = 2;
  const columns = Math.floor((u1 - u0) / step);
  const lines = Math.floor((v1 - v0) / step);
  const free = Array.from({ length: columns }, (_, i) =>
    Array.from({ length: lines }, (__, j) =>
      within([u0 + (i + 0.5) * step, v0 + (j + 0.5) * step], local),
    ),
  );
  let best = { area: 0 };
  const runs = new Array(columns).fill(0);
  for (let j = 0; j < lines; j++) {
    for (let i = 0; i < columns; i++) runs[i] = free[i][j] ? runs[i] + 1 : 0;
    for (let i = 0; i < columns; i++) {
      let least = Infinity;
      for (let to = i; to < columns; to++) {
        least = Math.min(least, runs[to]);
        if (least === 0) break;
        const area = least * (to - i + 1);
        if (area > best.area) best = { area, i, to, j, least };
      }
    }
  }
  if (best.area === 0) return null;
  const box = [
    u0 + best.i * step + edgeM,
    u0 + (best.to + 1) * step - edgeM,
    v0 + (best.j - best.least + 1) * step + edgeM,
    v0 + (best.j + 1) * step - edgeM,
  ];
  const [long, wide] = [box[1] - box[0], box[3] - box[2]];
  if (long < 7 || wide < 5) return null;
  // Not the whole roof, or it is only another floor.
  const trim = (from, to, most) => {
    const middle = (from + to) / 2;
    const half = Math.min((to - from) / 2, most / 2);
    return [middle - half, middle + half];
  };
  const [a0, a1] = trim(box[0], box[1], Math.max(12, long * 0.72));
  const [b0, b1] = trim(box[2], box[3], Math.max(8, wide * 0.72));
  return [
    [
      [a0, b0],
      [a1, b0],
      [a1, b1],
      [a0, b1],
    ].map(([u, v]) => [u * cos - v * sin, u * sin + v * cos]),
  ];
}

const dm = (metres) => String(Math.round(metres * 10));
const written = (rings) =>
  rings
    .map((ring) => {
      let last = [0, 0];
      return ring
        .map(([x, z]) => {
          const at = [Math.round(x * 10), Math.round(z * 10)];
          const step = `${at[0] - last[0]} ${at[1] - last[1]}`;
          last = at;
          return step;
        })
        .join(' ');
    })
    .join(' / ');

const lines = [
  '# The buildings of Mission Bay, the new half of the Dogpatch and the Embarcadero.',
  '# Written by scripts/mission-bay.mjs. world/quarter.ts says what a line means.',
  '# Outlines (c) OpenStreetMap contributors, ODbL. Those with an s are from DataSF (ynuv-fyni, PDDL).',
];
for (const { id, name, address, base, heightM, upper } of rows) {
  const outline = (part) => {
    const [from, byM] = part.split('~');
    const shape = shapes.get(from);
    if (shape === undefined) throw new Error(`${part} of ${address} is not in the answer`);
    return byM === undefined ? shape : drawnIn(shape, Number(byM));
  };
  const volume = (part, fromM) => {
    // The height a row gives is where the base ends, and says nothing of what is on it.
    const givenM = fromM === 0 ? heightM : null;
    const groundM = part.ground === 'n' ? STOREY_M[part.look] : GROUND_M[part.ground];
    const storeyM = isPier(part)
      ? givenM
      : givenM === null || part.floors < 2
        ? STOREY_M[part.look]
        : (givenM - groundM - 0.9) / (part.floors - 1);
    const toM =
      givenM !== null && part.floors < 2
        ? givenM
        : fromM + groundM + storeyM * (part.floors - 1) + 0.9;
    return { ...part, fromM, toM, storeyM, rings: outline(part.id) };
  };
  const ground = volume(base, 0);
  const all = [ground, ...upper.map((part) => volume(part, ground.toM - 0.9))];
  if (isPier(ground)) {
    // The light comes in along the middle of the roof.
    const rings = plantOn(ground.rings, 6);
    const lantern = {
      look: 'S',
      floors: 1,
      paint: 'c3c4bc',
      ground: 'n',
      variant: 1,
      storeyM: 3.4,
    };
    if (rings !== null) {
      all.push({ ...lantern, fromM: ground.toM, toM: ground.toM + LANTERN_M, rings });
    }
  }
  for (const part of [...all]) {
    if (!'RGTH'.includes(part.look) || part.floors < 3) continue;
    // Under a tower there is no roof to stand on.
    if (part === ground && upper.length > 0) continue;
    const isHome = part.look === 'H';
    const rings = plantOn(part.rings, isHome ? 4 : 3);
    if (rings === null) continue;
    const roofM = part.toM - 0.9;
    const plant = {
      look: 'V',
      storeyM: 3,
      paint: isHome ? 'c9c7c0' : 'b7bcbd',
      ground: 'n',
      variant: isHome ? 1 : 0,
    };
    all.push({ ...plant, fromM: roofM, toM: roofM + (isHome ? 3.4 : 5.6), rings });
  }
  const floors = base.floors + Math.max(0, ...upper.map((part) => part.floors));
  lines.push(`b ${id} ${floors} | ${name} | ${address}`);
  for (const part of all) {
    lines.push(
      `v ${part.look} ${part.paint} ${part.ground} ${part.variant} ${dm(part.storeyM)} ${dm(part.fromM)} ${dm(part.toM)} ${written(part.rings)}`,
    );
  }
}
await writeFile(OUTPUT, `${lines.join('\n')}\n`);
console.log(`${rows.length} buildings, ${lines.length - 3 - rows.length} volumes`);
