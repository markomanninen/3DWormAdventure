# 3D Worm Adventure

Paikallinen kuuden kentän seikkailu perustuu [Mato 3D](https://markomanninen.github.io/3dmato/) -pelin versioon `faea84b`. Jokainen kenttä alkaa kolmen palan madolla. Liikeväli pysyy kentässä vakiona, myös viidennen pallon jälkeen. Epäonnistuneen kentän voi yrittää uudelleen heti.

| Kenttä | Tehtävä | Aika ruutua kohti |
| --- | --- | --- |
| Valopuutarha | Kerää viisi palloa. | 195 ms |
| Kristallilaakso | Kerää kuusi palloa kristallirivien keskeltä. | 180 ms |
| Kaksi väylää | Käytä molempia erivärisiä seinäaukkoja. | 185 ms |
| Loikkarata | Ylitä kolme kristallia ja laskeudu turvallisesti. Hyppyjä on rajattomasti. | 200 ms |
| Kaksoisportti | Käytä kumpaakin portaalia sisäänkäyntinä. | 175 ms |
| Kuusi taivasta | Seuraa valosädettä ja kerää pallo kuution jokaiselta sivulta. | 205 ms |

Ensimmäisen läpäisyn jälkeen valikosta voi palata aiempiin kenttiin. Selain muistaa avatut kentät samalla sivustolla avaimella `3dworm-adventure.completed`. Kentän keskeneräinen yritys ei tallennu. Viimeisen kentän jälkeen voi aloittaa alusta tai valita minkä tahansa kentän.

## Pelaaminen

Ohjaa matoa ja varo omaa häntääsi. Hyppy ylittää yhden ruudun. Muissa kentissä kuin Loikkaradalla on kolme hyppyä. Laudalla seinään osuminen päättää yrityksen, kuutiolla kamera kääntyy automaattisesti reunan yli. Kameran voi palauttaa taukovalikosta.

## Ohjaus

| Toiminto | Puhelin | Tietokone |
| --- | --- | --- |
| Kääntyminen | Pyyhkäisy | Nuolet tai WASD |
| Hyppy | Napautus | Välilyönti |
| Tauko | Tauko-painike | P tai Esc |
| Lähennys | Nipistys | Hiiren rulla |
| Kuvakulman kääntö ja kallistus | Kaksi sormea | Hiiren oikea painike, Q ja E |

## Käynnistys

```
npm install
npm run dev
```

Puhelimella peliin pääsee samasta verkosta komennolla `npm run dev -- --host`. Julkaisuversio syntyy kansioon `dist` komennolla `npm run build`.

## Omat äänet

Kansioon [src/audio-files](src/audio-files/) pudotettu äänitiedosto korvaa samannimisen syntetisoidun äänen ilman koodimuutoksia. Nimet, soittohetket ja sopivat kestot ovat kansion [README-tiedostossa](src/audio-files/README.md).

## Testit

Kenttien tehtävät ja eteneminen ovat tiedostossa [src/adventure.js](src/adventure.js). Laudan säännöt ovat tiedostossa [src/logic.js](src/logic.js) ja kuution säännöt tiedostossa [src/cube.js](src/cube.js) erillään grafiikasta ja äänestä, ja niiden testit ajetaan komennolla `npm test`.

Push-koukku ajaa testit ja käännöksen Docker-kontissa työnnettävän commitin puhtaasta viennistä. Koukku otetaan käyttöön kerran komennolla `git config core.hooksPath .githooks`, ja saman tarkistuksen voi ajaa käsin komennolla `scripts/test.sh`.

## Julkaisu

Työnkulku [pages.yml](.github/workflows/pages.yml) kääntää pelin ja julkaisee sen GitHub Pagesiin, kun pelin koodi muuttuu `main`-haarassa.

## Lisenssi

Peli on julkaistu MIT-lisenssillä, jonka teksti on tiedostossa [LICENSE](LICENSE).
