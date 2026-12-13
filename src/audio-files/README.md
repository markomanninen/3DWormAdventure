# Äänitiedostot

Pelin Suno-äänistä on kaksi versiota. Esimerkiksi `jump.wav` on A ja `jump-b.wav` on B. Peli arpoo ensimmäisen ja vuorottelee sen jälkeen. Tehosteet ovat lyhyiksi leikattuja WAV-tiedostoja. Synteesi toimii varalla.

## Tehosteet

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

Syntetisoitu `eat` nousee sävelkorkeudessa jokaisella pallolla tason sisällä. Myös WAV-version sävelkorkeus nousee hieman syömissarjan aikana.

## Musiikki Sunolla

| Tiedoston nimi | Missä kappale soi | Nykyinen syntetisoitu versio |
| --- | --- | --- |
| `music-menu` | Päävalikko | Rauhallinen tausta ilman rumpuja, 84 iskua minuutissa, sointukierto Am, F, C, G |
| `music-game` | Peli | Synteettinen basso, arpeggio ja rummut, 108 iskua minuutissa, sama sointukierto |
| `music-cube` | Kuutiopeli | Sama synteesi kuin laudalla |

Kunkin tilan kaksi MP3-tiedostoa soivat vuorotellen. Selain suoratoistaa nykyistä kappaletta. Tauolta jatketaan samasta kohdasta. Musiikkitiedostot soivat omassa tempossaan. Alkuperäiset WAV-tiedostot ovat paikallisessa kansiossa `suno-originals/`.
