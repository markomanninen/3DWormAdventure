# Äänitiedostot

Peli soittaa jokaisen äänen ensin selaimessa syntetisoituna. Kun tähän kansioon tulee alla olevan nimen mukainen tiedosto, peli soittaa sen syntetisoidun äänen tilalla. Päätteeksi käy mp3, wav, ogg tai m4a, ja muut äänet jatkavat syntetisoituina, kunnes saavat oman tiedostonsa.

## Tehosteet ElevenLabsilla

| Tiedoston nimi | Milloin ääni soi | Sopiva kesto |
| --- | --- | --- |
| `start` | Peli alkaa | noin 0,6 s |
| `turn` | Mato kääntyy | alle 0,1 s |
| `jump` | Mato ponnistaa hyppyyn | noin 0,2 s |
| `land` | Mato laskeutuu hypystä | noin 0,15 s |
| `portal` | Pää kulkee portaalin tai seinän aukon läpi | noin 0,4 s |
| `eat` | Mato syö pallon | noin 0,2 s |
| `bonus-spawn` | Kultainen bonus ilmestyy | noin 0,6 s |
| `bonus` | Mato syö bonuksen | noin 0,5 s |
| `level` | Taso nousee | noin 1 s |
| `die` | Mato törmää | noin 1 s |
| `pause` | Peli pysähtyy tauolle | noin 0,2 s |

Syntetisoitu `eat` nousee sävelkorkeudessa jokaisella pallolla tason sisällä. Tiedostosta soitettu `eat` soi aina samana.

## Musiikki Sunolla

| Tiedoston nimi | Missä kappale soi | Nykyinen syntetisoitu versio |
| --- | --- | --- |
| `music-menu` | Päävalikko | Rauhallinen tausta ilman rumpuja, 84 iskua minuutissa, sointukierto Am, F, C, G |
| `music-game` | Peli | Synteettinen basso, arpeggio ja rummut, 108 iskua minuutissa, sama sointukierto |

Peli toistaa musiikkitiedostoa silmukkana, joten kappaleen loppu kannattaa leikata niin, että se jatkuu saumatta alkuun. Syntetisoitu pelimusiikki nopeutuu tason mukana, ja tiedostosta soitettu kappale pysyy samassa tempossa.
