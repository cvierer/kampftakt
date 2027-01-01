/**
 * Eingebaute Kämpfer-Vorlagen: allgemeine Gegnertypen mit eigenen Werten.
 *
 * Stufenschema: Eigenschaften = 9 + Stufe, Schwerpunkte +2. MR, IB, WS, BE und
 * Ausweichen leiten sich daraus ab (siehe `buildTemplate` in heroTemplates.js).
 * W6 wird beim Anwenden gewürfelt.
 *
 * Name|Körper|Stufe|Schwerpunkte|LE|AT,PA|TP|RS|Zusätze
 */
export const TEMPLATE_ROWS = `
Bauer|mensch|1|KK|26|9,7|1W6+2|0|
Buerger|mensch|1|KL|24|8,7|1W6+1|0|
Bettler|mensch|1|IN|22|7,6|1W6|0|
Dieb|mensch|2|FF,GE|26|11,9|1W6+2|0|fk=11
Schlaeger|mensch|2|KK|32|12,8|1W6+2|0|
Raeuber|mensch|2|MU|30|11,9|1W6+3|1|fk=10
Raeuberhauptmann|mensch|4|MU,CH|38|15,12|1W6+4|2|fk=12
Pirat|mensch|2|GE|30|12,10|1W6+3|1|
Wache|mensch|2|KO|30|11,11|1W6+4|3|
Wachmeister|mensch|3|MU,KO|34|13,12|1W6+4|3|
Milizionaer|mensch|1|KO|28|10,9|1W6+3|2|
Soldat|mensch|2|KO,KK|32|12,11|1W6+4|3|fk=10
Veteran|mensch|4|MU,KO|38|15,13|1W6+4|3|fk=13
Schuetze|mensch|2|FF,IN|28|10,9|1W6+3|1|fk=15
Reiter|mensch|3|GE|34|13,11|1W6+4|2|
Ritter|mensch|4|MU,KK|40|15,13|1W6+5|5|
Soeldner|mensch|3|KK|36|14,11|1W6+4|3|fk=11
Fechter|mensch|4|GE,IN|32|16,14|1W6+3|1|
Leibwaechter|mensch|4|IN,KO|40|14,15|1W6+4|4|
Meuchler|mensch|4|FF,GE|32|16,12|1W6+3|1|fk=15
Jaeger|mensch|2|IN,FF|30|11,10|1W6+3|1|fk=14
Barbar|mensch|3|KK,KO|42|14,9|2W6+2|1|
Gladiator|mensch|3|MU,GE|36|14,12|1W6+4|2|
Hauptmann|mensch|5|MU,CH|42|16,14|1W6+5|4|fk=13
Zauberlehrling|mensch|1|KL,IN|24|8,8|1W6+1|0|ae=20
Kampfzauberer|mensch|4|KL,CH|30|11,11|1W6+2|0|ae=40
Gelehrter|mensch|2|KL,KL|26|8,8|1W6+1|0|
Priester|mensch|3|IN,CH|30|10,10|1W6+2|0|ke=20
Kampfpriester|mensch|4|MU,CH|36|14,12|1W6+4|3|ke=20
Kraeuterkundiger|mensch|2|KL,FF|26|9,8|1W6+1|0|
Schamane|mensch|3|IN,MU|32|11,10|1W6+2|1|ae=30
Kultist|mensch|2|MU|28|11,8|1W6+2|0|
Wachhund|vierbeiner|2|MU,IN|24|11,7|1W6+2|1|gs=11 lo=10
Wolf|vierbeiner|2|GE,IN|26|12,8|1W6+3|1|gs=12 gw=5
Wildschwein|ohneSchwanz|3|KO,KK|36|13,6|1W6+4|2|gs=10 gw=6
Baer|ohneSchwanz|4|KO,KK|55|14,8|2W6+2|3|gs=9 gw=9
Grosses_Raubtier|vierbeiner|5|GE,KK|50|16,10|2W6+3|2|gs=13 gw=10
Giftschlange|schlange|2|GE,GE|12|13,8|1W6|0|gs=5 gw=6
Stier|ohneSchwanz|3|KK,KK|50|12,6|2W6+2|2|gs=10 gw=7
Raubvogel|vogel|2|GE,IN|14|13,7|1W6+1|0|gs=20 gw=4
Krokodil|vierbeiner|3|KO,KK|40|12,7|2W6+1|4|gs=6 gw=7
Hauskatze|vierbeiner|1|GE,GE|8|9,12|1W6-2|0|gs=10 lo=8
Skelett|mensch|2|KO|24|11,9|1W6+3|2|gs=7 mr=12 gw=5
Untoter|mensch|2|KO,KK|34|10,6|1W6+2|1|gs=5 mr=12 gw=5
Geist|mensch|4|MU,CH|30|13,13|1W6+2|4|gs=12 mr=14 gw=9
Ork|mensch|3|KK,KO|38|13,9|1W6+4|2|fk=10 gw=6
Riesenspinne|ohneSchwanz|3|GE|34|13,8|1W6+3|2|gs=9 gw=7
Drachenwesen|vierbeiner|6|MU,KK|90|17,12|3W6+3|6|gs=12 mr=12 gw=16
Golem|mensch|4|KO,KK|70|12,6|2W6+4|7|gs=5 mr=13 gw=12
Werwolf|mensch|5|GE,KK|55|16,11|2W6+1|2|gs=12 mr=9 gw=12
Goblin|mensch|1|GE,GE|20|9,8|1W6+1|1|gs=9 fk=11 gw=3
Oger|mensch|4|KK,KK|60|13,7|2W6+4|2|gs=8 gw=10
Troll|mensch|5|KO,KK|80|14,7|3W6+2|4|gs=7 gw=13
Ghul|mensch|3|GE|32|13,8|1W6+3|1|gs=9 mr=10 gw=7
Mumie|mensch|4|KO,MU|48|13,8|1W6+5|3|gs=5 mr=14 gw=10
Vampir|mensch|5|CH,GE|45|16,14|1W6+4|2|gs=12 mr=14 ae=20 gw=14
Daemon|mensch|5|MU,KK|50|16,11|2W6+3|4|gs=11 mr=15 gw=13
Elementar|mensch|4|KO,IN|45|14,11|2W6|4|gs=9 mr=12 ae=30 gw=10
`
